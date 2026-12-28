from __future__ import annotations

import asyncio
import os
import time
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Dict, Sequence


@dataclass
class DownloadSettleResult:
    ok: bool
    waited: bool = False
    cancelled: bool = False
    timed_out: bool = False
    message: str = ""


@dataclass
class BundleWaitState:
    ready: bool
    progress: float
    message: str
    archive_state: str
    missing_parts: list[str] = field(default_factory=list)


@dataclass
class BundleMemberSettleSnapshot:
    key: str
    size: int = 0
    issue: str = ""


@dataclass
class BundleSettleResult:
    ok: bool
    cancelled: bool = False
    timed_out: bool = False
    stable_hits: int = 0
    last_issue: str = ""


@dataclass
class ArchiveValidationMessages:
    extract_transition_message: str
    install_detail_message: str


@dataclass
class ArchiveValidationFailureState:
    reason: str
    bundle_message: str
    error_code: str = "archive_validation_failed"
    entry_file: str = ""
    missing_parts: list[str] = field(default_factory=list)
    validation_tool: str = ""


@dataclass
class InstallTargetResolution:
    task_platform: str
    inferred_install_target: Dict[str, str] = field(default_factory=dict)
    is_switch_entry: bool = False
    is_ps1_entry: bool = False
    is_ps2_entry: bool = False
    is_ps3_entry: bool = False
    is_psp_entry: bool = False
    is_3ds_entry: bool = False
    is_gba_entry: bool = False
    is_md_entry: bool = False
    is_nds_entry: bool = False
    is_fc_entry: bool = False


@dataclass
class ExistingInstallSnapshot:
    playtime_seconds: int = 0
    playtime_sessions: int = 0
    playtime_last_played_at: int = 0
    cloud_save_last_uploaded_at: int = 0
    playtime_active_started_at: int = 0
    playtime_active_app_id: int = 0
    steam_app_id: int = 0


def mark_bundle_members_bundled(
    *,
    members: Sequence[Any],
    owner_task_id: str,
    message: str,
    now_wall_ts: Callable[[], int],
) -> int:
    normalized_owner_task_id = str(owner_task_id or "").strip()
    normalized_message = str(message or "").strip()
    updated = 0
    for member in list(members or []):
        if str(getattr(member, "task_id", "") or "").strip() == normalized_owner_task_id:
            continue
        member.post_processed = True
        member.install_status = "bundled"
        member.install_progress = 100.0
        member.install_message = normalized_message
        member.updated_at = now_wall_ts()
        updated += 1
    return updated


def build_existing_install_snapshot(record: Any) -> ExistingInstallSnapshot:
    if record is None:
        return ExistingInstallSnapshot()

    def _safe_non_negative_int(value: Any) -> int:
        try:
            return max(0, int(value or 0))
        except Exception:
            return 0

    return ExistingInstallSnapshot(
        playtime_seconds=_safe_non_negative_int(getattr(record, "playtime_seconds", 0)),
        playtime_sessions=_safe_non_negative_int(getattr(record, "playtime_sessions", 0)),
        playtime_last_played_at=_safe_non_negative_int(getattr(record, "playtime_last_played_at", 0)),
        cloud_save_last_uploaded_at=_safe_non_negative_int(getattr(record, "cloud_save_last_uploaded_at", 0)),
        playtime_active_started_at=_safe_non_negative_int(getattr(record, "playtime_active_started_at", 0)),
        playtime_active_app_id=_safe_non_negative_int(getattr(record, "playtime_active_app_id", 0)),
        steam_app_id=_safe_non_negative_int(getattr(record, "steam_app_id", 0)),
    )


def calculate_install_source_size(
    *,
    bundle_members: Sequence[Any],
    resolve_member_path: Callable[[Any], str],
    local_path: str,
) -> int:
    try:
        if list(bundle_members or []):
            total_size = 0
            for member in list(bundle_members or []):
                member_path = str(resolve_member_path(member) or "").strip()
                if not member_path:
                    continue
                try:
                    total_size += max(0, int(os.path.getsize(member_path)))
                except Exception:
                    continue
            return max(0, int(total_size))
        return max(0, int(os.path.getsize(str(local_path or "").strip())))
    except Exception:
        return 0


