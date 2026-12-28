from __future__ import annotations

import asyncio
import importlib
import sys
import types
from pathlib import Path

from classic.tianyi_store import TianyiTaskRecord


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def _make_task(*, gid: str = "gid-1", status: str = "active") -> TianyiTaskRecord:
    return TianyiTaskRecord(
        task_id="task-1",
        gid=gid,
        game_id="GAME001",
        game_title="Test Game",
        share_code="",
        share_id="share-1",
        file_id="file-1",
        file_name="game.pkg",
        file_size=1024,
        download_dir="/tmp/freedeck-downloads",
        local_path="/tmp/freedeck-downloads/game.pkg",
        status=status,
        progress=50.0,
        speed=0,
    )


def test_waiting_tasks_are_not_treated_as_stalled(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    service._download_stall_state = {}
    service._is_tianyi_sensitive_archive_download = lambda **_: False

    task = _make_task(status="waiting")

    monkeypatch.setattr(module, "_now_monotonic_seconds", lambda: 100.0)
    should_retry, reason = service._should_retry_stalled_download(
        task,
        status="waiting",
        total=2048,
        completed=0,
        speed=0,
    )
    assert should_retry is False
    assert reason == ""

    monkeypatch.setattr(module, "_now_monotonic_seconds", lambda: 220.0)
    should_retry, reason = service._should_retry_stalled_download(
        task,
        status="waiting",
        total=2048,
        completed=0,
        speed=0,
    )
    assert should_retry is False
    assert reason == ""


def test_resume_retries_add_uri_before_quarantining_partial_file() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    service._download_retry_state = {}
    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(split_count=16, aria2_fast_mode=False, force_ipv4=True)
    )

    events = []

    class FakeAria2:
        def __init__(self) -> None:
            self.calls = 0

        async def remove(self, gid: str) -> None:
            events.append(("remove", gid))

        async def add_uri(self, **kwargs) -> str:
            self.calls += 1
            events.append(("add_uri", self.calls, kwargs.get("out_name")))
            if self.calls == 1:
                raise RuntimeError("Control file(*.aria2) does not exist")
            return "gid-2"

        async def pause(self, gid: str) -> None:
            events.append(("pause", gid))

    service.aria2 = FakeAria2()
    service._inspect_task_local_download = lambda task: {
        "state": "partial",
        "actual_size": 512,
        "expected_size": 1024,
        "progress": 50.0,
        "control_exists": False,
    }

    async def _no_existing_download(task):
        return None

    async def _request(task):
        return {
            "direct_url": "https://example.com/game.pkg",
            "cookie": "",
            "referer": "https://example.com",
            "user_agent": "pytest",
        }

    async def _supports_resume(**kwargs):
        return True

    service._find_existing_aria2_download = _no_existing_download
    service._task_fetch_download_request = _request
    service._remote_supports_resume = _supports_resume
    service._build_download_profile = lambda **kwargs: {
        "split": 4,
        "max_connection_per_server": 4,
        "min_split_size": "1M",
        "disk_cache": "",
    }
    service._quarantine_stale_download_file = lambda task, reason="": events.append(("quarantine", reason)) or (
        f"{task.local_path}.bak"
    )

    task = _make_task(gid="", status="waiting")
    ok = asyncio.run(service._resume_or_recreate_download(task, reason="gid_missing"))

    assert ok is True
    assert task.gid == "gid-2"
    assert events == [
        ("add_uri", 1, "game.pkg"),
        ("quarantine", "aria2-partial"),
        ("add_uri", 2, "game.pkg"),
    ]


def test_resume_prefers_in_place_uri_refresh_before_recreating_gid() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    service._download_retry_state = {}
    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(split_count=16, aria2_fast_mode=False, force_ipv4=True)
    )

    events = []

    class FakeAria2:
        async def pause(self, gid: str) -> None:
            events.append(("pause", gid))

        async def replace_uri(self, gid: str, direct_url: str) -> None:
            events.append(("replace_uri", gid, direct_url))

        async def resume(self, gid: str) -> None:
            events.append(("resume", gid))

        async def remove(self, gid: str) -> None:
            events.append(("remove", gid))

        async def add_uri(self, **kwargs) -> str:
            events.append(("add_uri", kwargs.get("out_name")))
            return "gid-2"

    service.aria2 = FakeAria2()
    service._inspect_task_local_download = lambda task: {
        "state": "partial",
        "actual_size": 512,
        "expected_size": 1024,
        "progress": 50.0,
        "control_exists": True,
    }

    async def _no_existing_download(task):
        return None

    async def _request(task):
        return {
            "direct_url": "https://example.com/game.pkg?fresh=1",
            "cookie": "",
            "referer": "https://example.com",
            "user_agent": "pytest",
        }

    async def _supports_resume(**kwargs):
        return True

    service._find_existing_aria2_download = _no_existing_download
    service._task_fetch_download_request = _request
    service._remote_supports_resume = _supports_resume
    service._build_download_profile = lambda **kwargs: {
        "split": 4,
        "max_connection_per_server": 4,
        "min_split_size": "1M",
        "disk_cache": "",
    }

    task = _make_task(gid="gid-1", status="error")
    ok = asyncio.run(service._resume_or_recreate_download(task, reason="transient_error"))

    assert ok is True
    assert task.gid == "gid-1"
    assert task.status == "waiting"
    assert events == [
        ("pause", "gid-1"),
        ("replace_uri", "gid-1", "https://example.com/game.pkg?fresh=1"),
        ("resume", "gid-1"),
    ]
