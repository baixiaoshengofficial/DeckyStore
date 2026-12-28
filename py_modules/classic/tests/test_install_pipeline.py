from __future__ import annotations

import asyncio
from pathlib import Path

from classic.install_pipeline import (
    ArchiveValidationFailureState,
    ArchiveValidationMessages,
    ExistingInstallSnapshot,
    InstallTargetResolution,
    BundleMemberSettleSnapshot,
    build_existing_install_snapshot,
    build_package_cleanup_messages,
    build_post_install_cleanup_messages,
    calculate_install_source_size,
    collect_install_package_cleanup_targets,
    build_archive_expected_sizes,
    build_archive_validation_failure_state,
    build_archive_validation_messages,
    build_bundle_secondary_message,
    build_bundle_wait_state,
    build_extract_progress_callback,
    mark_bundle_members_bundled,
    mark_task_install_failed,
    normalize_extract_progress,
    resolve_install_target_resolution,
    wait_for_bundle_files_settle,
    wait_for_download_settle,
)
from classic.tianyi_store import TianyiTaskRecord


def _make_task() -> TianyiTaskRecord:
    return TianyiTaskRecord(
        task_id="task-1",
        gid="gid-1",
        game_id="GAME001",
        game_title="Test Game",
        share_code="",
        share_id="share-1",
        file_id="file-1",
        file_name="game.7z",
        file_size=1024,
        download_dir="/tmp/freedeck-downloads",
        local_path="/tmp/freedeck-downloads/game.7z",
        status="complete",
        progress=100.0,
        speed=0,
        install_progress=0.0,
    )


def test_wait_for_download_settle_returns_immediately_when_marker_missing(tmp_path: Path) -> None:
    marker_path = tmp_path / "game.7z.aria2"
    events = []

    result = asyncio.run(
        wait_for_download_settle(
            marker_path=str(marker_path),
            is_cancelled=lambda: False,
            refresh_download_state=_async_noop,
            cleanup_control_file=lambda reason: events.append(reason),
            publish_waiting_state=lambda: events.append("publish"),
        )
    )

    assert result.ok is True
    assert result.waited is False
    assert events == []


def test_wait_for_download_settle_refreshes_until_marker_removed(tmp_path: Path) -> None:
    marker_path = tmp_path / "game.7z.aria2"
    marker_path.write_text("pending", encoding="utf-8")
    events = []

    async def _refresh() -> None:
        events.append("refresh")

    def _cleanup(reason: str) -> None:
        events.append(reason)
        if reason == "post-process-entry-refresh" and marker_path.exists():
            marker_path.unlink()

    result = asyncio.run(
        wait_for_download_settle(
            marker_path=str(marker_path),
            is_cancelled=lambda: False,
            refresh_download_state=_refresh,
            cleanup_control_file=_cleanup,
            publish_waiting_state=lambda: events.append("publish"),
            sleep=_async_noop_sleep,
        )
    )

    assert result.ok is True
    assert result.waited is True
    assert marker_path.exists() is False
    assert events == [
        "post-process-entry",
        "publish",
        "refresh",
        "post-process-entry-refresh",
    ]


def test_wait_for_download_settle_times_out_when_marker_persists(tmp_path: Path) -> None:
    marker_path = tmp_path / "game.7z.aria2"
    marker_path.write_text("pending", encoding="utf-8")
    ticks = iter([0.0, 91.0])

    result = asyncio.run(
        wait_for_download_settle(
            marker_path=str(marker_path),
            is_cancelled=lambda: False,
            refresh_download_state=_async_noop,
            cleanup_control_file=lambda _reason: None,
            publish_waiting_state=lambda: None,
            monotonic=lambda: next(ticks),
            sleep=_async_noop_sleep,
        )
    )

    assert result.ok is False
    assert result.waited is True
    assert result.timed_out is True
    assert "aria2 控制文件未释放" in result.message


def test_normalize_extract_progress_scales_into_install_range() -> None:
    assert normalize_extract_progress(0) == 0.0
    assert normalize_extract_progress(50) == 44.0
    assert normalize_extract_progress(100) == 88.0
    assert normalize_extract_progress(150) == 88.0


