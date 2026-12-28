# tianyi_store.py - 天翼下载状态存储
#
# 该模块只负责本地状态读写，不处理网络请求。

from __future__ import annotations

import json
import os
import hashlib
import glob
import shutil
import threading
import time
from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Optional


def _now_ts() -> int:
    """返回当前秒级时间戳。"""
    return int(time.time())


def _to_int(value: Any, default: int) -> int:
    """安全转换整数，失败时回退默认值。"""
    try:
        return int(value)
    except Exception:
        return default


def _to_bool(value: Any, default: bool = False) -> bool:
    """安全转换布尔值。"""
    if isinstance(value, bool):
        return value
    if value is None:
        return default
    text = str(value).strip().lower()
    if text in {"1", "true", "yes", "on"}:
        return True
    if text in {"0", "false", "no", "off"}:
        return False
    return default


def _sanitize_json_text(value: Any) -> str:
    """移除/替换无法以 UTF-8 落盘的代理项字符。"""
    text = str(value or "")
    if not text:
        return ""
    if not any(0xD800 <= ord(ch) <= 0xDFFF for ch in text):
        return text
    return "".join("\ufffd" if 0xD800 <= ord(ch) <= 0xDFFF else ch for ch in text)


def _sanitize_json_value(value: Any) -> Any:
    """递归清洗 JSON 载荷中的非法字符串，避免 state.json 写盘失败。"""
    if isinstance(value, str):
        return _sanitize_json_text(value)
    if isinstance(value, list):
        return [_sanitize_json_value(item) for item in value]
    if isinstance(value, tuple):
        return [_sanitize_json_value(item) for item in value]
    if isinstance(value, dict):
        sanitized: Dict[Any, Any] = {}
        for raw_key, raw_value in value.items():
            key = _sanitize_json_text(raw_key) if isinstance(raw_key, str) else raw_key
            sanitized[key] = _sanitize_json_value(raw_value)
        return sanitized
    return value


def _normalize_task_local_path(download_dir: str, local_path: str, file_name: str) -> str:
    """规范化任务本地目标路径。"""
    candidate = str(local_path or "").strip()
    if not candidate:
        base_dir = str(download_dir or "").strip()
        base_name = str(file_name or "").strip()
        if base_dir and base_name:
            candidate = os.path.join(base_dir, base_name)
    if not candidate:
        return ""
    try:
        return os.path.realpath(os.path.expanduser(candidate))
    except Exception:
        return candidate


def _task_identity(record: "TianyiTaskRecord") -> str:
    """生成任务资源身份，用于去重同一下载目标。"""
    if record is None:
        return ""
    resume_key = str(getattr(record, "resume_key", "") or "").strip().lower()
    if resume_key:
        return resume_key
    provider = str(getattr(record, "provider", "tianyi") or "tianyi").strip().lower()
    share_id = str(getattr(record, "share_id", "") or "").strip().lower()
    file_id = str(getattr(record, "file_id", "") or "").strip().lower()
    file_name = str(getattr(record, "file_name", "") or "").strip().lower()
    local_path = _normalize_task_local_path(
        str(getattr(record, "download_dir", "") or "").strip(),
        str(getattr(record, "local_path", "") or "").strip(),
        str(getattr(record, "file_name", "") or "").strip(),
    ).lower()
    raw = "||".join([provider, share_id, file_id, local_path, file_name])
    return raw.strip("|")


def _build_resume_key(
    provider: str,
    share_id: str,
    file_id: str,
    download_dir: str,
    local_path: str,
    file_name: str,
) -> str:
    """为下载任务生成稳定的续传身份。"""
    normalized_provider = str(provider or "tianyi").strip().lower() or "tianyi"
    normalized_share_id = str(share_id or "").strip().lower()
    normalized_file_id = str(file_id or "").strip().lower()
    normalized_name = str(file_name or "").strip().lower()
    normalized_path = _normalize_task_local_path(download_dir, local_path, file_name).lower()
    raw = "||".join(
        [
            normalized_provider,
            normalized_share_id,
            normalized_file_id,
            normalized_path,
            normalized_name,
        ]
    )
    if not raw.strip("|"):
        return ""
    return hashlib.sha1(raw.encode("utf-8", errors="ignore")).hexdigest()


