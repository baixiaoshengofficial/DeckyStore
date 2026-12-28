from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Dict, Optional

from classic.tianyi_store import TianyiTaskRecord


@dataclass
class DownloadRequestContext:
    direct_url: str = ""
    cookie: str = ""
    referer: str = ""
    user_agent: str = ""
    extra_headers: Dict[str, str] = field(default_factory=dict)


@dataclass
class DownloadRecreateResult:
    ok: bool
    new_gid: str = ""
    local_size: int = 0
    local_progress: float = 0.0


def normalize_extra_headers(extra_headers: Optional[Dict[str, Any]] = None) -> Dict[str, str]:
    normalized: Dict[str, str] = {}
    for key, value in dict(extra_headers or {}).items():
        normalized_key = str(key or "").strip()
        normalized_value = str(value or "").strip()
        if not normalized_key or not normalized_value:
            continue
        normalized[normalized_key] = normalized_value
    return normalized


def build_download_request_context(
    *,
    direct_url: str = "",
    cookie: str = "",
    referer: str = "",
    user_agent: str = "",
    extra_headers: Optional[Dict[str, Any]] = None,
) -> DownloadRequestContext:
    return DownloadRequestContext(
        direct_url=str(direct_url or "").strip(),
        cookie=str(cookie or "").strip(),
        referer=str(referer or "").strip(),
        user_agent=str(user_agent or "").strip(),
        extra_headers=normalize_extra_headers(extra_headers),
    )


async def try_refresh_download_in_place(
    *,
    aria2: Any,
    task: TianyiTaskRecord,
    request: DownloadRequestContext,
    old_gid: str,
    reason: str,
    desired_paused: bool,
    local_progress: float,
    local_size: int,
    supports_resume: bool,
    resumable_reasons: set[str],
    update_task_resume_state: Callable[..., None],
    build_resume_message: Callable[..., str],
    now_wall_ts: Callable[[], int],
    logger: Any = None,
) -> bool:
    if not old_gid or reason not in resumable_reasons:
        return False
    if not str(request.direct_url or "").strip():
        return False

    try:
        try:
            await aria2.pause(old_gid)
        except Exception:
            pass
        await aria2.replace_uri(old_gid, request.direct_url)
        if not desired_paused:
            try:
                await aria2.resume(old_gid)
            except Exception:
                pass
        task.gid = old_gid
        task.status = "paused" if desired_paused else "waiting"
        task.progress = round(max(float(task.progress or 0.0), float(local_progress or 0.0)), 2)
        task.speed = 0
        task.error_reason = ""
        update_task_resume_state(
            task,
            state="resuming",
            message=build_resume_message(task, reason, from_bytes=local_size),
            reason=reason,
            from_bytes=local_size,
            capable=supports_resume,
            increment_attempt=True,
        )
        task.updated_at = now_wall_ts()
        if logger is not None:
            try:
                logger.info(
                    "Resume task refreshed in place: task_id=%s reason=%s gid=%s from_bytes=%s",
                    str(getattr(task, "task_id", "") or "").strip(),
                    reason,
                    old_gid,
                    local_size,
                )
            except Exception:
                pass
        return True
    except Exception as exc:
        if logger is not None:
            try:
                logger.info(
                    "Resume task in-place refresh failed, fallback recreate: task_id=%s reason=%s gid=%s err=%s",
                    str(getattr(task, "task_id", "") or "").strip(),
                    reason,
                    old_gid,
                    exc,
                )
            except Exception:
                pass
        return False


async def try_bind_existing_download(
    *,
    task: TianyiTaskRecord,
    allow_bind_existing: bool,
    desired_paused: bool,
    expected_size: int,
    local_size: int,
    local_progress: float,
    find_existing_download: Callable[[TianyiTaskRecord], Awaitable[Optional[Dict[str, Any]]]],
    pause_download: Callable[[str], Awaitable[None]],
    update_task_resume_state: Callable[..., None],
    build_resume_message: Callable[..., str],
    now_wall_ts: Callable[[], int],
    reason: str,
) -> bool:
    if not allow_bind_existing:
        return False

    rebound = await find_existing_download(task)
    if rebound is None:
        return False

    rebound_gid = str(rebound.get("gid", "") or "").strip()
    rebound_status = str(rebound.get("status", "") or "waiting").strip().lower() or "waiting"
    rebound_total = max(0, int(rebound.get("totalLength") or expected_size or 0))
    rebound_completed = max(0, int(rebound.get("completedLength") or local_size or 0))
    rebound_speed = max(0, int(rebound.get("downloadSpeed") or 0))

    if desired_paused and rebound_status in {"active", "waiting"}:
        try:
            await pause_download(rebound_gid)
            rebound_status = "paused"
            rebound_speed = 0
        except Exception:
            pass

    rebound_progress = float(local_progress or 0.0)
    if rebound_total > 0:
        rebound_progress = min(100.0, (rebound_completed * 100.0) / rebound_total)

    task.gid = rebound_gid
    task.status = "paused" if desired_paused else rebound_status
    task.progress = round(max(float(task.progress or 0.0), rebound_progress), 2)
    task.speed = 0 if desired_paused else rebound_speed
    task.error_reason = ""
    update_task_resume_state(
        task,
        state="resuming",
        message=build_resume_message(task, reason, from_bytes=max(local_size, rebound_completed)),
        reason=reason,
        from_bytes=max(local_size, rebound_completed),
        capable=True,
        increment_attempt=True,
    )
    task.updated_at = now_wall_ts()
    return True


async def recreate_download_with_retry(
    *,
    aria2: Any,
    task: TianyiTaskRecord,
    old_gid: str,
    file_name: str,
    desired_paused: bool,
    create_download: Callable[[], Awaitable[str]],
    quarantine_stale_download_file: Callable[[TianyiTaskRecord], str],
    logger: Any = None,
) -> DownloadRecreateResult:
    if old_gid:
        try:
            await aria2.remove(old_gid)
        except Exception:
            pass

    local_size = 0
    local_progress = 0.0
    try:
        try:
            new_gid = await create_download()
        except Exception as exc:
            message = str(exc or "").strip()
            lower = message.lower()
            missing_control = (
                "control file(*.aria2) does not exist" in lower
                or "prevent your file from being truncated to 0" in lower
            )
            if not missing_control:
                raise
            quarantined_path = quarantine_stale_download_file(task)
            if not quarantined_path:
                raise
            if logger is not None:
                try:
                    logger.warning(
                        "Retry aria2 add_uri after quarantining stale partial file: task_id=%s file=%s quarantined=%s",
                        str(getattr(task, "task_id", "") or "").strip(),
                        file_name,
                        quarantined_path,
                    )
                except Exception:
                    pass
            new_gid = await create_download()

        if desired_paused:
            try:
                await aria2.pause(new_gid)
            except Exception:
                pass
        return DownloadRecreateResult(ok=True, new_gid=new_gid, local_size=local_size, local_progress=local_progress)
    except Exception:
        raise
