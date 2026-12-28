from __future__ import annotations

import json
import os
import threading
import time
from typing import Dict, Iterable, List

from classic.archive_task_models import FileTaskSnapshot, ResourceTaskSnapshot


class ArchiveDebugSnapshotStore:
    """归档流水线调试快照存储。

    该快照是面向排障的 JSON 导出，不参与运行时主状态恢复。
    """

    def __init__(self, snapshot_path: str):
        self._snapshot_path = str(snapshot_path or "").strip()
        self._lock = threading.RLock()

    @property
    def snapshot_path(self) -> str:
        return self._snapshot_path

    def save(
        self,
        *,
        resources: Iterable[ResourceTaskSnapshot],
        file_tasks: Iterable[FileTaskSnapshot],
    ) -> None:
        if not self._snapshot_path:
            return

        resource_list = list(resources or [])
        file_list = list(file_tasks or [])
        files_by_resource: Dict[str, List[dict]] = {}
        for file_task in file_list:
            files_by_resource.setdefault(file_task.resource_id, []).append(file_task.to_payload())

        payload = {
            "generated_at": int(time.time()),
            "resource_count": len(resource_list),
            "file_task_count": len(file_list),
            "resources": [],
        }
        for resource in resource_list:
            item = resource.to_payload()
            item["file_tasks"] = list(files_by_resource.get(resource.resource_id, []))
            payload["resources"].append(item)

        parent = os.path.dirname(self._snapshot_path)
        if parent:
            os.makedirs(parent, exist_ok=True)
        tmp_path = f"{self._snapshot_path}.tmp"
        with self._lock:
            with open(tmp_path, "w", encoding="utf-8") as handle:
                json.dump(payload, handle, ensure_ascii=False, indent=2, sort_keys=True)
            os.replace(tmp_path, self._snapshot_path)
