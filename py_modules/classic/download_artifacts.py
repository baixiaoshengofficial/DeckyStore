from __future__ import annotations

import os
import time
from typing import Any, Callable, Dict, Optional

from classic.tianyi_store import TianyiTaskRecord


def _safe_int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except Exception:
        return default


def inspect_task_local_download(
    task: TianyiTaskRecord,
    *,
    ensure_task_resume_metadata: Callable[[TianyiTaskRecord], None],
) -> Dict[str, Any]:
    """检查本地目标文件与 aria2 控制文件状态。"""
    ensure_task_resume_metadata(task)
    local_path = str(getattr(task, "local_path", "") or "").strip()
    control_path = f"{local_path}.aria2" if local_path else ""
    file_exists = bool(local_path and os.path.isfile(local_path))
    control_exists = bool(control_path and os.path.isfile(control_path))

    actual_size = -1
    if file_exists:
        try:
            actual_size = max(0, int(os.path.getsize(local_path)))
        except Exception:
            actual_size = -1

    expected_size = max(
        0,
        _safe_int(getattr(task, "expected_size", 0), 0) or _safe_int(getattr(task, "file_size", 0), 0),
    )

    state = "missing"
    if file_exists and actual_size >= 0:
        if expected_size > 0 and actual_size > expected_size:
            state = "invalid"
        elif expected_size > 0 and actual_size == expected_size:
            state = "complete"
        elif actual_size > 0:
            state = "partial"
        else:
            state = "empty"
    elif control_exists:
        state = "control_only"

    progress = 0.0
    if expected_size > 0 and actual_size > 0:
        progress = min(100.0, (actual_size * 100.0) / expected_size)

    return {
        "local_path": local_path,
        "control_path": control_path,
        "file_exists": file_exists,
        "control_exists": control_exists,
        "actual_size": actual_size,
        "expected_size": expected_size,
        "state": state,
        "progress": round(progress, 2),
    }


def remove_download_artifact_file(path: str) -> bool:
    """删除单个下载产物文件，忽略已不存在的情况。"""
    target = str(path or "").strip()
    if not target:
        return False
    try:
        if not os.path.exists(target):
            return False
        os.remove(target)
        return True
    except Exception:
        return False


def cleanup_completed_download_control_file(
    task: TianyiTaskRecord,
    *,
    ensure_task_resume_metadata: Callable[[TianyiTaskRecord], None],
    inspection: Optional[Dict[str, Any]] = None,
    reason: str = "completed",
    logger: Any = None,
) -> bool:
    """为已完成文件清理残留 `.aria2` 控制文件，避免误判仍在写入。"""
    info = inspection or inspect_task_local_download(
        task,
        ensure_task_resume_metadata=ensure_task_resume_metadata,
    )
    control_path = str(info.get("control_path", "") or "").strip()
    if not control_path or not bool(info.get("control_exists")):
        return False

    state = str(info.get("state", "") or "").strip().lower()
    actual_size = max(0, _safe_int(info.get("actual_size", 0), 0))
    expected_size = max(0, _safe_int(info.get("expected_size", 0), 0))
    task_status = str(getattr(task, "status", "") or "").strip().lower()
    is_safe_complete = state == "complete" or (
        task_status == "complete" and actual_size > 0 and (expected_size <= 0 or actual_size == expected_size)
    )
    if not is_safe_complete:
        return False

    removed = remove_download_artifact_file(control_path)
    if removed and logger is not None:
        try:
            logger.info(
                "Removed stale aria2 control file: task_id=%s reason=%s file=%s",
                str(getattr(task, "task_id", "") or "").strip(),
                reason,
                control_path,
            )
        except Exception:
            pass
    return removed


def quarantine_stale_download_file(local_path: str, *, reason: str = "stale") -> str:
    """隔离丢失 aria2 控制文件的残留下载，避免 aria2 为防止截断而拒绝继续。"""
    normalized = str(local_path or "").strip()
    if not normalized or not os.path.exists(normalized):
        return ""

    stamp = time.strftime("%Y%m%d-%H%M%S", time.localtime())
    suffix = str(reason or "stale").strip().replace(" ", "-") or "stale"
    candidate = f"{normalized}.freedeck-{suffix}-{stamp}"
    target = candidate
    index = 1
    while os.path.exists(target) or os.path.exists(f"{target}.aria2"):
        index += 1
        target = f"{candidate}.{index}"

    try:
        os.rename(normalized, target)
    except Exception:
        return ""

    control_path = f"{normalized}.aria2"
    if os.path.exists(control_path):
        try:
            os.rename(control_path, f"{target}.aria2")
        except Exception:
            pass

    return target


def reset_broken_download_artifacts(
    task: TianyiTaskRecord,
    *,
    ensure_task_resume_metadata: Callable[[TianyiTaskRecord], None],
    inspection: Optional[Dict[str, Any]] = None,
    reason: str = "broken",
    logger: Any = None,
) -> Dict[str, Any]:
    """清理明显损坏的本地下载产物，避免脏 `.aria2` / 半包阻塞后续恢复。"""
    info = inspection or inspect_task_local_download(
        task,
        ensure_task_resume_metadata=ensure_task_resume_metadata,
    )
    state = str(info.get("state", "") or "").strip().lower()
    local_path = str(info.get("local_path", "") or "").strip()
    control_path = str(info.get("control_path", "") or "").strip()

    removed_files = []
    quarantined_path = ""
    changed = False

    if state == "control_only":
        if remove_download_artifact_file(control_path):
            removed_files.append(control_path)
            changed = True
    elif state == "empty":
        if remove_download_artifact_file(local_path):
            removed_files.append(local_path)
            changed = True
        if remove_download_artifact_file(control_path):
            removed_files.append(control_path)
            changed = True
    elif state == "invalid":
        quarantined_path = quarantine_stale_download_file(local_path, reason=reason)
        changed = bool(quarantined_path)

    if changed and logger is not None:
        try:
            logger.warning(
                "Reset broken download artifacts: task_id=%s reason=%s state=%s removed=%s quarantined=%s",
                str(getattr(task, "task_id", "") or "").strip(),
                reason,
                state,
                removed_files,
                quarantined_path,
            )
        except Exception:
            pass

    return {
        "changed": changed,
        "state": state,
        "removed_files": removed_files,
        "quarantined_path": quarantined_path,
    }