def test_build_bundle_secondary_message_covers_primary_states() -> None:
    missing = build_bundle_secondary_message(primary_task=None, primary_name="game.7z.001")
    installed = build_bundle_secondary_message(
        primary_task=_make_bundle_task("primary", install_status="installed"),
        primary_name="game.7z.001",
    )
    failed = build_bundle_secondary_message(
        primary_task=_make_bundle_task("primary", install_status="failed", install_message="校验失败"),
        primary_name="game.7z.001",
    )
    waiting = build_bundle_secondary_message(
        primary_task=_make_bundle_task("primary", install_status="installing"),
        primary_name="game.7z.001",
    )

    assert missing == "分卷文件（缺少主卷 game.7z.001）"
    assert installed == "分卷文件（已由主卷解压）"
    assert failed == "分卷文件（主卷安装失败（校验失败））"
    assert waiting == "分卷文件（由主卷 game.7z.001 统一解压，等待主卷完成解压）"


def test_build_bundle_wait_state_handles_ready_and_missing_files() -> None:
    ready_state = build_bundle_wait_state(
        total_parts=2,
        ready_parts=2,
        total_bundle_bytes=200,
        ready_bundle_bytes=200,
        missing_files=[],
        current_progress=10.0,
    )
    missing_state = build_bundle_wait_state(
        total_parts=2,
        ready_parts=1,
        total_bundle_bytes=200,
        ready_bundle_bytes=100,
        missing_files=["game.7z.002（仍在写入）"],
        current_progress=60.0,
    )

    assert ready_state.ready is True
    assert ready_state.progress == 99.0
    assert ready_state.archive_state == "archive_detecting"
    assert ready_state.message == "分卷就绪 2/2，准备解压..."

    assert missing_state.ready is False
    assert missing_state.progress == 60.0
    assert missing_state.archive_state == "archive_incomplete"
    assert missing_state.missing_parts == ["game.7z.002（仍在写入）"]
    assert missing_state.message == "等待分卷 1/2，缺少文件: game.7z.002（仍在写入）"


def test_mark_bundle_members_bundled_skips_owner_task() -> None:
    owner = _make_bundle_task("owner", install_status="installing")
    secondary = _make_bundle_task("secondary", install_status="")

    updated = mark_bundle_members_bundled(
        members=[owner, secondary],
        owner_task_id="owner",
        message="分卷文件（已由主卷解压）",
        now_wall_ts=lambda: 999,
    )

    assert updated == 1
    assert owner.install_status == "installing"
    assert secondary.post_processed is True
    assert secondary.install_status == "bundled"
    assert secondary.install_progress == 100.0
    assert secondary.install_message == "分卷文件（已由主卷解压）"
    assert secondary.updated_at == 999


def test_build_archive_expected_sizes_uses_file_name_or_resolved_path() -> None:
    named = _make_bundle_task("named", install_status="installing")
    named.file_name = "game.7z.001"
    named.file_size = 123

    unnamed = _make_bundle_task("unnamed", install_status="installing")
    unnamed.file_name = ""
    unnamed.file_size = 456

    result = build_archive_expected_sizes(
        members=[named, unnamed],
        resolve_member_path=lambda member: f"/tmp/{member.task_id}.bin",
    )

    assert result == {
        "game.7z.001": 123,
        "unnamed.bin": 456,
    }


def test_build_archive_validation_messages_handles_success_and_soft_failure() -> None:
    success = build_archive_validation_messages(validation_ok=True)
    soft_failure = build_archive_validation_messages(validation_ok=False, warning_reason="RAR header warning")

    assert isinstance(success, ArchiveValidationMessages)
    assert success.extract_transition_message == "归档校验通过，开始解压..."
    assert success.install_detail_message == "归档校验通过，开始解压..."

    assert soft_failure.extract_transition_message == "归档校验提示异常，继续尝试实际解压..."
    assert soft_failure.install_detail_message == "归档校验提示异常，继续尝试实际解压（RAR header warning）"


def test_build_archive_validation_failure_state_collects_metadata() -> None:
    validation_set = type(
        "ValidationSet",
        (),
        {
            "entry_file": "/tmp/game.7z.001",
            "missing_parts": ["game.7z.002", "game.7z.003"],
        },
    )()
    validation = type(
        "Validation",
        (),
        {
            "error_code": "archive_missing_part",
            "tool": "7z",
        },
    )()

    failure = build_archive_validation_failure_state(
        reason="缺少分卷文件",
        validation_set=validation_set,
        validation=validation,
    )

    assert isinstance(failure, ArchiveValidationFailureState)
    assert failure.reason == "缺少分卷文件"
    assert failure.bundle_message == "分卷文件，主卷校验失败（缺少分卷文件）"
    assert failure.error_code == "archive_missing_part"
    assert failure.entry_file == "/tmp/game.7z.001"
    assert failure.missing_parts == ["game.7z.002", "game.7z.003"]
    assert failure.validation_tool == "7z"