def mark_task_install_failed(
    task: Any,
    *,
    message: str,
    now_wall_ts: Callable[[], int],
    status: str = "failed",
    post_processed: bool = True,
) -> None:
    task.post_processed = bool(post_processed)
    task.install_status = str(status or "failed")
    task.install_message = str(message or "").strip()
    task.updated_at = now_wall_ts()


async def wait_for_download_settle(
    *,
    marker_path: str,
    is_cancelled: Callable[[], bool],
    refresh_download_state: Callable[[], Awaitable[None]],
    cleanup_control_file: Callable[[str], None],
    publish_waiting_state: Callable[[], None],
    monotonic: Callable[[], float] = time.monotonic,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    timeout_seconds: float = 90.0,
    poll_seconds: float = 2.0,
    timeout_message: str = "下载文件仍在写入（aria2 控制文件未释放），请稍后重试",
) -> DownloadSettleResult:
    """等待 aria2 在 completed 后释放控制文件，避免立刻解压半写入文件。"""
    normalized_marker_path = str(marker_path or "").strip()
    if not normalized_marker_path or not os.path.isfile(normalized_marker_path):
        return DownloadSettleResult(ok=True, waited=False)

    cleanup_control_file("post-process-entry")
    if not os.path.isfile(normalized_marker_path):
        return DownloadSettleResult(ok=True, waited=True)

    started_at = monotonic()
    while os.path.isfile(normalized_marker_path):
        if is_cancelled():
            return DownloadSettleResult(ok=False, waited=True, cancelled=True, message="已取消安装")

        publish_waiting_state()
        try:
            await refresh_download_state()
        except Exception:
            pass

        cleanup_control_file("post-process-entry-refresh")
        if not os.path.isfile(normalized_marker_path):
            return DownloadSettleResult(ok=True, waited=True)

        if monotonic() - started_at > timeout_seconds:
            return DownloadSettleResult(
                ok=False,
                waited=True,
                timed_out=True,
                message=str(timeout_message or "").strip() or "下载文件仍在写入，请稍后重试",
            )

        await sleep(poll_seconds)

    return DownloadSettleResult(ok=True, waited=True)


def build_bundle_secondary_message(*, primary_task: Any, primary_name: str = "") -> str:
    normalized_primary_name = str(primary_name or "").strip()
    if primary_task is None:
        return f"分卷文件（缺少主卷 {normalized_primary_name}）" if normalized_primary_name else "分卷文件（缺少主卷）"

    primary_status = str(getattr(primary_task, "install_status", "") or "").strip().lower()
    if primary_status == "installed":
        return "分卷文件（已由主卷解压）"
    if primary_status == "failed":
        reason = str(getattr(primary_task, "install_message", "") or "").strip()
        suffix = f"（{reason}）" if reason else ""
        return f"分卷文件（主卷安装失败{suffix}）"
    return f"分卷文件（由主卷 {normalized_primary_name or '主卷'} 统一解压，等待主卷完成解压）"


def build_bundle_wait_state(
    *,
    total_parts: int,
    ready_parts: int,
    total_bundle_bytes: int,
    ready_bundle_bytes: int,
    missing_files: Sequence[str],
    current_progress: float,
) -> BundleWaitState:
    normalized_total_parts = max(1, int(total_parts or 0))
    normalized_ready_parts = max(0, int(ready_parts or 0))
    normalized_missing = [str(item or "").strip() for item in list(missing_files or []) if str(item or "").strip()]

    if total_bundle_bytes > 0:
        ratio = float(max(0, int(ready_bundle_bytes or 0))) / float(total_bundle_bytes)
    else:
        try:
            ratio = normalized_ready_parts / float(normalized_total_parts)
        except Exception:
            ratio = 0.0

    next_progress = round(max(0.0, min(99.0, ratio * 99.0)), 2)
    next_progress = max(float(current_progress or 0.0), next_progress)
    ready = bool(normalized_ready_parts >= normalized_total_parts and not normalized_missing)
    if ready:
        return BundleWaitState(
            ready=True,
            progress=next_progress,
            message=f"分卷就绪 {normalized_ready_parts}/{normalized_total_parts}，准备解压...",
            archive_state="archive_detecting",
        )
    if normalized_missing:
        return BundleWaitState(
            ready=False,
            progress=next_progress,
            message=f"等待分卷 {normalized_ready_parts}/{normalized_total_parts}，缺少文件: {normalized_missing[0]}",
            archive_state="archive_incomplete",
            missing_parts=normalized_missing,
        )
    return BundleWaitState(
        ready=False,
        progress=next_progress,
        message=f"等待分卷 {normalized_ready_parts}/{normalized_total_parts}...",
        archive_state="archive_detecting",
    )


