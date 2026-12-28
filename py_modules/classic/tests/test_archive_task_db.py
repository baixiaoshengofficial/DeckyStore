from __future__ import annotations

from classic.archive_task_db import ArchiveTaskDb
from classic.archive_task_models import FileTaskSnapshot, ResourceTaskSnapshot


def test_archive_task_db_roundtrip(tmp_path) -> None:
    db = ArchiveTaskDb(str(tmp_path / "archive.sqlite3"))
    db.initialize()
    db.upsert_resource_task(
        {
            "resource_id": "res-1",
            "task_id": "task-1",
            "game_id": "PS3CH108",
            "game_title": "战神升天",
            "share_id": "share-1",
            "download_dir": "/tmp/downloads",
            "extract_dir": "/tmp/install",
            "state": "archive_validating",
            "entry_file": "/tmp/downloads/PS3CH108.part01.rar",
            "missing_parts": ["PS3CH108.part09.rar"],
            "stage_timestamps": {
                "archive_detecting": 1710000000,
                "archive_validating": 1710000010,
            },
            "error_code": "archive_missing_part",
            "error_message": "缺少分卷文件: PS3CH108.part09.rar",
            "last_failure_code": "archive_missing_part",
            "last_failure_message": "缺少分卷文件: PS3CH108.part09.rar",
            "last_failure_at": 1710000020,
            "validation_tool": "7z",
        }
    )
    db.upsert_file_task(
        {
            "file_key": "task-1",
            "resource_id": "res-1",
            "task_id": "task-1",
            "file_name": "PS3CH108.part01.rar",
            "local_path": "/tmp/downloads/PS3CH108.part01.rar",
            "expected_size": 1024,
            "downloaded_size": 1024,
            "status": "complete",
            "retry_count": 1,
            "last_error": "",
            "archive_role": "primary",
        }
    )

    snapshot = db.get_resource_task_by_task_id("task-1")
    assert snapshot is not None
    assert snapshot["state"] == "archive_validating"
    assert snapshot["entry_file"].endswith("PS3CH108.part01.rar")
    assert snapshot["missing_parts"] == ["PS3CH108.part09.rar"]
    assert snapshot["stage_timestamps"]["archive_detecting"] == 1710000000
    assert snapshot["last_failure_code"] == "archive_missing_part"
    assert snapshot["last_failure_at"] == 1710000020


def test_archive_task_db_model_roundtrip(tmp_path) -> None:
    db = ArchiveTaskDb(str(tmp_path / "archive.sqlite3"))
    db.initialize()
    db.upsert_resource_task(
        ResourceTaskSnapshot(
            resource_id="res-2",
            task_id="task-2",
            game_id="PS3CH109",
            game_title="测试资源",
            share_id="share-2",
            download_dir="/tmp/downloads",
            extract_dir="/tmp/install",
            state="extracting",
            entry_file="/tmp/downloads/game.7z.001",
            stage_timestamps={"extracting": 1710000100},
            updated_at=1710000101,
        )
    )
    db.upsert_file_task(
        FileTaskSnapshot(
            file_key="file-2",
            resource_id="res-2",
            task_id="task-2",
            file_name="game.7z.001",
            local_path="/tmp/downloads/game.7z.001",
            expected_size=2048,
            downloaded_size=2048,
            status="complete",
            archive_role="primary",
            updated_at=1710000101,
        )
    )

    model = db.get_resource_task_model_by_task_id("task-2")
    assert model is not None
    assert model.resource_id == "res-2"
    assert model.state == "extracting"

    resources = db.list_resource_task_models()
    files = db.list_file_task_models()
    assert len(resources) == 1
    assert len(files) == 1
    assert files[0].resource_id == "res-2"
