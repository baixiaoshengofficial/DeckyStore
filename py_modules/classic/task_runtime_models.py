from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, List


@dataclass
class FileTaskRuntime:
    """运行时的文件级任务视图。"""

    task_id: str
    file_name: str
    local_path: str
    status: str
    progress: float
    speed: int
    expected_bytes: int
    completed_bytes: int
    error_reason: str = ""
    retry_count: int = 0
    archive_role: str = ""
    updated_at: int = 0
    task_ref: Any = None


@dataclass
class ResourceTaskRuntime:
    """运行时的资源级任务视图。"""

    resource_id: str
    owner_task_id: str
    display_name: str
    primary_file_name: str
    status: str
    progress: float
    total_speed: int
    total_bytes: int
    completed_bytes: int
    file_count: int
    completed_file_count: int
    updated_at: int
    install_status: str = ""
    install_progress: float = 0.0
    install_message: str = ""
    archive_state: str = ""
    archive_error_code: str = ""
    error_reason: str = ""
    file_tasks: List[FileTaskRuntime] = field(default_factory=list)
    owner_task_ref: Any = None