def build_archive_expected_sizes(
    *,
    members: Sequence[Any],
    resolve_member_path: Callable[[Any], str],
) -> Dict[str, int]:
    expected_sizes: Dict[str, int] = {}
    for member in list(members or []):
        member_name = str(getattr(member, "file_name", "") or "").strip()
        if not member_name:
            member_path = str(resolve_member_path(member) or "").strip()
            member_name = os.path.basename(member_path) if member_path else ""
        if not member_name:
            continue
        try:
            expected_size = max(0, int(getattr(member, "file_size", 0) or 0))
        except Exception:
            expected_size = 0
        if expected_size > 0:
            expected_sizes[member_name] = expected_size
    return expected_sizes


def build_archive_validation_messages(*, validation_ok: bool, warning_reason: str = "") -> ArchiveValidationMessages:
    if validation_ok:
        message = "归档校验通过，开始解压..."
        return ArchiveValidationMessages(
            extract_transition_message=message,
            install_detail_message=message,
        )

    transition = "归档校验提示异常，继续尝试实际解压..."
    normalized_reason = str(warning_reason or "").strip()
    if normalized_reason:
        detail = f"归档校验提示异常，继续尝试实际解压（{normalized_reason}）"
    else:
        detail = transition
    return ArchiveValidationMessages(
        extract_transition_message=transition,
        install_detail_message=detail,
    )


def build_archive_validation_failure_state(
    *,
    reason: str,
    validation_set: Any = None,
    validation: Any = None,
) -> ArchiveValidationFailureState:
    normalized_reason = str(reason or "").strip() or "归档校验失败"
    error_code = str(getattr(validation, "error_code", "") or "").strip() or "archive_validation_failed"
    entry_file = str(getattr(validation_set, "entry_file", "") or "").strip()
    missing_parts = [str(item or "").strip() for item in list(getattr(validation_set, "missing_parts", []) or []) if str(item or "").strip()]
    validation_tool = str(getattr(validation, "tool", "") or "").strip()
    return ArchiveValidationFailureState(
        reason=normalized_reason,
        bundle_message=f"分卷文件，主卷校验失败（{normalized_reason}）",
        error_code=error_code,
        entry_file=entry_file,
        missing_parts=missing_parts,
        validation_tool=validation_tool,
    )


async def wait_for_bundle_files_settle(
    *,
    members: Sequence[Any],
    inspect_member: Callable[[Any], BundleMemberSettleSnapshot],
    publish_waiting_state: Callable[[str], None],
    is_cancelled: Callable[[], bool],
    monotonic: Callable[[], float] = time.monotonic,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    timeout_seconds: float = 8.0,
    poll_seconds: float = 1.0,
    required_stable_hits: int = 2,
) -> BundleSettleResult:
    normalized_required_hits = max(1, int(required_stable_hits or 1))
    stable_hits = 0
    previous_sizes: Dict[str, int] = {}
    settle_deadline = monotonic() + max(0.0, float(timeout_seconds or 0.0))
    last_issue = ""

    while stable_hits < normalized_required_hits and monotonic() < settle_deadline:
        if is_cancelled():
            return BundleSettleResult(ok=False, cancelled=True, stable_hits=stable_hits)

        current_sizes: Dict[str, int] = {}
        settle_issue = ""
        for member in list(members or []):
            snapshot = inspect_member(member)
            if str(snapshot.issue or "").strip():
                settle_issue = str(snapshot.issue or "").strip()
                break
            snapshot_key = str(snapshot.key or "").strip()
            if snapshot_key:
                current_sizes[snapshot_key] = max(0, int(snapshot.size or 0))

        if settle_issue:
            last_issue = settle_issue
            stable_hits = 0
            previous_sizes = {}
            publish_waiting_state(f"分卷收尾校验中，{settle_issue}...")
            await sleep(poll_seconds)
            continue

        if current_sizes and current_sizes == previous_sizes:
            stable_hits += 1
        else:
            stable_hits = 1 if current_sizes else 0
        previous_sizes = current_sizes

        if stable_hits < normalized_required_hits:
            publish_waiting_state(f"分卷收尾校验中 {len(current_sizes)}/{len(list(members or []))}...")
            await sleep(poll_seconds)

    if stable_hits >= normalized_required_hits:
        return BundleSettleResult(ok=True, stable_hits=stable_hits)
    return BundleSettleResult(ok=False, timed_out=True, stable_hits=stable_hits, last_issue=last_issue)


