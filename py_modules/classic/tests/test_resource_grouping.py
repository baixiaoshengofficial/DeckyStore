from __future__ import annotations

import importlib
import sys
import types
from pathlib import Path

from classic.archive_models import ArchivePart, ArchiveSet
from classic.tianyi_store import TianyiTaskRecord


def _make_task(task_id: str, file_name: str, *, updated_at: int) -> TianyiTaskRecord:
    return TianyiTaskRecord(
        task_id=task_id,
        gid=task_id,
        game_id="PS3TEST001",
        game_title="Test",
        share_code="",
        share_id="share-1",
        file_id=task_id,
        file_name=file_name,
        file_size=1024,
        download_dir="/tmp/freedeck-test",
        local_path=f"/tmp/freedeck-test/{file_name}",
        status="complete",
        progress=100.0,
        speed=0,
        created_at=updated_at - 10,
        updated_at=updated_at,
    )


def _load_service_class():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    module = importlib.import_module("classic.tianyi_service")
    return module.TianyiService


def test_resource_id_groups_archive_parts_under_same_bundle(monkeypatch) -> None:
    TianyiService = _load_service_class()
    service = object.__new__(TianyiService)

    primary = _make_task("task-primary", "game.7z.001", updated_at=100)
    secondary = _make_task("task-secondary", "game.7z.002", updated_at=90)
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

    resource_a = service._build_resource_task_id(primary, bundle=bundle)
    resource_b = service._build_resource_task_id(secondary, bundle=bundle)

    assert resource_a == resource_b
    assert resource_a.endswith("|game.7z")


def test_sync_download_tasks_to_archive_db_dedupes_resource_rows(monkeypatch) -> None:
    TianyiService = _load_service_class()
    service = object.__new__(TianyiService)

    primary = _make_task("task-primary", "game.7z.001", updated_at=200)
    secondary = _make_task("task-secondary", "game.7z.002", updated_at=150)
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

    class FakeArchiveDb:
        def __init__(self) -> None:
            self.resource_rows = []
            self.file_rows = []

        def upsert_resource_task(self, payload):
            self.resource_rows.append(payload.to_payload())

        def upsert_file_task(self, payload):
            self.file_rows.append(payload.to_payload())

    service.archive_db = FakeArchiveDb()
    service._resolve_multipart_archive_bundle = lambda task: bundle
    service._resolve_task_local_path = lambda task: task.local_path

    service._sync_download_tasks_to_archive_db([primary, secondary])

    assert len(service.archive_db.resource_rows) == 1
    assert service.archive_db.resource_rows[0]["task_id"] == primary.task_id
    assert len(service.archive_db.file_rows) == 2
    assert {row["archive_role"] for row in service.archive_db.file_rows} == {"primary", "member"}