def test_calculate_install_source_size_supports_single_and_bundle_inputs(tmp_path: Path) -> None:
    local_path = tmp_path / "game.7z"
    local_path.write_bytes(b"x" * 12)

    bundle_a = tmp_path / "game.7z.001"
    bundle_b = tmp_path / "game.7z.002"
    bundle_a.write_bytes(b"a" * 5)
    bundle_b.write_bytes(b"b" * 7)

    single_size = calculate_install_source_size(
        bundle_members=[],
        resolve_member_path=lambda _member: "",
        local_path=str(local_path),
    )
    bundle_size = calculate_install_source_size(
        bundle_members=["a", "b"],
        resolve_member_path=lambda member: str(bundle_a if member == "a" else bundle_b),
        local_path=str(local_path),
    )

    assert single_size == 12
    assert bundle_size == 12


def test_build_existing_install_snapshot_normalizes_missing_and_invalid_values() -> None:
    empty = build_existing_install_snapshot(None)
    record = type(
        "InstalledRecord",
        (),
        {
            "playtime_seconds": "12",
            "playtime_sessions": -5,
            "playtime_last_played_at": "9",
            "cloud_save_last_uploaded_at": None,
            "playtime_active_started_at": "bad",
            "playtime_active_app_id": 42,
            "steam_app_id": "77",
        },
    )()
    snapshot = build_existing_install_snapshot(record)

    assert isinstance(empty, ExistingInstallSnapshot)
    assert empty.steam_app_id == 0

    assert snapshot.playtime_seconds == 12
    assert snapshot.playtime_sessions == 0
    assert snapshot.playtime_last_played_at == 9
    assert snapshot.cloud_save_last_uploaded_at == 0
    assert snapshot.playtime_active_started_at == 0
    assert snapshot.playtime_active_app_id == 42
    assert snapshot.steam_app_id == 77


def test_resolve_install_target_resolution_prefers_existing_platform_flags() -> None:
    infer_calls = []

    resolution = resolve_install_target_resolution(
        task_platform="ps2",
        game_id="GAME001",
        infer_install_target=lambda: infer_calls.append("called") or {"platform": "switch", "emulator_id": "eden", "rom_path": "/tmp/game.nsp"},
        is_switch_catalog_game=lambda _game_id: False,
        is_ps1_catalog_game=lambda _game_id: False,
        is_ps2_catalog_game=lambda _game_id: False,
        is_ps3_catalog_game=lambda _game_id: False,
        is_psp_catalog_game=lambda _game_id: False,
        is_3ds_catalog_game=lambda _game_id: False,
        is_gba_catalog_game=lambda _game_id: False,
        is_md_catalog_game=lambda _game_id: False,
        is_nds_catalog_game=lambda _game_id: False,
        is_fc_catalog_game=lambda _game_id: False,
    )

    assert isinstance(resolution, InstallTargetResolution)
    assert resolution.task_platform == "ps2"
    assert resolution.is_ps2_entry is True
    assert resolution.inferred_install_target == {"platform": "", "emulator_id": "", "rom_path": ""}
    assert infer_calls == []


def test_resolve_install_target_resolution_falls_back_to_inference() -> None:
    resolution = resolve_install_target_resolution(
        task_platform="",
        game_id="GAME002",
        infer_install_target=lambda: {"platform": "ps3", "emulator_id": "rpcs3", "rom_path": "/tmp/game.iso"},
        is_switch_catalog_game=lambda _game_id: False,
        is_ps1_catalog_game=lambda _game_id: False,
        is_ps2_catalog_game=lambda _game_id: False,
        is_ps3_catalog_game=lambda _game_id: False,
        is_psp_catalog_game=lambda _game_id: False,
        is_3ds_catalog_game=lambda _game_id: False,
        is_gba_catalog_game=lambda _game_id: False,
        is_md_catalog_game=lambda _game_id: False,
        is_nds_catalog_game=lambda _game_id: False,
        is_fc_catalog_game=lambda _game_id: False,
    )

    assert resolution.task_platform == ""
    assert resolution.inferred_install_target == {
        "platform": "ps3",
        "emulator_id": "rpcs3",
        "rom_path": "/tmp/game.iso",
    }
    assert resolution.is_ps3_entry is True


def test_build_post_install_cleanup_messages_formats_deleted_and_failed_items() -> None:
    messages = build_post_install_cleanup_messages(
        deleted_transfer_count=2,
        cleanup_failures=["foo.bin: denied", ""],
    )
    assert messages == [
        "已清理百度网盘转存文件（2 个）",
        "百度网盘转存清理失败: foo.bin: denied",
    ]