def build_post_install_cleanup_messages(*, deleted_transfer_count: int, cleanup_failures: Sequence[str]) -> list[str]:
    messages: list[str] = []
    normalized_deleted = max(0, int(deleted_transfer_count or 0))
    normalized_failures = [str(item or "").strip() for item in list(cleanup_failures or []) if str(item or "").strip()]
    if normalized_deleted > 0:
        messages.append(
            "已清理百度网盘转存文件"
            if normalized_deleted == 1
            else f"已清理百度网盘转存文件（{normalized_deleted} 个）"
        )
    if normalized_failures:
        messages.append(f"百度网盘转存清理失败: {normalized_failures[0]}")
    return messages


def collect_install_package_cleanup_targets(
    *,
    bundle_members: Sequence[Any],
    resolve_member_path: Callable[[Any], str],
    local_path: str,
) -> list[str]:
    targets: list[str] = []
    if list(bundle_members or []):
        for member in list(bundle_members or []):
            member_path = str(resolve_member_path(member) or "").strip()
            if member_path:
                targets.append(member_path)
    else:
        normalized_local_path = str(local_path or "").strip()
        if normalized_local_path:
            targets.append(normalized_local_path)
    return sorted(set(targets))


def build_package_cleanup_messages(*, deleted_count: int, failed_messages: Sequence[str], has_bundle_members: bool) -> list[str]:
    messages: list[str] = []
    normalized_deleted = max(0, int(deleted_count or 0))
    normalized_failed = [str(item or "").strip() for item in list(failed_messages or []) if str(item or "").strip()]
    if normalized_deleted > 0:
        messages.append(
            "已删除下载压缩包"
            if not has_bundle_members
            else f"已删除分卷压缩包（{normalized_deleted} 个文件）"
        )
    if normalized_failed:
        messages.append(f"删除压缩包失败: {normalized_failed[0]}")
    return messages


