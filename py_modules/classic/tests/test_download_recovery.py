from __future__ import annotations

import asyncio

from classic.download_recovery import (
    build_download_request_context,
    recreate_download_with_retry,
    normalize_extra_headers,
    try_bind_existing_download,
    try_refresh_download_in_place,
)
from classic.tianyi_store import TianyiTaskRecord


def _make_task() -> TianyiTaskRecord:
    return TianyiTaskRecord(
        task_id="task-1",
        gid="gid-1",
        game_id="GAME001",
        game_title="Test Game",
        share_code="",
        share_id="share-1",
        file_id="file-1",
        file_name="game.pkg",
        file_size=1024,
        download_dir="/tmp/freedeck-downloads",
        local_path="/tmp/freedeck-downloads/game.pkg",
        status="error",
        progress=50.0,
        speed=0,
    )


def test_normalize_extra_headers_filters_blank_values() -> None:
    result = normalize_extra_headers(
        {
            "User-Agent": "pytest",
            "": "skip",
            "X-Test": "",
            "Accept": "application/octet-stream",
        }
    )
    assert result == {
        "User-Agent": "pytest",
        "Accept": "application/octet-stream",
    }


def test_build_download_request_context_normalizes_fields() -> None:
    ctx = build_download_request_context(
        direct_url=" https://example.com/file ",
        cookie=" cookie=1 ",
        referer=" https://example.com ",
        user_agent=" pytest ",
        extra_headers={" X-Test ": " 1 ", "Empty": ""},
    )
    assert ctx.direct_url == "https://example.com/file"
    assert ctx.cookie == "cookie=1"
    assert ctx.referer == "https://example.com"
    assert ctx.user_agent == "pytest"
    assert ctx.extra_headers == {"X-Test": "1"}


def test_try_refresh_download_in_place_updates_task() -> None:
    task = _make_task()
    events = []

    class FakeAria2:
        async def pause(self, gid: str) -> None:
            events.append(("pause", gid))

        async def replace_uri(self, gid: str, direct_url: str) -> None:
            events.append(("replace_uri", gid, direct_url))

        async def resume(self, gid: str) -> None:
            events.append(("resume", gid))

    resume_updates = []

    def _update_task_resume_state(task_obj, **kwargs) -> None:
        resume_updates.append(kwargs)

    refreshed = asyncio.run(
        try_refresh_download_in_place(
            aria2=FakeAria2(),
            task=task,
            request=build_download_request_context(direct_url="https://example.com/file"),
            old_gid="gid-1",
            reason="transient_error",
            desired_paused=False,
            local_progress=50.0,
            local_size=512,
            supports_resume=True,
            resumable_reasons={"transient_error"},
            update_task_resume_state=_update_task_resume_state,
            build_resume_message=lambda *_args, **_kwargs: "resuming",
            now_wall_ts=lambda: 123456,
            logger=None,
        )
    )

    assert refreshed is True
    assert task.gid == "gid-1"
    assert task.status == "waiting"
    assert task.updated_at == 123456
    assert resume_updates and resume_updates[0]["state"] == "resuming"
    assert events == [
        ("pause", "gid-1"),
        ("replace_uri", "gid-1", "https://example.com/file"),
        ("resume", "gid-1"),
    ]


def test_try_bind_existing_download_updates_task() -> None:
    task = _make_task()
    task.gid = ""
    task.status = "waiting"
    resume_updates = []

    async def _find_existing_download(_task):
        return {
            "gid": "gid-9",
            "status": "active",
            "totalLength": 1024,
            "completedLength": 512,
            "downloadSpeed": 4096,
        }

    async def _pause_download(_gid: str) -> None:
        return None

    def _update_task_resume_state(task_obj, **kwargs) -> None:
        resume_updates.append(kwargs)

    rebound = asyncio.run(
        try_bind_existing_download(
            task=task,
            allow_bind_existing=True,
            desired_paused=False,
            expected_size=1024,
            local_size=256,
            local_progress=25.0,
            find_existing_download=_find_existing_download,
            pause_download=_pause_download,
            update_task_resume_state=_update_task_resume_state,
            build_resume_message=lambda *_args, **_kwargs: "resuming",
            now_wall_ts=lambda: 111,
            reason="gid_missing",
        )
    )

    assert rebound is True
    assert task.gid == "gid-9"
    assert task.status == "active"
    assert task.updated_at == 111
    assert resume_updates and resume_updates[0]["from_bytes"] == 512


def test_recreate_download_with_retry_quarantines_and_retries() -> None:
    task = _make_task()
    events = []

    class FakeAria2:
        async def remove(self, gid: str) -> None:
            events.append(("remove", gid))

        async def pause(self, gid: str) -> None:
            events.append(("pause", gid))

    attempt = {"count": 0}

    async def _create_download() -> str:
        attempt["count"] += 1
        events.append(("create", attempt["count"]))
        if attempt["count"] == 1:
            raise RuntimeError("Control file(*.aria2) does not exist")
        return "gid-2"

    result = asyncio.run(
        recreate_download_with_retry(
            aria2=FakeAria2(),
            task=task,
            old_gid="gid-1",
            file_name="game.pkg",
            desired_paused=True,
            create_download=_create_download,
            quarantine_stale_download_file=lambda current_task: events.append(("quarantine", current_task.task_id)) or "/tmp/game.pkg.bak",
            logger=None,
        )
    )

    assert result.ok is True
    assert result.new_gid == "gid-2"
    assert events == [
        ("remove", "gid-1"),
        ("create", 1),
        ("quarantine", "task-1"),
        ("create", 2),
        ("pause", "gid-2"),
    ]
