from __future__ import annotations

import importlib
import sys
import types
from pathlib import Path

from classic.tianyi_store import TianyiTaskRecord


def _make_task(task_id: str, file_name: str, *, status: str = "complete") -> TianyiTaskRecord:
    return TianyiTaskRecord(
        task_id=task_id,
        gid=task_id,
        game_id="PS3TEST001",
        game_title="Test",
        share_code="",
        share_id="share-1",
        file_id=task_id,
        file_name=file_name,
        file_size=1,
        download_dir="/tmp/freedeck-test",
        local_path=f"/tmp/freedeck-test/{file_name}",
        status=status,
        progress=100.0 if status == "complete" else 0.0,
        speed=0,
    )


def test_post_process_runner_routes_secondary_part_to_primary(monkeypatch) -> None:
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    module = importlib.import_module("classic.tianyi_service")
    service = object.__new__(module.TianyiService)

    primary = _make_task("task-primary", "game.7z.001", status="complete")
    secondary = _make_task("task-secondary", "game.7z.002", status="complete")
    lookup = {
        primary.task_id: primary,
        secondary.task_id: secondary,
    }

    monkeypatch.setattr(service, "_find_task", lambda task_id: lookup.get(task_id))
    monkeypatch.setattr(
        service,
        "_resolve_multipart_archive_bundle",
        lambda task: {
            "primary_task": primary,
            "members": [primary, secondary],
        },
    )

    runner = service._resolve_post_process_runner_task(secondary.task_id)

    assert runner is primary


def test_post_process_runner_defers_secondary_until_primary_complete(monkeypatch) -> None:
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    module = importlib.import_module("classic.tianyi_service")
    service = object.__new__(module.TianyiService)

    primary = _make_task("task-primary", "game.7z.001", status="active")
    secondary = _make_task("task-secondary", "game.7z.002", status="complete")
    lookup = {
        primary.task_id: primary,
        secondary.task_id: secondary,
    }

    monkeypatch.setattr(service, "_find_task", lambda task_id: lookup.get(task_id))
    monkeypatch.setattr(
        service,
        "_resolve_multipart_archive_bundle",
        lambda task: {
            "primary_task": primary,
            "members": [primary, secondary],
        },
    )

    runner = service._resolve_post_process_runner_task(secondary.task_id)

    assert runner is None
