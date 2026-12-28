from __future__ import annotations

import json
import os
import sqlite3
import threading
import time
from typing import Any, Dict, List, Optional

from classic.archive_task_models import FileTaskSnapshot, ResourceTaskSnapshot


def _now_ts() -> int:
    return int(time.time())


class ArchiveTaskDb:
    """归档流水线的 SQLite 持久化存储。"""

    def __init__(self, db_path: str):
        self._db_path = str(db_path or "").strip()
        self._lock = threading.RLock()

    @property
    def db_path(self) -> str:
        return self._db_path

    def initialize(self) -> None:
        if not self._db_path:
            return
        parent = os.path.dirname(self._db_path)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with self._connect() as conn:
            conn.executescript(
                """
                PRAGMA journal_mode=WAL;
                PRAGMA synchronous=NORMAL;

                CREATE TABLE IF NOT EXISTS resource_tasks (
                    resource_id TEXT PRIMARY KEY,
                    task_id TEXT NOT NULL,
                    game_id TEXT NOT NULL DEFAULT '',
                    game_title TEXT NOT NULL DEFAULT '',
                    share_id TEXT NOT NULL DEFAULT '',
                    download_dir TEXT NOT NULL DEFAULT '',
                    extract_dir TEXT NOT NULL DEFAULT '',
                    state TEXT NOT NULL DEFAULT '',
                    entry_file TEXT NOT NULL DEFAULT '',
                    missing_parts_json TEXT NOT NULL DEFAULT '[]',
                    stage_timestamps_json TEXT NOT NULL DEFAULT '{}',
                    error_code TEXT NOT NULL DEFAULT '',
                    error_message TEXT NOT NULL DEFAULT '',
                    last_failure_code TEXT NOT NULL DEFAULT '',
                    last_failure_message TEXT NOT NULL DEFAULT '',
                    last_failure_at INTEGER NOT NULL DEFAULT 0,
                    validation_tool TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL DEFAULT 0,
                    updated_at INTEGER NOT NULL DEFAULT 0
                );

                CREATE INDEX IF NOT EXISTS idx_resource_tasks_task_id
                ON resource_tasks(task_id);

                CREATE TABLE IF NOT EXISTS file_tasks (
                    file_key TEXT PRIMARY KEY,
                    resource_id TEXT NOT NULL,
                    task_id TEXT NOT NULL,
                    file_name TEXT NOT NULL DEFAULT '',
                    local_path TEXT NOT NULL DEFAULT '',
                    expected_size INTEGER NOT NULL DEFAULT 0,
                    downloaded_size INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL DEFAULT '',
                    retry_count INTEGER NOT NULL DEFAULT 0,
                    last_error TEXT NOT NULL DEFAULT '',
                    archive_role TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL DEFAULT 0,
                    updated_at INTEGER NOT NULL DEFAULT 0
                );

                CREATE INDEX IF NOT EXISTS idx_file_tasks_resource_id
                ON file_tasks(resource_id);

                CREATE INDEX IF NOT EXISTS idx_file_tasks_task_id
                ON file_tasks(task_id);
                """
            )
            self._ensure_resource_task_columns(conn)
            conn.commit()

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self._db_path, timeout=10.0, check_same_thread=False)

    def _ensure_resource_task_columns(self, conn: sqlite3.Connection) -> None:
        expected_columns = {
            "stage_timestamps_json": "TEXT NOT NULL DEFAULT '{}'",
            "last_failure_code": "TEXT NOT NULL DEFAULT ''",
            "last_failure_message": "TEXT NOT NULL DEFAULT ''",
            "last_failure_at": "INTEGER NOT NULL DEFAULT 0",
        }
        rows = conn.execute("PRAGMA table_info(resource_tasks)").fetchall()
        existing = {str(row[1] or "").strip() for row in rows}
        for name, ddl in expected_columns.items():
            if name in existing:
                continue
            conn.execute(f"ALTER TABLE resource_tasks ADD COLUMN {name} {ddl}")

    def upsert_resource_task(self, payload: Dict[str, Any] | ResourceTaskSnapshot) -> None:
        snapshot = payload if isinstance(payload, ResourceTaskSnapshot) else ResourceTaskSnapshot.from_payload(payload)
        resource_id = str(snapshot.resource_id or "").strip()
        if not resource_id:
            return
        now = _now_ts()
        created_at = max(0, int(snapshot.created_at or 0)) or now
        updated_at = max(0, int(snapshot.updated_at or 0)) or now
        missing_parts = list(snapshot.missing_parts or [])
        stage_timestamps = dict(snapshot.stage_timestamps or {})
        normalized_stage_timestamps: Dict[str, int] = {}
        for raw_key, raw_value in stage_timestamps.items():
            key = str(raw_key or "").strip()
            if not key:
                continue
            try:
                value = max(0, int(raw_value or 0))
            except Exception:
                value = 0
            if value <= 0:
                continue
            normalized_stage_timestamps[key] = value

        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO resource_tasks (
                    resource_id, task_id, game_id, game_title, share_id, download_dir,
                    extract_dir, state, entry_file, missing_parts_json, stage_timestamps_json, error_code,
                    error_message, last_failure_code, last_failure_message, last_failure_at, validation_tool, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(resource_id) DO UPDATE SET
                    task_id=excluded.task_id,
                    game_id=excluded.game_id,
                    game_title=excluded.game_title,
                    share_id=excluded.share_id,
                    download_dir=excluded.download_dir,
                    extract_dir=excluded.extract_dir,
                    state=excluded.state,
                    entry_file=excluded.entry_file,
                    missing_parts_json=excluded.missing_parts_json,
                    stage_timestamps_json=excluded.stage_timestamps_json,
                    error_code=excluded.error_code,
                    error_message=excluded.error_message,
                    last_failure_code=excluded.last_failure_code,
                    last_failure_message=excluded.last_failure_message,
                    last_failure_at=excluded.last_failure_at,
                    validation_tool=excluded.validation_tool,
                    updated_at=excluded.updated_at
                """,
                (
                    resource_id,
                    str(snapshot.task_id or "").strip(),
                    str(snapshot.game_id or "").strip(),
                    str(snapshot.game_title or "").strip(),
                    str(snapshot.share_id or "").strip(),
                    str(snapshot.download_dir or "").strip(),
                    str(snapshot.extract_dir or "").strip(),
                    str(snapshot.state or "").strip(),
                    str(snapshot.entry_file or "").strip(),
                    json.dumps(missing_parts, ensure_ascii=False),
                    json.dumps(normalized_stage_timestamps, ensure_ascii=False, sort_keys=True),
                    str(snapshot.error_code or "").strip(),
                    str(snapshot.error_message or "").strip(),
                    str(snapshot.last_failure_code or "").strip(),
                    str(snapshot.last_failure_message or "").strip(),
                    max(0, int(snapshot.last_failure_at or 0)),
                    str(snapshot.validation_tool or "").strip(),
                    created_at,
                    updated_at,
                ),
            )
            conn.commit()

    def upsert_file_task(self, payload: Dict[str, Any] | FileTaskSnapshot) -> None:
        snapshot = payload if isinstance(payload, FileTaskSnapshot) else FileTaskSnapshot.from_payload(payload)
        file_key = str(snapshot.file_key or "").strip()
        if not file_key:
            return
        now = _now_ts()
        created_at = max(0, int(snapshot.created_at or 0)) or now
        updated_at = max(0, int(snapshot.updated_at or 0)) or now

        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO file_tasks (
                    file_key, resource_id, task_id, file_name, local_path, expected_size,
                    downloaded_size, status, retry_count, last_error, archive_role,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(file_key) DO UPDATE SET
                    resource_id=excluded.resource_id,
                    task_id=excluded.task_id,
                    file_name=excluded.file_name,
                    local_path=excluded.local_path,
                    expected_size=excluded.expected_size,
                    downloaded_size=excluded.downloaded_size,
                    status=excluded.status,
                    retry_count=excluded.retry_count,
                    last_error=excluded.last_error,
                    archive_role=excluded.archive_role,
                    updated_at=excluded.updated_at
                """,
                (
                    file_key,
                    str(snapshot.resource_id or "").strip(),
                    str(snapshot.task_id or "").strip(),
                    str(snapshot.file_name or "").strip(),
                    str(snapshot.local_path or "").strip(),
                    max(0, int(snapshot.expected_size or 0)),
                    max(0, int(snapshot.downloaded_size or 0)),
                    str(snapshot.status or "").strip(),
                    max(0, int(snapshot.retry_count or 0)),
                    str(snapshot.last_error or "").strip(),
                    str(snapshot.archive_role or "").strip(),
                    created_at,
                    updated_at,
                ),
            )
            conn.commit()

    def _row_to_resource_snapshot(self, row: sqlite3.Row) -> ResourceTaskSnapshot:
        data = dict(row)
        try:
            data["missing_parts"] = json.loads(str(data.get("missing_parts_json", "[]") or "[]"))
        except Exception:
            data["missing_parts"] = []
        try:
            data["stage_timestamps"] = json.loads(str(data.get("stage_timestamps_json", "{}") or "{}"))
        except Exception:
            data["stage_timestamps"] = {}
        return ResourceTaskSnapshot.from_payload(data)

    def _row_to_file_snapshot(self, row: sqlite3.Row) -> FileTaskSnapshot:
        return FileTaskSnapshot.from_payload(dict(row))

    def get_resource_task_model_by_task_id(self, task_id: str) -> Optional[ResourceTaskSnapshot]:
        target = str(task_id or "").strip()
        if not target:
            return None
        with self._lock, self._connect() as conn:
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                """
                SELECT *
                FROM resource_tasks
                WHERE task_id = ?
                ORDER BY updated_at DESC
                LIMIT 1
                """,
                (target,),
            ).fetchone()
        if row is None:
            return None
        return self._row_to_resource_snapshot(row)

    def get_resource_task_by_task_id(self, task_id: str) -> Optional[Dict[str, Any]]:
        snapshot = self.get_resource_task_model_by_task_id(task_id)
        return snapshot.to_payload() if snapshot is not None else None

    def list_resource_task_models(self) -> List[ResourceTaskSnapshot]:
        with self._lock, self._connect() as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """
                SELECT *
                FROM resource_tasks
                ORDER BY updated_at DESC
                """
            ).fetchall()
        return [self._row_to_resource_snapshot(row) for row in rows]

    def list_resource_tasks(self) -> List[Dict[str, Any]]:
        return [item.to_payload() for item in self.list_resource_task_models()]

    def list_file_task_models(self) -> List[FileTaskSnapshot]:
        with self._lock, self._connect() as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """
                SELECT *
                FROM file_tasks
                ORDER BY updated_at DESC, file_name ASC
                """
            ).fetchall()
        return [self._row_to_file_snapshot(row) for row in rows]
