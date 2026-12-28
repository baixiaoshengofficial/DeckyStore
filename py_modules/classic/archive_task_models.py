from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List


@dataclass
class ResourceTaskSnapshot:
    """资源级归档流水线快照。"""

    resource_id: str
    task_id: str
    game_id: str = ""
    game_title: str = ""
    share_id: str = ""
    download_dir: str = ""
    extract_dir: str = ""
    state: str = ""
    entry_file: str = ""
    missing_parts: List[str] = field(default_factory=list)
    stage_timestamps: Dict[str, int] = field(default_factory=dict)
    error_code: str = ""
    error_message: str = ""
    last_failure_code: str = ""
    last_failure_message: str = ""
    last_failure_at: int = 0
    validation_tool: str = ""
    created_at: int = 0
    updated_at: int = 0

    def to_payload(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_payload(cls, payload: Dict[str, Any]) -> "ResourceTaskSnapshot":
        missing_parts = payload.get("missing_parts", [])
        if not isinstance(missing_parts, list):
            missing_parts = []
        stage_timestamps = payload.get("stage_timestamps", {})
        if not isinstance(stage_timestamps, dict):
            stage_timestamps = {}
        normalized_timestamps: Dict[str, int] = {}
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
            normalized_timestamps[key] = value
        return cls(
            resource_id=str(payload.get("resource_id", "") or "").strip(),
            task_id=str(payload.get("task_id", "") or "").strip(),
            game_id=str(payload.get("game_id", "") or "").strip(),
            game_title=str(payload.get("game_title", "") or "").strip(),
            share_id=str(payload.get("share_id", "") or "").strip(),
            download_dir=str(payload.get("download_dir", "") or "").strip(),
            extract_dir=str(payload.get("extract_dir", "") or "").strip(),
            state=str(payload.get("state", "") or "").strip(),
            entry_file=str(payload.get("entry_file", "") or "").strip(),
            missing_parts=[str(item or "").strip() for item in missing_parts if str(item or "").strip()],
            stage_timestamps=normalized_timestamps,
            error_code=str(payload.get("error_code", "") or "").strip(),
            error_message=str(payload.get("error_message", "") or "").strip(),
            last_failure_code=str(payload.get("last_failure_code", "") or "").strip(),
            last_failure_message=str(payload.get("last_failure_message", "") or "").strip(),
            last_failure_at=max(0, int(payload.get("last_failure_at", 0) or 0)),
            validation_tool=str(payload.get("validation_tool", "") or "").strip(),
            created_at=max(0, int(payload.get("created_at", 0) or 0)),
            updated_at=max(0, int(payload.get("updated_at", 0) or 0)),
        )


@dataclass
class FileTaskSnapshot:
    """文件级下载/归档成员快照。"""

    file_key: str
    resource_id: str
    task_id: str = ""
    file_name: str = ""
    local_path: str = ""
    expected_size: int = 0
    downloaded_size: int = 0
    status: str = ""
    retry_count: int = 0
    last_error: str = ""
    archive_role: str = ""
    created_at: int = 0
    updated_at: int = 0

    def to_payload(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_payload(cls, payload: Dict[str, Any]) -> "FileTaskSnapshot":
        return cls(
            file_key=str(payload.get("file_key", "") or "").strip(),
            resource_id=str(payload.get("resource_id", "") or "").strip(),
            task_id=str(payload.get("task_id", "") or "").strip(),
            file_name=str(payload.get("file_name", "") or "").strip(),
            local_path=str(payload.get("local_path", "") or "").strip(),
            expected_size=max(0, int(payload.get("expected_size", 0) or 0)),
            downloaded_size=max(0, int(payload.get("downloaded_size", 0) or 0)),
            status=str(payload.get("status", "") or "").strip(),
            retry_count=max(0, int(payload.get("retry_count", 0) or 0)),
            last_error=str(payload.get("last_error", "") or "").strip(),
            archive_role=str(payload.get("archive_role", "") or "").strip(),
            created_at=max(0, int(payload.get("created_at", 0) or 0)),
            updated_at=max(0, int(payload.get("updated_at", 0) or 0)),
        )