def test_collect_install_package_cleanup_targets_deduplicates_bundle_paths(tmp_path: Path) -> None:
    path_a = tmp_path / "a.7z.001"
    path_b = tmp_path / "a.7z.002"
    targets = collect_install_package_cleanup_targets(
        bundle_members=["a", "b", "a"],
        resolve_member_path=lambda member: str(path_a if member == "a" else path_b),
        local_path=str(tmp_path / "single.7z"),
    )
    assert targets == sorted([str(path_a), str(path_b)])


def test_build_package_cleanup_messages_formats_bundle_and_single_results() -> None:
    single_messages = build_package_cleanup_messages(
        deleted_count=1,
        failed_messages=[],
        has_bundle_members=False,
    )
    bundle_messages = build_package_cleanup_messages(
        deleted_count=2,
        failed_messages=["a.7z.002: denied"],
        has_bundle_members=True,
    )

    assert single_messages == ["已删除下载压缩包"]
    assert bundle_messages == [
        "已删除分卷压缩包（2 个文件）",
        "删除压缩包失败: a.7z.002: denied",
    ]


def test_mark_task_install_failed_sets_status_message_and_timestamp() -> None:
    task = _make_task()
    task.post_processed = False
    task.install_status = "installing"
    task.install_message = ""

    mark_task_install_failed(
        task,
        message="归档校验失败",
        now_wall_ts=lambda: 321,
    )

    assert task.post_processed is True
    assert task.install_status == "failed"
    assert task.install_message == "归档校验失败"
    assert task.updated_at == 321


def test_wait_for_bundle_files_settle_reaches_stable_state() -> None:
    events = []
    snapshots = {
        "p1": iter([
            BundleMemberSettleSnapshot(key="/tmp/p1", size=100),
            BundleMemberSettleSnapshot(key="/tmp/p1", size=100),
        ]),
        "p2": iter([
            BundleMemberSettleSnapshot(key="/tmp/p2", size=200),
            BundleMemberSettleSnapshot(key="/tmp/p2", size=200),
        ]),
    }

    def _inspect(member: str) -> BundleMemberSettleSnapshot:
        return next(snapshots[member])

    result = asyncio.run(
        wait_for_bundle_files_settle(
            members=["p1", "p2"],
            inspect_member=_inspect,
            publish_waiting_state=lambda message: events.append(message),
            is_cancelled=lambda: False,
            sleep=_async_noop_sleep,
        )
    )

    assert result.ok is True
    assert result.stable_hits == 2
    assert events == ["分卷收尾校验中 2/2..."]


def test_wait_for_bundle_files_settle_times_out_with_last_issue() -> None:
    events = []
    ticks = iter([0.0, 0.0, 9.0])

    def _inspect(_member: str) -> BundleMemberSettleSnapshot:
        return BundleMemberSettleSnapshot(key="/tmp/p1", issue="game.7z.002 仍在写入")

    result = asyncio.run(
        wait_for_bundle_files_settle(
            members=["p1"],
            inspect_member=_inspect,
            publish_waiting_state=lambda message: events.append(message),
            is_cancelled=lambda: False,
            monotonic=lambda: next(ticks),
            sleep=_async_noop_sleep,
        )
    )

    assert result.ok is False
    assert result.timed_out is True
    assert result.last_issue == "game.7z.002 仍在写入"
    assert events == ["分卷收尾校验中，game.7z.002 仍在写入..."]


def test_build_extract_progress_callback_throttles_and_prevents_regression() -> None:
    task = _make_task()
    loop = _ImmediateLoop()
    ticks = iter([0.0, 0.1, 1.5, 2.0])
    update_ticks = iter([101, 202])

    progress_cb = build_extract_progress_callback(
        task=task,
        loop=loop,
        is_cancelled=lambda: False,
        now_wall_ts=lambda: next(update_ticks),
        monotonic=lambda: next(ticks),
    )

    progress_cb(10.0)
    progress_cb(10.4)
    progress_cb(5.0)
    progress_cb(100.0)

    assert task.install_progress == 88.0
    assert task.updated_at == 202
    assert loop.calls == [10.0, 100.0]


async def _async_noop() -> None:
    return None


async def _async_noop_sleep(_seconds: float) -> None:
    return None


def _make_bundle_task(task_id: str, *, install_status: str, install_message: str = "") -> TianyiTaskRecord:
    task = _make_task()
    task.task_id = task_id
    task.install_status = install_status
    task.install_message = install_message
    return task


class _ImmediateLoop:
    def __init__(self) -> None:
        self.calls = []

    def call_soon_threadsafe(self, func, value) -> None:
        self.calls.append(value)
        func(value)