def _normalize_play_later_payload(payload: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """规范化“稍后再玩”条目快照。"""
    raw = dict(payload or {}) if isinstance(payload, dict) else {}
    normalized: Dict[str, Any] = {}

    string_fields = (
        "game_id",
        "title",
        "title_zh",
        "title_en",
        "version",
        "file_name",
        "platform",
        "category_parent",
        "categories",
        "down_url",
        "pwd",
        "archive_password",
        "openpath",
        "open_path",
        "size_text",
        "install_size_text",
        "cover_url",
        "square_cover_url",
        "cover",
        "image_url",
        "image",
        "pic_url",
        "pic",
        "thumbnail",
        "poster",
        "proxy_cover_url",
        "proxy_square_cover_url",
        "remote_cover_url",
        "remote_square_cover_url",
        "display_cover_url",
        "preview_cover_url",
        "play_later_id",
    )
    for key in string_fields:
        normalized[key] = str(raw.get(key, "") or "").strip()

    normalized["size_bytes"] = max(0, _to_int(raw.get("size_bytes", 0), 0))
    normalized["install_size_bytes"] = max(0, _to_int(raw.get("install_size_bytes", 0), 0))
    normalized["app_id"] = max(0, _to_int(raw.get("app_id", 0), 0))

    cover_candidates_raw = raw.get("cover_candidates")
    cover_candidates: List[str] = []
    if isinstance(cover_candidates_raw, list):
        for item in cover_candidates_raw:
            text = str(item or "").strip()
            if text:
                cover_candidates.append(text)
    normalized["cover_candidates"] = cover_candidates

    return normalized


def _build_play_later_item_id(payload: Optional[Dict[str, Any]]) -> str:
    """生成稳定的“稍后再玩”条目 ID。"""
    normalized = _normalize_play_later_payload(payload)
    platform = str(normalized.get("platform", "") or "").strip().lower()
    game_id = str(normalized.get("game_id", "") or "").strip().lower()
    version = str(normalized.get("version", "") or "").strip().lower()
    down_url = str(normalized.get("down_url", "") or "").strip().lower()
    open_path = str(normalized.get("open_path", "") or normalized.get("openpath", "") or "").strip().lower()
    file_name = str(normalized.get("file_name", "") or "").strip().lower()
    title = str(normalized.get("title", "") or "").strip().lower()
    raw = "||".join([platform, game_id, version, down_url, open_path, file_name, title])
    if not raw.strip("|"):
        raw = json.dumps(_sanitize_json_value(normalized), ensure_ascii=False, sort_keys=True)
    return hashlib.sha1(raw.encode("utf-8", errors="ignore")).hexdigest()[:24]


@dataclass
class TianyiLoginState:
    """天翼登录态。"""

    cookie: str = ""
    user_account: str = ""
    updated_at: int = 0


@dataclass
class BaiduLoginState:
    """百度网盘登录态。"""

    cookie: str = ""
    user_account: str = ""
    updated_at: int = 0


@dataclass
class BaiduOpenApiState:
    """百度网盘官方 OpenAPI 授权态。"""

    app_key: str = ""
    secret_key: str = ""
    access_token: str = ""
    refresh_token: str = ""
    expires_at: int = 0
    user_account: str = ""
    uid: str = ""
    updated_at: int = 0


@dataclass
class BaiduAlistAuthState:
    """百度网盘 AList 专用授权态。"""

    client_id: str = ""
    client_secret: str = ""
    access_token: str = ""
    refresh_token: str = ""
    expires_at: int = 0
    user_account: str = ""
    uid: str = ""
    updated_at: int = 0


@dataclass
class CtfileLoginState:
    """城通网盘（CTFile）登录态（session_id token）。"""

    token: str = ""
    updated_at: int = 0


@dataclass
class QuarkLoginState:
    """夸克网盘网页登录态。"""

    cookie: str = ""
    user_account: str = ""
    updated_at: int = 0


@dataclass
class TianyiSettings:
    """下载相关设置。"""

    download_dir: str = ""
    install_dir: str = ""
    emulator_dir: str = ""
    alist_base_url: str = ""
    alist_token: str = ""
    alist_remote_path: str = ""
    split_count: int = 16
    aria2_fast_mode: bool = False
    force_ipv4: bool = True
    auto_switch_line: bool = True
    page_size: int = 50
    auto_delete_package: bool = False
    auto_install: bool = True
    lsfg_enabled: bool = False
    emulator_crt_enabled: bool = True
    show_playtime_widget: bool = True
    show_freedeck_library_entry: bool = True
    cloud_save_auto_upload: bool = False
    cloud_save_prefer_baidu_openapi: bool = False
    screen_off_download_auto_suspend: bool = False
    steamgriddb_enabled: bool = False
    steamgriddb_api_key: str = ""


@dataclass
class TianyiTaskRecord:
    """下载任务记录。"""

    task_id: str
    gid: str
    game_id: str
    game_title: str
    share_code: str
    share_id: str
    file_id: str
    file_name: str
    file_size: int
    download_dir: str
    local_path: str
    status: str
    progress: float
    speed: int
    platform: str = ""
    provider: str = "tianyi"
    share_url: str = ""
    share_ctx: Dict[str, Any] = field(default_factory=dict)
    notice: str = ""
    openpath: str = ""
    install_status: str = "pending"
    install_progress: float = 0.0
    install_message: str = ""
    archive_state: str = ""
    archive_error_code: str = ""
    archive_entry_file: str = ""
    archive_missing_parts: List[str] = field(default_factory=list)
    archive_stage_timestamps: Dict[str, int] = field(default_factory=dict)
    archive_last_failure_code: str = ""
    archive_last_failure_message: str = ""
    archive_last_failure_at: int = 0
    installed_path: str = ""
    steam_import_status: str = "pending"
    steam_exe_candidates: List[str] = field(default_factory=list)
    steam_exe_selected: str = ""
    steam_needs_restart: bool = False
    post_processed: bool = False
    error_reason: str = ""
    resume_key: str = ""
    expected_size: int = 0
    resume_attempts: int = 0
    last_resume_reason: str = ""
    last_resume_at: int = 0
    resume_from_bytes: int = 0
    resume_capable: bool = True
    resume_state: str = ""
    resume_message: str = ""
    created_at: int = field(default_factory=_now_ts)
    updated_at: int = field(default_factory=_now_ts)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "TianyiTaskRecord":
        """从字典恢复任务对象。"""
        install_progress = float(data.get("install_progress", 0.0) or 0.0)
        if not (install_progress >= 0.0):
            install_progress = 0.0
        if install_progress > 100.0:
            install_progress = 100.0
        candidates_raw = data.get("steam_exe_candidates", [])
        candidates: List[str] = []
        if isinstance(candidates_raw, list):
            for item in candidates_raw:
                text = str(item or "").strip()
                if not text:
                    continue
                candidates.append(text)
        archive_missing_parts_raw = data.get("archive_missing_parts", [])
        archive_missing_parts: List[str] = []
        if isinstance(archive_missing_parts_raw, list):
            for item in archive_missing_parts_raw:
                text = str(item or "").strip()
                if not text:
                    continue
                archive_missing_parts.append(text)
        archive_stage_timestamps_raw = data.get("archive_stage_timestamps", {})
        archive_stage_timestamps: Dict[str, int] = {}
        if isinstance(archive_stage_timestamps_raw, dict):
            for raw_key, raw_value in archive_stage_timestamps_raw.items():
                key = str(raw_key or "").strip()
                if not key:
                    continue
                value = max(0, _to_int(raw_value, 0))
                if value <= 0:
                    continue
                archive_stage_timestamps[key] = value
        share_ctx_raw = data.get("share_ctx")
        share_ctx: Dict[str, Any] = {}
        if isinstance(share_ctx_raw, dict):
            try:
                share_ctx = dict(share_ctx_raw)
            except Exception:
                share_ctx = {}
        provider = str(data.get("provider", "tianyi") or "tianyi")
        share_id = str(data.get("share_id", ""))
        file_id = str(data.get("file_id", ""))
        file_name = str(data.get("file_name", ""))
        download_dir = str(data.get("download_dir", ""))
        local_path = _normalize_task_local_path(download_dir, str(data.get("local_path", "")), file_name)
        expected_size = max(0, _to_int(data.get("expected_size", data.get("file_size", 0)), 0))
        resume_key = str(data.get("resume_key", "") or "").strip()
        if not resume_key:
            resume_key = _build_resume_key(
                provider=provider,
                share_id=share_id,
                file_id=file_id,
                download_dir=download_dir,
                local_path=local_path,
                file_name=file_name,
            )
        return cls(
            task_id=str(data.get("task_id", "")),
            gid=str(data.get("gid", "")),
            game_id=str(data.get("game_id", "")),
            game_title=str(data.get("game_title", "")),
            platform=str(data.get("platform", "") or "").strip(),
            provider=provider,
            share_url=str(data.get("share_url", "") or "").strip(),
            share_ctx=share_ctx,
            notice=str(data.get("notice", "") or "").strip(),
            share_code=str(data.get("share_code", "")),
            share_id=share_id,
            file_id=file_id,
            file_name=file_name,
            file_size=_to_int(data.get("file_size", 0), 0),
            download_dir=download_dir,
            local_path=local_path,
            status=str(data.get("status", "waiting")),
            progress=float(data.get("progress", 0.0) or 0.0),
            speed=_to_int(data.get("speed", 0), 0),
            openpath=str(data.get("openpath", "") or ""),
            install_status=str(data.get("install_status", "pending") or "pending"),
            install_progress=install_progress,
            install_message=str(data.get("install_message", "") or ""),
            archive_state=str(data.get("archive_state", "") or "").strip(),
            archive_error_code=str(data.get("archive_error_code", "") or "").strip(),
            archive_entry_file=str(data.get("archive_entry_file", "") or "").strip(),
            archive_missing_parts=archive_missing_parts,
            archive_stage_timestamps=archive_stage_timestamps,
            archive_last_failure_code=str(data.get("archive_last_failure_code", "") or "").strip(),
            archive_last_failure_message=str(data.get("archive_last_failure_message", "") or "").strip(),
            archive_last_failure_at=max(0, _to_int(data.get("archive_last_failure_at", 0), 0)),
            installed_path=str(data.get("installed_path", "") or ""),
            steam_import_status=str(data.get("steam_import_status", "pending") or "pending"),
            steam_exe_candidates=candidates,
            steam_exe_selected=str(data.get("steam_exe_selected", "") or ""),
            steam_needs_restart=_to_bool(data.get("steam_needs_restart", False), False),
            post_processed=_to_bool(data.get("post_processed", False), False),
            error_reason=str(data.get("error_reason", "") or ""),
            resume_key=resume_key,
            expected_size=expected_size,
            resume_attempts=max(0, _to_int(data.get("resume_attempts", 0), 0)),
            last_resume_reason=str(data.get("last_resume_reason", "") or "").strip(),
            last_resume_at=max(0, _to_int(data.get("last_resume_at", 0), 0)),
            resume_from_bytes=max(0, _to_int(data.get("resume_from_bytes", 0), 0)),
            resume_capable=_to_bool(data.get("resume_capable", True), True),
            resume_state=str(data.get("resume_state", "") or "").strip(),
            resume_message=str(data.get("resume_message", "") or "").strip(),
            created_at=_to_int(data.get("created_at", _now_ts()), _now_ts()),
            updated_at=_to_int(data.get("updated_at", _now_ts()), _now_ts()),
        )


@dataclass
class TianyiInstalledGame:
    """已安装游戏记录。"""

    game_id: str
    game_title: str
    install_path: str
    source_path: str
    platform: str = ""
    emulator_id: str = ""
    switch_title_id: str = ""
    rom_path: str = ""
    emulator_path: str = ""
    eden_data_root_hint: str = ""
    version: str = ""
    cloud_save_game_key: str = ""
    status: str = "installed"
    size_bytes: int = 0
    steam_app_id: int = 0
    playtime_seconds: int = 0
    playtime_sessions: int = 0
    playtime_last_played_at: int = 0
    cloud_save_last_uploaded_at: int = 0
    playtime_active_started_at: int = 0
    playtime_active_app_id: int = 0
    created_at: int = field(default_factory=_now_ts)
    updated_at: int = field(default_factory=_now_ts)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "TianyiInstalledGame":
        """从字典恢复已安装游戏对象。"""
        return cls(
            game_id=str(data.get("game_id", "")),
            game_title=str(data.get("game_title", "")),
            install_path=str(data.get("install_path", "")),
            source_path=str(data.get("source_path", "")),
            platform=str(data.get("platform", "") or "").strip(),
            emulator_id=str(data.get("emulator_id", "") or "").strip(),
            switch_title_id=str(data.get("switch_title_id", "") or "").strip(),
            rom_path=str(data.get("rom_path", "") or "").strip(),
            emulator_path=str(data.get("emulator_path", "") or "").strip(),
            eden_data_root_hint=str(data.get("eden_data_root_hint", "") or "").strip(),
            version=str(data.get("version", "") or "").strip(),
            cloud_save_game_key=str(data.get("cloud_save_game_key", "") or "").strip(),
            status=str(data.get("status", "installed") or "installed"),
            size_bytes=max(0, _to_int(data.get("size_bytes", 0), 0)),
            steam_app_id=max(0, _to_int(data.get("steam_app_id", 0), 0)),
            playtime_seconds=max(0, _to_int(data.get("playtime_seconds", 0), 0)),
            playtime_sessions=max(0, _to_int(data.get("playtime_sessions", 0), 0)),
            playtime_last_played_at=max(0, _to_int(data.get("playtime_last_played_at", 0), 0)),
            cloud_save_last_uploaded_at=max(0, _to_int(data.get("cloud_save_last_uploaded_at", 0), 0)),
            playtime_active_started_at=max(0, _to_int(data.get("playtime_active_started_at", 0), 0)),
            playtime_active_app_id=max(0, _to_int(data.get("playtime_active_app_id", 0), 0)),
            created_at=_to_int(data.get("created_at", _now_ts()), _now_ts()),
            updated_at=_to_int(data.get("updated_at", _now_ts()), _now_ts()),
        )


@dataclass
class TianyiPlayLaterItem:
    """稍后再玩条目。"""

    item_id: str
    game_id: str
    title: str
    platform: str = ""
    payload: Dict[str, Any] = field(default_factory=dict)
    added_at: int = field(default_factory=_now_ts)
    updated_at: int = field(default_factory=_now_ts)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "TianyiPlayLaterItem":
        """从字典恢复稍后再玩条目。"""
        payload = _normalize_play_later_payload(data.get("payload") if isinstance(data, dict) else {})
        item_id = str(data.get("item_id", "") or "").strip() if isinstance(data, dict) else ""
        if not item_id:
            item_id = _build_play_later_item_id(payload)
        if not payload.get("play_later_id"):
            payload["play_later_id"] = item_id
        return cls(
            item_id=item_id,
            game_id=str(data.get("game_id", payload.get("game_id", "")) or "").strip(),
            title=str(data.get("title", payload.get("title", "")) or "").strip(),
            platform=str(data.get("platform", payload.get("platform", "")) or "").strip(),
            payload=payload,
            added_at=max(0, _to_int(data.get("added_at", _now_ts()), _now_ts())),
            updated_at=max(0, _to_int(data.get("updated_at", _now_ts()), _now_ts())),
        )


class TianyiStateStore:
    """天翼模块状态存储器。"""

    def __init__(self, state_file: str):
        self._state_file = state_file
        self._lock = threading.RLock()
        self._settings_migration_needed = False
        self._state_recovered_from_backup = False
        self._dirty = False
        self._dirty_since = 0
        self._last_save_started_at = 0
        self._last_save_completed_at = 0
        self._last_save_error = ""
        self._save_count = 0
        self.login = TianyiLoginState()
        self.baidu_login = BaiduLoginState()
        self.baidu_openapi = BaiduOpenApiState()
        self.baidu_alist_auth = BaiduAlistAuthState()
        self.ctfile_login = CtfileLoginState()
        self.quark_login = QuarkLoginState()
        self.settings = TianyiSettings()
        self.tasks: List[TianyiTaskRecord] = []
        self.installed_games: List[TianyiInstalledGame] = []
        self.play_later_items: List[TianyiPlayLaterItem] = []
        self.cloud_save_last_result: Dict[str, Any] = {}
        self.cloud_save_restore_last_result: Dict[str, Any] = {}
        self.runtime_repair_last_result: Dict[str, Any] = {}

    @property
    def state_file(self) -> str:
        """返回状态文件路径。"""
        return self._state_file

    @property
    def settings_migration_needed(self) -> bool:
        """返回设置是否需要补写新增字段。"""
        with self._lock:
            return bool(self._settings_migration_needed)

    def load(self) -> None:
        """从磁盘加载状态。"""
        with self._lock:
            self._settings_migration_needed = False
            self._state_recovered_from_backup = False
            if not os.path.exists(self._state_file):
                self._dirty = False
                self._dirty_since = 0
                return
            raw = self._load_state_payload_locked()
            self._apply_state_payload_locked(raw)
            recovered_from_backup = bool(self._state_recovered_from_backup)
            self._dirty = False
            self._dirty_since = 0
            if recovered_from_backup:
                self._mark_dirty_locked()
                try:
                    self._write_state_locked()
                except Exception:
                    pass
            else:
                self._last_save_error = ""

    def _load_json_payload_locked(self, path: str) -> Dict[str, Any]:
        """读取并清洗 JSON 载荷。调用方必须持有锁。"""
        with open(path, "r", encoding="utf-8") as f:
            raw = json.load(f)
        if isinstance(raw, dict):
            return _sanitize_json_value(raw)
        return {}

    def _state_backup_candidates_locked(self) -> List[str]:
        """返回可用于恢复的状态备份文件。调用方必须持有锁。"""
        candidates: List[str] = []
        latest_backup = f"{self._state_file}.bak.latest"
        for path in [latest_backup, *sorted(glob.glob(f"{self._state_file}.bak.*"), reverse=True)]:
            normalized = str(path or "").strip()
            if not normalized or normalized in candidates:
                continue
            if os.path.isfile(normalized):
                candidates.append(normalized)
        return candidates

    def _load_state_payload_locked(self) -> Dict[str, Any]:
        """加载状态文件，主文件损坏时自动回退到备份。调用方必须持有锁。"""
        try:
            return self._load_json_payload_locked(self._state_file)
        except Exception as primary_exc:
            for backup_path in self._state_backup_candidates_locked():
                try:
                    payload = self._load_json_payload_locked(backup_path)
                    self._state_recovered_from_backup = True
                    self._last_save_error = f"state recovered from backup: {backup_path}"
                    self._dirty = True
                    self._dirty_since = _now_ts()
                    return payload
                except Exception:
                    continue
            self._last_save_error = str(primary_exc)
            raise

    def _apply_state_payload_locked(self, raw: Dict[str, Any]) -> None:
        """将 JSON 载荷应用到内存状态。调用方必须持有锁。"""
        login_raw = raw.get("login") if isinstance(raw, dict) else {}
        baidu_login_raw = raw.get("baidu_login") if isinstance(raw, dict) else {}
        baidu_openapi_raw = raw.get("baidu_openapi") if isinstance(raw, dict) else {}
        baidu_alist_auth_raw = raw.get("baidu_alist_auth") if isinstance(raw, dict) else {}
        ctfile_login_raw = raw.get("ctfile_login") if isinstance(raw, dict) else {}
        quark_login_raw = raw.get("quark_login") if isinstance(raw, dict) else {}
        settings_raw = raw.get("settings") if isinstance(raw, dict) else {}
        tasks_raw = raw.get("tasks") if isinstance(raw, dict) else []
        installed_raw = raw.get("installed_games") if isinstance(raw, dict) else []
        play_later_raw = raw.get("play_later_items") if isinstance(raw, dict) else []
        cloud_save_raw = raw.get("cloud_save_last_result") if isinstance(raw, dict) else {}
        cloud_restore_raw = raw.get("cloud_save_restore_last_result") if isinstance(raw, dict) else {}
        runtime_repair_raw = raw.get("runtime_repair_last_result") if isinstance(raw, dict) else {}

        if isinstance(login_raw, dict):
            self.login = TianyiLoginState(
                cookie=str(login_raw.get("cookie", "")),
                user_account=str(login_raw.get("user_account", "")),
                updated_at=_to_int(login_raw.get("updated_at", 0), 0),
            )

        if isinstance(baidu_login_raw, dict):
            self.baidu_login = BaiduLoginState(
                cookie=str(baidu_login_raw.get("cookie", "")),
                user_account=str(baidu_login_raw.get("user_account", "")),
                updated_at=_to_int(baidu_login_raw.get("updated_at", 0), 0),
            )

        if isinstance(baidu_openapi_raw, dict):
            self.baidu_openapi = BaiduOpenApiState(
                app_key=str(baidu_openapi_raw.get("app_key", "") or "").strip(),
                secret_key=str(baidu_openapi_raw.get("secret_key", "") or "").strip(),
                access_token=str(baidu_openapi_raw.get("access_token", "") or "").strip(),
                refresh_token=str(baidu_openapi_raw.get("refresh_token", "") or "").strip(),
                expires_at=max(0, _to_int(baidu_openapi_raw.get("expires_at", 0), 0)),
                user_account=str(baidu_openapi_raw.get("user_account", "") or "").strip(),
                uid=str(baidu_openapi_raw.get("uid", "") or "").strip(),
                updated_at=_to_int(baidu_openapi_raw.get("updated_at", 0), 0),
            )

        if isinstance(baidu_alist_auth_raw, dict):
            self.baidu_alist_auth = BaiduAlistAuthState(
                client_id=str(baidu_alist_auth_raw.get("client_id", "") or "").strip(),
                client_secret=str(baidu_alist_auth_raw.get("client_secret", "") or "").strip(),
                access_token=str(baidu_alist_auth_raw.get("access_token", "") or "").strip(),
                refresh_token=str(baidu_alist_auth_raw.get("refresh_token", "") or "").strip(),
                expires_at=max(0, _to_int(baidu_alist_auth_raw.get("expires_at", 0), 0)),
                user_account=str(baidu_alist_auth_raw.get("user_account", "") or "").strip(),
                uid=str(baidu_alist_auth_raw.get("uid", "") or "").strip(),
                updated_at=_to_int(baidu_alist_auth_raw.get("updated_at", 0), 0),
            )

        if isinstance(ctfile_login_raw, dict):
            self.ctfile_login = CtfileLoginState(
                token=str(ctfile_login_raw.get("token", "") or "").strip(),
                updated_at=_to_int(ctfile_login_raw.get("updated_at", 0), 0),
            )

        if isinstance(quark_login_raw, dict):
            self.quark_login = QuarkLoginState(
                cookie=str(quark_login_raw.get("cookie", "") or "").strip(),
                user_account=str(quark_login_raw.get("user_account", "") or "").strip(),
                updated_at=_to_int(quark_login_raw.get("updated_at", 0), 0),
            )

        if isinstance(settings_raw, dict):
            if (
                "cloud_save_auto_upload" not in settings_raw
                or "cloud_save_prefer_baidu_openapi" not in settings_raw
                or "screen_off_download_auto_suspend" not in settings_raw
                or "emulator_crt_enabled" not in settings_raw
                or "alist_base_url" not in settings_raw
                or "alist_token" not in settings_raw
                or "alist_remote_path" not in settings_raw
                or "show_freedeck_library_entry" not in settings_raw
            ):
                self._settings_migration_needed = True
            self.settings = TianyiSettings(
                download_dir=str(settings_raw.get("download_dir", "")),
                install_dir=str(settings_raw.get("install_dir", "")),
                emulator_dir=str(settings_raw.get("emulator_dir", "")),
                alist_base_url=str(settings_raw.get("alist_base_url", "") or "").strip(),
                alist_token=str(settings_raw.get("alist_token", "") or "").strip(),
                alist_remote_path=str(settings_raw.get("alist_remote_path", "") or "").strip(),
                split_count=max(1, min(64, _to_int(settings_raw.get("split_count", 16), 16))),
                aria2_fast_mode=_to_bool(settings_raw.get("aria2_fast_mode", False), False),
                force_ipv4=_to_bool(settings_raw.get("force_ipv4", True), True),
                auto_switch_line=_to_bool(settings_raw.get("auto_switch_line", True), True),
                page_size=max(10, min(200, _to_int(settings_raw.get("page_size", 50), 50))),
                auto_delete_package=_to_bool(settings_raw.get("auto_delete_package", False), False),
                auto_install=_to_bool(settings_raw.get("auto_install", True), True),
                lsfg_enabled=_to_bool(settings_raw.get("lsfg_enabled", False), False),
                emulator_crt_enabled=_to_bool(settings_raw.get("emulator_crt_enabled", True), True),
                show_playtime_widget=_to_bool(settings_raw.get("show_playtime_widget", True), True),
                show_freedeck_library_entry=_to_bool(settings_raw.get("show_freedeck_library_entry", True), True),
                cloud_save_auto_upload=_to_bool(settings_raw.get("cloud_save_auto_upload", False), False),
                cloud_save_prefer_baidu_openapi=_to_bool(
                    settings_raw.get("cloud_save_prefer_baidu_openapi", False),
                    False,
                ),
                screen_off_download_auto_suspend=_to_bool(
                    settings_raw.get("screen_off_download_auto_suspend", False),
                    False,
                ),
                steamgriddb_enabled=_to_bool(settings_raw.get("steamgriddb_enabled", False), False),
                steamgriddb_api_key=str(settings_raw.get("steamgriddb_api_key", "") or "").strip(),
            )

        next_tasks: List[TianyiTaskRecord] = []
        if isinstance(tasks_raw, list):
            for item in tasks_raw:
                if not isinstance(item, dict):
                    continue
                try:
                    record = TianyiTaskRecord.from_dict(item)
                except Exception:
                    continue
                if not record.task_id or not record.file_name:
                    continue
                next_tasks.append(record)
        self.tasks = next_tasks

        next_installed: List[TianyiInstalledGame] = []
        if isinstance(installed_raw, list):
            for item in installed_raw:
                if not isinstance(item, dict):
                    continue
                try:
                    record = TianyiInstalledGame.from_dict(item)
                except Exception:
                    continue
                if not record.game_title or not record.install_path:
                    continue
                next_installed.append(record)
        self.installed_games = next_installed

        next_play_later: List[TianyiPlayLaterItem] = []
        if isinstance(play_later_raw, list):
            for item in play_later_raw:
                if not isinstance(item, dict):
                    continue
                try:
                    record = TianyiPlayLaterItem.from_dict(item)
                except Exception:
                    continue
                if not record.item_id:
                    continue
                next_play_later.append(record)
        self.play_later_items = next_play_later

        if isinstance(cloud_save_raw, dict):
            self.cloud_save_last_result = dict(cloud_save_raw)
        else:
            self.cloud_save_last_result = {}

        if isinstance(cloud_restore_raw, dict):
            self.cloud_save_restore_last_result = dict(cloud_restore_raw)
        else:
            self.cloud_save_restore_last_result = {}

        if isinstance(runtime_repair_raw, dict):
            self.runtime_repair_last_result = dict(runtime_repair_raw)
        else:
            self.runtime_repair_last_result = {}

    def _mark_dirty_locked(self) -> None:
        """标记状态已变更。调用方必须持有锁。"""
        if not self._dirty:
            self._dirty_since = _now_ts()
        self._dirty = True

    def mark_dirty(self) -> None:
        """标记状态已变更，等待后台 flush。"""
        with self._lock:
            self._mark_dirty_locked()

    def _build_payload_locked(self) -> Dict[str, Any]:
        """构建当前状态快照。调用方必须持有锁。"""
        return _sanitize_json_value({
            "login": asdict(self.login),
            "baidu_login": asdict(self.baidu_login),
            "baidu_openapi": asdict(self.baidu_openapi),
            "baidu_alist_auth": asdict(self.baidu_alist_auth),
            "ctfile_login": asdict(self.ctfile_login),
            "quark_login": asdict(self.quark_login),
            "settings": asdict(self.settings),
            "tasks": [asdict(t) for t in self.tasks],
            "installed_games": [asdict(g) for g in self.installed_games],
            "play_later_items": [asdict(item) for item in self.play_later_items],
            "cloud_save_last_result": dict(self.cloud_save_last_result or {}),
            "cloud_save_restore_last_result": dict(self.cloud_save_restore_last_result or {}),
            "runtime_repair_last_result": dict(self.runtime_repair_last_result or {}),
        })

    def _write_state_locked(self) -> None:
        """写盘当前状态。调用方必须持有锁。"""
        os.makedirs(os.path.dirname(self._state_file), exist_ok=True)
        payload = self._build_payload_locked()
        tmp_path = f"{self._state_file}.tmp"
        replace_error: Optional[BaseException] = None
        started_at = _now_ts()
        self._last_save_started_at = started_at
        self._last_save_error = ""

        try:
            with open(tmp_path, "w", encoding="utf-8") as f:
                os.fchmod(f.fileno(), 0o600)
                json.dump(payload, f, ensure_ascii=False, indent=2)
                f.flush()
                os.fsync(f.fileno())

            for attempt in range(2):
                try:
                    os.replace(tmp_path, self._state_file)
                    replace_error = None
                    break
                except Exception as exc:
                    replace_error = exc
                    # 某些环境会瞬时返回 "User canceled"，短暂重试一次。
                    if attempt == 0:
                        time.sleep(0.05)
                        continue

            if replace_error is not None:
                try:
                    if os.path.exists(tmp_path):
                        os.remove(tmp_path)
                except Exception:
                    pass
                raise replace_error

            try:
                shutil.copy2(self._state_file, f"{self._state_file}.bak.latest")
            except Exception:
                pass

            self._dirty = False
            self._dirty_since = 0
            self._last_save_completed_at = _now_ts()
            self._save_count += 1
        except Exception as exc:
            self._last_save_error = str(exc)
            raise

    def _flush_locked(self, *, force: bool) -> bool:
        """按需写盘。调用方必须持有锁。"""
        if not force and not self._dirty:
            return False
        if force:
            self._mark_dirty_locked()
        self._write_state_locked()
        return True

    def flush_if_dirty(self) -> bool:
        """仅在有脏数据时写盘。"""
        with self._lock:
            return self._flush_locked(force=False)

    def flush_now(self) -> bool:
        """立即写盘。"""
        with self._lock:
            return self._flush_locked(force=True)

    def save(self) -> None:
        """兼容旧调用方的立即写盘入口。"""
        self.flush_now()

    def _persist_locked(self, *, immediate: bool) -> None:
        """统一处理变更后的持久化策略。调用方必须持有锁。"""
        self._mark_dirty_locked()
        if immediate:
            self._write_state_locked()

    def get_health_snapshot(self) -> Dict[str, Any]:
        """返回状态存储健康摘要。"""
        with self._lock:
            now = _now_ts()
            return {
                "state_file": self._state_file,
                "dirty": bool(self._dirty),
                "dirty_age_seconds": (max(0, now - int(self._dirty_since or 0)) if self._dirty_since > 0 else 0),
                "last_save_started_at": int(self._last_save_started_at or 0),
                "last_save_completed_at": int(self._last_save_completed_at or 0),
                "last_save_age_seconds": (
                    max(0, now - int(self._last_save_completed_at or 0)) if self._last_save_completed_at > 0 else -1
                ),
                "last_save_error": str(self._last_save_error or ""),
                "save_count": int(self._save_count or 0),
            }

    def set_login(self, cookie: str, user_account: str) -> None:
        """更新登录态。"""
        with self._lock:
            self.login = TianyiLoginState(
                cookie=cookie.strip(),
                user_account=user_account.strip(),
                updated_at=_now_ts(),
            )
            self._persist_locked(immediate=True)

    def clear_login(self) -> None:
        """清除登录态。"""
        with self._lock:
            self.login = TianyiLoginState()
            self._persist_locked(immediate=True)

    def set_ctfile_token(self, token: str) -> None:
        """保存 CTFile token（session_id）。"""
        with self._lock:
            self.ctfile_login = CtfileLoginState(
                token=str(token or "").strip(),
                updated_at=_now_ts(),
            )
            self._persist_locked(immediate=True)

    def clear_ctfile_token(self) -> None:
        """清除 CTFile token。"""
        with self._lock:
            self.ctfile_login = CtfileLoginState()
            self._persist_locked(immediate=True)

    def set_quark_login(self, cookie: str, user_account: str = "") -> None:
        """更新夸克网页登录态。"""
        with self._lock:
            self.quark_login = QuarkLoginState(
                cookie=str(cookie or "").strip(),
                user_account=str(user_account or "").strip(),
                updated_at=_now_ts(),
            )
            self._persist_locked(immediate=True)

    def clear_quark_login(self) -> None:
        """清除夸克网页登录态。"""
        with self._lock:
            self.quark_login = QuarkLoginState()
            self._persist_locked(immediate=True)

    def set_baidu_login(self, cookie: str, user_account: str = "") -> None:
        """更新百度网盘登录态。"""
        with self._lock:
            self.baidu_login = BaiduLoginState(
                cookie=cookie.strip(),
                user_account=(user_account or "").strip(),
                updated_at=_now_ts(),
            )
            self._persist_locked(immediate=True)

    def clear_baidu_login(self) -> None:
        """清除百度网盘登录态。"""
        with self._lock:
            self.baidu_login = BaiduLoginState()
            self._persist_locked(immediate=True)

    def set_baidu_openapi_app(self, app_key: str, secret_key: str, *, immediate: bool = True) -> None:
        """保存百度网盘官方应用配置，并重置旧授权。"""
        with self._lock:
            self.baidu_openapi = BaiduOpenApiState(
                app_key=str(app_key or "").strip(),
                secret_key=str(secret_key or "").strip(),
                access_token="",
                refresh_token="",
                expires_at=0,
                user_account="",
                uid="",
                updated_at=_now_ts(),
            )
            self._persist_locked(immediate=immediate)

    def set_baidu_openapi_tokens(
        self,
        *,
        access_token: str,
        refresh_token: str,
        expires_at: int,
        user_account: str = "",
        uid: str = "",
        immediate: bool = True,
    ) -> None:
        """更新百度网盘官方授权 token。"""
        with self._lock:
            current = self.baidu_openapi
            self.baidu_openapi = BaiduOpenApiState(
                app_key=str(current.app_key or "").strip(),
                secret_key=str(current.secret_key or "").strip(),
                access_token=str(access_token or "").strip(),
                refresh_token=str(refresh_token or "").strip(),
                expires_at=max(0, int(expires_at or 0)),
                user_account=str(user_account or current.user_account or "").strip(),
                uid=str(uid or current.uid or "").strip(),
                updated_at=_now_ts(),
            )
            self._persist_locked(immediate=immediate)

    def clear_baidu_openapi_login(self, *, immediate: bool = True) -> None:
        """清除百度网盘官方授权与本地应用配置。"""
        with self._lock:
            self.baidu_openapi = BaiduOpenApiState(
                app_key="",
                secret_key="",
                access_token="",
                refresh_token="",
                expires_at=0,
                user_account="",
                uid="",
                updated_at=_now_ts(),
            )
            self._persist_locked(immediate=immediate)

    def set_baidu_alist_auth_config(self, client_id: str, client_secret: str, *, immediate: bool = True) -> None:
        """保存百度网盘 AList 专用应用配置，并重置旧授权。"""
        with self._lock:
            self.baidu_alist_auth = BaiduAlistAuthState(
                client_id=str(client_id or "").strip(),
                client_secret=str(client_secret or "").strip(),
                access_token="",
                refresh_token="",
                expires_at=0,
                user_account="",
                uid="",
                updated_at=_now_ts(),
            )
            self._persist_locked(immediate=immediate)

    def set_baidu_alist_auth_tokens(
        self,
        *,
        access_token: str,
        refresh_token: str,
        expires_at: int,
        user_account: str = "",
        uid: str = "",
        client_id: str = "",
        client_secret: str = "",
        immediate: bool = True,
    ) -> None:
        """更新百度网盘 AList 专用授权 token。"""
        with self._lock:
            current = self.baidu_alist_auth
            self.baidu_alist_auth = BaiduAlistAuthState(
                client_id=str(client_id or current.client_id or "").strip(),
                client_secret=str(client_secret or current.client_secret or "").strip(),
                access_token=str(access_token or "").strip(),
                refresh_token=str(refresh_token or "").strip(),
                expires_at=max(0, int(expires_at or 0)),
                user_account=str(user_account or current.user_account or "").strip(),
                uid=str(uid or current.uid or "").strip(),
                updated_at=_now_ts(),
            )
            self._persist_locked(immediate=immediate)

    def clear_baidu_alist_auth(self, *, immediate: bool = True) -> None:
        """清除百度网盘 AList 专用授权与本地应用配置。"""
        with self._lock:
            self.baidu_alist_auth = BaiduAlistAuthState(
                client_id="",
                client_secret="",
                access_token="",
                refresh_token="",
                expires_at=0,
                user_account="",
                uid="",
                updated_at=_now_ts(),
            )
            self._persist_locked(immediate=immediate)

    def set_settings(
        self,
        download_dir: Optional[str] = None,
        install_dir: Optional[str] = None,
        emulator_dir: Optional[str] = None,
        alist_base_url: Optional[str] = None,
        alist_token: Optional[str] = None,
        alist_remote_path: Optional[str] = None,
        split_count: Optional[int] = None,
        aria2_fast_mode: Optional[bool] = None,
        force_ipv4: Optional[bool] = None,
        auto_switch_line: Optional[bool] = None,
        page_size: Optional[int] = None,
        auto_delete_package: Optional[bool] = None,
        auto_install: Optional[bool] = None,
        lsfg_enabled: Optional[bool] = None,
        emulator_crt_enabled: Optional[bool] = None,
        show_playtime_widget: Optional[bool] = None,
        show_freedeck_library_entry: Optional[bool] = None,
        cloud_save_auto_upload: Optional[bool] = None,
        cloud_save_prefer_baidu_openapi: Optional[bool] = None,
        screen_off_download_auto_suspend: Optional[bool] = None,
        steamgriddb_enabled: Optional[bool] = None,
        steamgriddb_api_key: Optional[str] = None,
        immediate: bool = True,
    ) -> None:
        """更新设置。"""
        with self._lock:
            if download_dir is not None:
                self.settings.download_dir = str(download_dir).strip()
            if install_dir is not None:
                self.settings.install_dir = str(install_dir).strip()
            if emulator_dir is not None:
                self.settings.emulator_dir = str(emulator_dir).strip()
            if alist_base_url is not None:
                self.settings.alist_base_url = str(alist_base_url or "").strip()
            if alist_token is not None:
                self.settings.alist_token = str(alist_token or "").strip()
            if alist_remote_path is not None:
                self.settings.alist_remote_path = str(alist_remote_path or "").strip()
            if split_count is not None:
                self.settings.split_count = max(1, min(64, int(split_count)))
            if aria2_fast_mode is not None:
                self.settings.aria2_fast_mode = bool(aria2_fast_mode)
            if force_ipv4 is not None:
                self.settings.force_ipv4 = bool(force_ipv4)
            if auto_switch_line is not None:
                self.settings.auto_switch_line = bool(auto_switch_line)
            if page_size is not None:
                self.settings.page_size = max(10, min(200, int(page_size)))
            if auto_delete_package is not None:
                self.settings.auto_delete_package = bool(auto_delete_package)
            if auto_install is not None:
                self.settings.auto_install = bool(auto_install)
            if lsfg_enabled is not None:
                self.settings.lsfg_enabled = bool(lsfg_enabled)
            if emulator_crt_enabled is not None:
                self.settings.emulator_crt_enabled = bool(emulator_crt_enabled)
            if show_playtime_widget is not None:
                self.settings.show_playtime_widget = bool(show_playtime_widget)
            if show_freedeck_library_entry is not None:
                self.settings.show_freedeck_library_entry = bool(show_freedeck_library_entry)
            if cloud_save_auto_upload is not None:
                self.settings.cloud_save_auto_upload = bool(cloud_save_auto_upload)
            if cloud_save_prefer_baidu_openapi is not None:
                self.settings.cloud_save_prefer_baidu_openapi = bool(cloud_save_prefer_baidu_openapi)
            if screen_off_download_auto_suspend is not None:
                self.settings.screen_off_download_auto_suspend = bool(screen_off_download_auto_suspend)
            if steamgriddb_enabled is not None:
                self.settings.steamgriddb_enabled = bool(steamgriddb_enabled)
            if steamgriddb_api_key is not None:
                self.settings.steamgriddb_api_key = str(steamgriddb_api_key or "").strip()
            self._persist_locked(immediate=immediate)

    def upsert_tasks(self, records: List[TianyiTaskRecord], *, immediate: bool = True) -> None:
        """批量新增任务。"""
        with self._lock:
            next_tasks = list(self.tasks)
            for record in list(records or []):
                identity = _task_identity(record)
                if identity:
                    next_tasks = [item for item in next_tasks if _task_identity(item) != identity]
                next_tasks.append(record)
            self.tasks = next_tasks
            self._persist_locked(immediate=immediate)

    def replace_tasks(self, records: List[TianyiTaskRecord], *, immediate: bool = True) -> None:
        """整体替换任务列表。"""
        with self._lock:
            self.tasks = list(records)
            self._persist_locked(immediate=immediate)

    def upsert_installed_game(self, record: TianyiInstalledGame, *, immediate: bool = True) -> None:
        """新增或更新已安装游戏。"""
        with self._lock:
            now = _now_ts()
            target_game_id = str(record.game_id or "").strip()
            target_path = str(record.install_path or "").strip()
            for idx, current in enumerate(self.installed_games):
                same_game = target_game_id and current.game_id == target_game_id
                same_path = target_path and current.install_path == target_path
                if not same_game and not same_path:
                    continue
                next_record = TianyiInstalledGame(
                    game_id=target_game_id or current.game_id,
                    game_title=str(record.game_title or current.game_title),
                    install_path=target_path or current.install_path,
                    source_path=str(record.source_path or current.source_path),
                    platform=str(record.platform or current.platform or "").strip(),
                    emulator_id=str(record.emulator_id or current.emulator_id or "").strip(),
                    switch_title_id=str(record.switch_title_id or current.switch_title_id or "").strip(),
                    rom_path=str(record.rom_path or current.rom_path or "").strip(),
                    emulator_path=str(record.emulator_path or current.emulator_path or "").strip(),
                    eden_data_root_hint=str(record.eden_data_root_hint or current.eden_data_root_hint or "").strip(),
                    version=str(record.version or current.version or "").strip(),
                    cloud_save_game_key=str(record.cloud_save_game_key or current.cloud_save_game_key or "").strip(),
                    status=str(record.status or current.status),
                    size_bytes=max(0, int(record.size_bytes or current.size_bytes or 0)),
                    steam_app_id=max(0, int(record.steam_app_id or current.steam_app_id or 0)),
                    playtime_seconds=max(0, int(record.playtime_seconds or current.playtime_seconds or 0)),
                    playtime_sessions=max(0, int(record.playtime_sessions or current.playtime_sessions or 0)),
                    playtime_last_played_at=max(
                        0,
                        int(record.playtime_last_played_at or current.playtime_last_played_at or 0),
                    ),
                    cloud_save_last_uploaded_at=max(
                        0,
                        int(record.cloud_save_last_uploaded_at or current.cloud_save_last_uploaded_at or 0),
                    ),
                    playtime_active_started_at=max(
                        0,
                        int(record.playtime_active_started_at or current.playtime_active_started_at or 0),
                    ),
                    playtime_active_app_id=max(
                        0,
                        int(record.playtime_active_app_id or current.playtime_active_app_id or 0),
                    ),
                    created_at=current.created_at or now,
                    updated_at=now,
                )
                self.installed_games[idx] = next_record
                self._persist_locked(immediate=immediate)
                return

            new_record = TianyiInstalledGame(
                game_id=target_game_id,
                game_title=str(record.game_title or "未命名游戏"),
                install_path=target_path,
                source_path=str(record.source_path or ""),
                platform=str(record.platform or "").strip(),
                emulator_id=str(record.emulator_id or "").strip(),
                switch_title_id=str(record.switch_title_id or "").strip(),
                rom_path=str(record.rom_path or "").strip(),
                emulator_path=str(record.emulator_path or "").strip(),
                eden_data_root_hint=str(record.eden_data_root_hint or "").strip(),
                version=str(record.version or "").strip(),
                cloud_save_game_key=str(record.cloud_save_game_key or "").strip(),
                status=str(record.status or "installed"),
                size_bytes=max(0, int(record.size_bytes or 0)),
                steam_app_id=max(0, int(record.steam_app_id or 0)),
                playtime_seconds=max(0, int(record.playtime_seconds or 0)),
                playtime_sessions=max(0, int(record.playtime_sessions or 0)),
                playtime_last_played_at=max(0, int(record.playtime_last_played_at or 0)),
                cloud_save_last_uploaded_at=max(0, int(record.cloud_save_last_uploaded_at or 0)),
                playtime_active_started_at=max(0, int(record.playtime_active_started_at or 0)),
                playtime_active_app_id=max(0, int(record.playtime_active_app_id or 0)),
                created_at=now,
                updated_at=now,
            )
            self.installed_games.append(new_record)
            self._persist_locked(immediate=immediate)

    def mark_cloud_save_uploaded(self, uploads: List[Dict[str, Any]], *, immediate: bool = True) -> int:
        """批量更新已安装游戏的最近一次成功云存档上传时间。"""
        normalized_items: List[Dict[str, Any]] = []
        for item in list(uploads or []):
            if not isinstance(item, dict):
                continue
            game_id = str(item.get("game_id", "") or "").strip()
            uploaded_at = max(0, _to_int(item.get("uploaded_at", 0), 0))
            if not game_id or uploaded_at <= 0:
                continue
            normalized_items.append({"game_id": game_id, "uploaded_at": uploaded_at})

        if not normalized_items:
            return 0

        updated = 0
        with self._lock:
            for item in normalized_items:
                game_id = str(item.get("game_id", "") or "").strip()
                uploaded_at = max(0, _to_int(item.get("uploaded_at", 0), 0))
                for idx, current in enumerate(self.installed_games):
                    if str(current.game_id or "").strip() != game_id:
                        continue
                    current_last_uploaded_at = max(0, _to_int(current.cloud_save_last_uploaded_at, 0))
                    if uploaded_at <= current_last_uploaded_at:
                        continue
                    self.installed_games[idx] = TianyiInstalledGame(
                        game_id=current.game_id,
                        game_title=current.game_title,
                        install_path=current.install_path,
                        source_path=current.source_path,
                        platform=current.platform,
                        emulator_id=current.emulator_id,
                        switch_title_id=current.switch_title_id,
                        rom_path=current.rom_path,
                        emulator_path=current.emulator_path,
                        eden_data_root_hint=current.eden_data_root_hint,
                        version=current.version,
                        cloud_save_game_key=current.cloud_save_game_key,
                        status=current.status,
                        size_bytes=max(0, _to_int(current.size_bytes, 0)),
                        steam_app_id=max(0, _to_int(current.steam_app_id, 0)),
                        playtime_seconds=max(0, _to_int(current.playtime_seconds, 0)),
                        playtime_sessions=max(0, _to_int(current.playtime_sessions, 0)),
                        playtime_last_played_at=max(0, _to_int(current.playtime_last_played_at, 0)),
                        cloud_save_last_uploaded_at=uploaded_at,
                        playtime_active_started_at=max(0, _to_int(current.playtime_active_started_at, 0)),
                        playtime_active_app_id=max(0, _to_int(current.playtime_active_app_id, 0)),
                        created_at=max(0, _to_int(current.created_at, _now_ts())),
                        updated_at=_now_ts(),
                    )
                    updated += 1
            if updated > 0:
                self._persist_locked(immediate=immediate)
        return updated

    def remove_installed_game(
        self,
        *,
        game_id: str = "",
        install_path: str = "",
        immediate: bool = True,
    ) -> Optional[TianyiInstalledGame]:
        """移除已安装游戏记录并返回被移除项。"""
        target_game_id = str(game_id or "").strip()
        target_install_path = str(install_path or "").strip()
        if not target_game_id and not target_install_path:
            return None

        with self._lock:
            for idx, current in enumerate(self.installed_games):
                same_game = bool(target_game_id and current.game_id == target_game_id)
                same_path = bool(target_install_path and current.install_path == target_install_path)
                if not same_game and not same_path:
                    continue
                removed = self.installed_games.pop(idx)
                self._persist_locked(immediate=immediate)
                return removed
        return None

    def set_cloud_save_last_result(self, result: Optional[Dict[str, Any]], *, immediate: bool = True) -> None:
        """更新最近一次云存档上传结果。"""
        with self._lock:
            self.cloud_save_last_result = dict(result or {})
            self._persist_locked(immediate=immediate)

    def set_cloud_save_restore_last_result(self, result: Optional[Dict[str, Any]], *, immediate: bool = True) -> None:
        """更新最近一次云存档恢复结果。"""
        with self._lock:
            self.cloud_save_restore_last_result = dict(result or {})
            self._persist_locked(immediate=immediate)

    def set_runtime_repair_last_result(self, result: Optional[Dict[str, Any]], *, immediate: bool = True) -> None:
        """更新最近一次运行库修复结果。"""
        with self._lock:
            self.runtime_repair_last_result = dict(result or {})
            self._persist_locked(immediate=immediate)

    def upsert_play_later_item(self, record: TianyiPlayLaterItem, *, immediate: bool = True) -> bool:
        """新增或更新稍后再玩条目。返回 True 表示新加入，False 表示已存在。"""
        with self._lock:
            now = _now_ts()
            payload = _normalize_play_later_payload(record.payload)
            item_id = str(record.item_id or "").strip() or _build_play_later_item_id(payload)
            payload["play_later_id"] = item_id
            next_record = TianyiPlayLaterItem(
                item_id=item_id,
                game_id=str(record.game_id or payload.get("game_id", "") or "").strip(),
                title=str(record.title or payload.get("title", "") or "").strip(),
                platform=str(record.platform or payload.get("platform", "") or "").strip(),
                payload=payload,
                added_at=max(0, _to_int(record.added_at, now)) or now,
                updated_at=now,
            )
            for idx, current in enumerate(self.play_later_items):
                if str(current.item_id or "").strip() != item_id:
                    continue
                self.play_later_items[idx] = TianyiPlayLaterItem(
                    item_id=item_id,
                    game_id=next_record.game_id or current.game_id,
                    title=next_record.title or current.title,
                    platform=next_record.platform or current.platform,
                    payload=dict(next_record.payload or current.payload or {}),
                    added_at=max(0, _to_int(current.added_at, now)) or now,
                    updated_at=now,
                )
                self._persist_locked(immediate=immediate)
                return False
            self.play_later_items.insert(0, next_record)
            self._persist_locked(immediate=immediate)
            return True

    def remove_play_later_item(self, item_id: str, *, immediate: bool = True) -> Optional[TianyiPlayLaterItem]:
        """移除稍后再玩条目。"""
        target = str(item_id or "").strip()
        if not target:
            return None
        with self._lock:
            for idx, current in enumerate(self.play_later_items):
                if str(current.item_id or "").strip() != target:
                    continue
                removed = self.play_later_items.pop(idx)
                self._persist_locked(immediate=immediate)
                return removed
        return None

