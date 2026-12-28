from __future__ import annotations

import json

from classic.archive_debug_snapshot_store import ArchiveDebugSnapshotStore
from classic.archive_task_models import FileTaskSnapshot, ResourceTaskSnapshot


def test_archive_debug_snapshot_store_writes_resource_and_file_views(tmp_path) -> None:
    snapshot_path = tmp_path / "archive_pipeline_snapshot.json"
    store = ArchiveDebugSnapshotStore(str(snapshot_path))

    resources = [
        ResourceTaskSnapshot(
            resource_id="res-1",
            task_id="task-1",
            game_id="PS3CH108",
            game_title="战神升天",
            state="archive_validating",
            entry_file="/tmp/game.7z.001",
            missing_parts=["game.7z.003"],
            stage_timestamps={"archive_detecting": 1, "archive_validating": 2},
            updated_at=10,
        )
    ]
    file_tasks = [
        FileTaskSnapshot(
            file_key="file-1",
            resource_id="res-1",
            task_id="task-1",
            file_name="game.7z.001",
            local_path="/tmp/game.7z.001",
            expected_size=100,
            downloaded_size=100,
            status="complete",
            archive_role="primary",
            updated_at=10,
        ),
        FileTaskSnapshot(
            file_key="file-2",
            resource_id="res-1",
            task_id="task-2",
            file_name="game.7z.002",
            local_path="/tmp/game.7z.002",
            expected_size=100,
            downloaded_size=100,
            status="complete",
            archive_role="member",
            updated_at=10,
        ),
    ]

    store.save(resources=resources, file_tasks=file_tasks)

    payload = json.loads(snapshot_path.read_text(encoding="utf-8"))
    assert payload["resource_count"] == 1
    assert payload["file_task_count"] == 2
    assert payload["resources"][0]["resource_id"] == "res-1"
    assert len(payload["resources"][0]["file_tasks"]) == 2
