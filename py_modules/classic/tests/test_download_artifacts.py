from __future__ import annotations

import os
import tempfile

from classic.download_artifacts import (
    cleanup_completed_download_control_file,
    inspect_task_local_download,
    quarantine_stale_download_file,
    reset_broken_download_artifacts,
)
from classic.tianyi_store import TianyiTaskRecord


def _make_task(local_path: str, *, file_size: int, status: str = "waiting") -> TianyiTaskRecord:
    download_dir = os.path.dirname(local_path)
    return TianyiTaskRecord(
        task_id="task-local",
        gid="gid-local",
        game_id="GAME001",
        game_title="Test Game",
        share_code="",
        share_id="share-1",
        file_id="file-1",
        file_name=os.path.basename(local_path),
        file_size=file_size,
        expected_size=file_size,
        download_dir=download_dir,
        local_path=local_path,
        status=status,
        progress=0.0,
        speed=0,
    )


def _ensure_task_resume_metadata(task: TianyiTaskRecord) -> None:
    task.local_path = str(getattr(task, "local_path", "") or "").strip()
    task.expected_size = max(0, int(getattr(task, "expected_size", 0) or getattr(task, "file_size", 0) or 0))


def test_inspect_and_cleanup_completed_control_file() -> None:
    with tempfile.TemporaryDirectory(prefix="freedeck_test_artifacts_") as temp_dir:
        local_path = os.path.join(temp_dir, "game.pkg")
        control_path = f"{local_path}.aria2"
        with open(local_path, "wb") as handle:
            handle.write(b"x" * 1024)
        with open(control_path, "wb") as handle:
            handle.write(b"control")

        task = _make_task(local_path, file_size=1024, status="complete")
        info = inspect_task_local_download(task, ensure_task_resume_metadata=_ensure_task_resume_metadata)

        assert info["state"] == "complete"
        assert info["control_exists"] is True

        removed = cleanup_completed_download_control_file(
            task,
            ensure_task_resume_metadata=_ensure_task_resume_metadata,
            inspection=info,
        )
        assert removed is True
        assert os.path.exists(control_path) is False


def test_reset_invalid_download_quarantines_file() -> None:
    with tempfile.TemporaryDirectory(prefix="freedeck_test_artifacts_") as temp_dir:
        local_path = os.path.join(temp_dir, "game.pkg")
        with open(local_path, "wb") as handle:
            handle.write(b"x" * 2048)

        task = _make_task(local_path, file_size=1024)
        result = reset_broken_download_artifacts(
            task,
            ensure_task_resume_metadata=_ensure_task_resume_metadata,
            reason="size-mismatch",
        )

        assert result["changed"] is True
        quarantined_path = str(result["quarantined_path"] or "").strip()
        assert quarantined_path
        assert os.path.exists(local_path) is False
        assert os.path.exists(quarantined_path) is True


def test_quarantine_stale_download_moves_control_file_too() -> None:
    with tempfile.TemporaryDirectory(prefix="freedeck_test_artifacts_") as temp_dir:
        local_path = os.path.join(temp_dir, "game.pkg")
        control_path = f"{local_path}.aria2"
        with open(local_path, "wb") as handle:
            handle.write(b"x" * 128)
        with open(control_path, "wb") as handle:
            handle.write(b"control")

        target = quarantine_stale_download_file(local_path, reason="stale")

        assert target
        assert os.path.exists(local_path) is False
        assert os.path.exists(control_path) is False
        assert os.path.exists(target) is True
        assert os.path.exists(f"{target}.aria2") is True