def resolve_install_target_resolution(
    *,
    task_platform: str,
    game_id: str,
    infer_install_target: Callable[[], Dict[str, Any]],
    is_switch_catalog_game: Callable[[str], bool],
    is_ps1_catalog_game: Callable[[str], bool],
    is_ps2_catalog_game: Callable[[str], bool],
    is_ps3_catalog_game: Callable[[str], bool],
    is_psp_catalog_game: Callable[[str], bool],
    is_3ds_catalog_game: Callable[[str], bool],
    is_gba_catalog_game: Callable[[str], bool],
    is_md_catalog_game: Callable[[str], bool],
    is_nds_catalog_game: Callable[[str], bool],
    is_fc_catalog_game: Callable[[str], bool],
) -> InstallTargetResolution:
    normalized_task_platform = str(task_platform or "").strip().lower()
    normalized_game_id = str(game_id or "").strip()
    resolution = InstallTargetResolution(
        task_platform=normalized_task_platform,
        inferred_install_target={"platform": "", "emulator_id": "", "rom_path": ""},
        is_switch_entry=normalized_task_platform == "switch" or bool(is_switch_catalog_game(normalized_game_id)),
        is_ps1_entry=normalized_task_platform == "ps1" or bool(is_ps1_catalog_game(normalized_game_id)),
        is_ps2_entry=normalized_task_platform == "ps2" or bool(is_ps2_catalog_game(normalized_game_id)),
        is_ps3_entry=normalized_task_platform == "ps3" or bool(is_ps3_catalog_game(normalized_game_id)),
        is_psp_entry=normalized_task_platform == "psp" or bool(is_psp_catalog_game(normalized_game_id)),
        is_3ds_entry=normalized_task_platform == "3ds" or bool(is_3ds_catalog_game(normalized_game_id)),
        is_gba_entry=normalized_task_platform == "gba" or bool(is_gba_catalog_game(normalized_game_id)),
        is_md_entry=normalized_task_platform == "md" or bool(is_md_catalog_game(normalized_game_id)),
        is_nds_entry=normalized_task_platform == "nds" or bool(is_nds_catalog_game(normalized_game_id)),
        is_fc_entry=normalized_task_platform == "fc" or bool(is_fc_catalog_game(normalized_game_id)),
    )

    if normalized_task_platform or any(
        (
            resolution.is_switch_entry,
            resolution.is_ps1_entry,
            resolution.is_ps2_entry,
            resolution.is_ps3_entry,
            resolution.is_psp_entry,
            resolution.is_3ds_entry,
            resolution.is_gba_entry,
            resolution.is_md_entry,
            resolution.is_nds_entry,
            resolution.is_fc_entry,
        )
    ):
        return resolution

    inferred = dict(infer_install_target() or {})
    inferred_platform = str(inferred.get("platform", "") or "").strip().lower()
    resolution.inferred_install_target = {
        "platform": inferred_platform,
        "emulator_id": str(inferred.get("emulator_id", "") or "").strip(),
        "rom_path": str(inferred.get("rom_path", "") or "").strip(),
    }
    resolution.is_switch_entry = inferred_platform == "switch"
    resolution.is_ps1_entry = inferred_platform == "ps1"
    resolution.is_ps2_entry = inferred_platform == "ps2"
    resolution.is_ps3_entry = inferred_platform == "ps3"
    resolution.is_psp_entry = inferred_platform == "psp"
    resolution.is_3ds_entry = inferred_platform == "3ds"
    resolution.is_gba_entry = inferred_platform == "gba"
    resolution.is_md_entry = inferred_platform == "md"
    resolution.is_nds_entry = inferred_platform == "nds"
    resolution.is_fc_entry = inferred_platform == "fc"
    return resolution


def normalize_extract_progress(value: float, *, output_ceiling: float = 88.0) -> float:
    try:
        normalized = max(0.0, min(100.0, float(value)))
    except Exception:
        normalized = 0.0
    return round(max(0.0, min(output_ceiling, normalized * (output_ceiling / 100.0))), 2)


def build_extract_progress_callback(
    *,
    task: Any,
    loop: Any,
    is_cancelled: Callable[[], bool],
    now_wall_ts: Callable[[], int],
    monotonic: Callable[[], float] = time.monotonic,
    min_emit_delta: float = 1.0,
    min_emit_interval: float = 0.8,
    output_ceiling: float = 88.0,
) -> Callable[[float], None]:
    """构建解压进度回调，统一节流和 UI 进度映射。"""
    last_sent = -1.0
    last_sent_at = 0.0

    def apply_progress(value: float) -> None:
        if is_cancelled():
            return
        normalized = normalize_extract_progress(value, output_ceiling=output_ceiling)
        current_value = float(getattr(task, "install_progress", 0.0) or 0.0)
        task.install_progress = round(max(current_value, normalized), 2)
        task.updated_at = now_wall_ts()

    def progress_cb(value: float) -> None:
        nonlocal last_sent, last_sent_at
        try:
            normalized = max(0.0, min(100.0, float(value)))
        except Exception:
            normalized = 0.0
        now = monotonic()
        if normalized < last_sent and normalized < 99.0:
            return
        if last_sent >= 0.0 and abs(normalized - last_sent) < min_emit_delta and (now - last_sent_at) < min_emit_interval:
            return
        last_sent = normalized
        last_sent_at = now
        loop.call_soon_threadsafe(apply_progress, normalized)

    return progress_cb
