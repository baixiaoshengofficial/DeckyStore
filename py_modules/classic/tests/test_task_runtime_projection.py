from __future__ import annotations

import importlib
import sys
import types
from pathlib import Path

from classic.archive_models import ArchivePart, ArchiveSet
from classic.tianyi_store import TianyiTaskRecord


def _make_task(
    task_id: str,
    file_name: str,
    *,
    status: str,
    progress: float,
    speed: int,
    updated_at: int,
) -> TianyiTaskRecord:
    return TianyiTaskRecord(
        task_id=task_id,
        gid=task_id,
        game_id="PS3TEST001",
        game_title="Test",
        share_code="",
        share_id="share-1",
        file_id=task_id,
        file_name=file_name,
        file_size=100,
        download_dir="/tmp/freedeck-test",
        local_path=f"/tmp/freedeck-test/{file_name}",
        status=status,
        progress=progress,
        speed=speed,
        updated_at=updated_at,
        created_at=updated_at - 10,
    )


def test_resource_task_runtime_aggregates_bundle(monkeypatch) -> None:
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    module = importlib.import_module("classic.tianyi_service")
    service = object.__new__(module.TianyiService)

    primary = _make_task("task-primary", "game.7z.001", status="complete", progress=100.0, speed=0, updated_at=20)
    secondary = _make_task("task-secondary", "game.7z.002", status="active", progress=50.0, speed=128, updated_at=30)
    archive_set = ArchiveSet(
        archive_type="seven_zip_numbered",
        base_name="game.7z",
        parts=[
            ArchivePart(path=Path(primary.local_path), part_index=1, label=primary.file_name),
            ArchivePart(path=Path(secondary.local_path), part_index=2, label=secondary.file_name),
        ],
        entry_file=Path(primary.local_path),
        is_complete=True,
        detected_rule=".7z.001",
    )
    bundle = {
        "primary_task": primary,
        "primary_name": primary.file_name,
        "members": [primary, secondary],
        "archive_set": archive_set,
    }

    monkeypatch.setattr(service, "_resolve_multipart_archive_bundle", lambda task: bundle)
    monkeypatch.setattr(service, "_resolve_task_local_path", lambda task: task.local_path)
    monkeypatch.setattr(service, "_task_expected_download_bytes", lambda task: int(task.file_size))

    def completed_bytes(task, *, total_bytes=0):
        if task.status == "complete":
            return int(total_bytes or task.file_size)
        return int((float(task.progress) / 100.0) * float(total_bytes or task.file_size))

    monkeypatch.setattr(service, "_task_completed_download_bytes", completed_bytes)

    runtime = service._build_resource_task_runtime(secondary)

    assert runtime.resource_id.endswith("|game.7z")
    assert runtime.owner_task_id == primary.task_id
    assert runtime.file_count == 2
    assert runtime.completed_file_count == 1
    assert runtime.status == "active"
    assert runtime.total_speed == 128
    assert runtime.completed_bytes == 150


def test_aggregated_bundle_view_uses_resource_runtime(monkeypatch) -> None:
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    module = importlib.import_module("classic.tianyi_service")
    service = object.__new__(module.TianyiService)

    primary = _make_task("task-primary", "game.part1.rar", status="complete", progress=100.0, speed=0, updated_at=20)
    secondary = _make_task("task-secondary", "game.part2.rar", status="waiting", progress=0.0, speed=0, updated_at=21)
    archive_set = ArchiveSet(
        archive_type="rar_part",
        base_name="game",
        parts=[
            ArchivePart(path=Path(primary.local_path), part_index=1, label=primary.file_name),
            ArchivePart(path=Path(secondary.local_path), part_index=2, label=secondary.file_name),
        ],
        entry_file=Path(primary.local_path),
        is_complete=True,
        detected_rule="partN.rar",
    )
    bundle = {
        "primary_task": primary,
        "primary_name": primary.file_name,
        "members": [primary, secondary],
        "archive_set": archive_set,
    }

    monkeypatch.setattr(service, "_resolve_multipart_archive_bundle", lambda task: bundle)
    monkeypatch.setattr(service, "_resolve_task_local_path", lambda task: task.local_path)
    monkeypatch.setattr(service, "_task_expected_download_bytes", lambda task: int(task.file_size))
    monkeypatch.setattr(
        service,
        "_task_completed_download_bytes",
        lambda task, *, total_bytes=0: int(total_bytes or task.file_size) if task.status == "complete" else 0,
    )

    view = service._build_aggregated_bundle_task_view([primary, secondary])

    assert view is not None
    assert view["bundle_collapsed"] is True
    assert view["bundle_member_count"] == 2
    assert view["notice"] == "分卷下载 1/2"
