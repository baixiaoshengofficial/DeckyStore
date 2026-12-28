"""Steam shortcut integration for Freedeck Tianyi installs."""

from __future__ import annotations

import asyncio
import binascii
import contextlib
import fcntl
import os
import pwd
import re
import subprocess
import struct
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import aiohttp

try:
    from classic import vdf
except Exception:
    vdf = None  # type: ignore[assignment]

from classic import config
from classic.runtime_user import resolve_runtime_home_dir, resolve_runtime_user


def _safe_int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except Exception:
        return default


def _strip_outer_quotes(value: str) -> str:
    text = str(value or "").strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in {'"', "'"}:
        text = text[1:-1].strip()
    return text


def _find_steam_root() -> str:
    homes = []
    home_candidates = [
        str(os.environ.get("DECKY_USER_HOME", "") or "").strip(),
        str(resolve_runtime_home_dir() or "").strip(),
        str(os.environ.get("HOME", "") or "").strip(),
        str(Path.home()),
        "/home/deck",
    ]
    for value in home_candidates:
        if not value:
            continue
        try:
            resolved = os.path.realpath(os.path.expanduser(value))
        except Exception:
            continue
        if resolved and resolved not in homes:
            homes.append(resolved)

    candidates = []
    for home in homes:
        candidates.append(os.path.join(home, ".steam", "steam"))
        candidates.append(os.path.join(home, ".local", "share", "Steam"))

    for item in candidates:
        steamapps = os.path.join(item, "steamapps")
        if os.path.isdir(steamapps):
            return os.path.realpath(item)
    return ""


def _steam64_to_account_id(steam64_id: str) -> str:
    try:
        value = int(str(steam64_id).strip())
    except Exception:
        return ""
    return str(value & 0xFFFFFFFF)


def _detect_active_user(steam_root: str) -> str:
    userdata_root = os.path.join(steam_root, "userdata")
    if not os.path.isdir(userdata_root):
        return ""

    # Primary path: loginusers.vdf with MostRecent=1.
    loginusers_path = os.path.join(steam_root, "config", "loginusers.vdf")
    try:
        if vdf is None:
            raise RuntimeError("vdf module unavailable")
        if os.path.isfile(loginusers_path):
            with open(loginusers_path, "r", encoding="utf-8", errors="ignore") as fp:
                payload = vdf.load(fp)
            users = payload.get("users") if isinstance(payload, dict) else None
            if isinstance(users, dict):
                for steam64, info in users.items():
                    if not isinstance(info, dict):
                        continue
                    if str(info.get("MostRecent", "")).strip() != "1":
                        continue
                    account_id = _steam64_to_account_id(str(steam64))
                    if not account_id or account_id == "0":
                        continue
                    candidate = os.path.join(userdata_root, account_id)
                    if os.path.isdir(candidate):
                        return account_id
    except Exception as exc:
        config.logger.warning("Steam loginusers parse failed: %s", exc)

    # Fallback: latest mtime numeric user dir, excluding user 0.
    candidates = []
    try:
        for name in os.listdir(userdata_root):
            if not name.isdigit() or name == "0":
                continue
            full = os.path.join(userdata_root, name)
            if not os.path.isdir(full):
                continue
            candidates.append((name, os.path.getmtime(full)))
    except Exception:
        return ""

    if not candidates:
        return ""
    candidates.sort(key=lambda item: item[1], reverse=True)
    return str(candidates[0][0])


def _shortcuts_path(steam_root: str, user_id: str) -> str:
    return os.path.join(steam_root, "userdata", user_id, "config", "shortcuts.vdf")


def _config_vdf_path(steam_root: str) -> str:
    return os.path.join(steam_root, "config", "config.vdf")


def _grid_dir(steam_root: str, user_id: str) -> str:
    return os.path.join(steam_root, "userdata", user_id, "config", "grid")


def _load_shortcuts_vdf(path: str, *, strict: bool = False) -> Dict[str, Any]:
    if vdf is None:
        return {"shortcuts": {}}
    if not os.path.isfile(path):
        return {"shortcuts": {}}

    try:
        with open(path, "rb") as fp:
            raw = fp.read()
        if not raw:
            return {"shortcuts": {}}
        payload = vdf.binary_loads(raw)
    except Exception as exc:
        if strict:
            raise RuntimeError(f"读取 shortcuts.vdf 失败: {exc}") from exc
        config.logger.warning("Load shortcuts.vdf failed: %s", exc)
        return {"shortcuts": {}}

    if not isinstance(payload, dict):
        return {"shortcuts": {}}
    shortcuts = payload.get("shortcuts")
    if not isinstance(shortcuts, dict):
        payload["shortcuts"] = {}
    return payload


def _default_file_mode_for_path(path: str) -> int:
    normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    if normalized.endswith("shortcuts.vdf"):
        return 0o600
    return 0o644


def _steam_user_identity() -> Tuple[str, int, int, str]:
    resolved = resolve_runtime_user()
    name = str(resolved.get("name", "") or "").strip()
    uid = _safe_int(resolved.get("uid"), -1)
    gid = _safe_int(resolved.get("gid"), -1)
    home = str(resolved.get("home", "") or "").strip()
    if name and uid >= 0 and gid >= 0 and home:
        return name, uid, gid, home
    try:
        info = pwd.getpwnam("deck")
        return info.pw_name, int(info.pw_uid), int(info.pw_gid), str(info.pw_dir or "/home/deck")
    except Exception:
        uid = int(os.getuid())
        gid = int(os.getgid())
        try:
            info = pwd.getpwuid(uid)
            return info.pw_name, uid, gid, str(info.pw_dir or os.path.expanduser("~"))
        except Exception:
            return "deck", uid, gid, "/home/deck"


def _repair_root_owned_tree(path: str, *, max_entries: int = 4096) -> Dict[str, int]:
    normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    result = {"examined": 0, "repaired": 0}
    if not normalized or not os.path.isdir(normalized):
        return result

    user_name, target_uid, target_gid, _target_home = _steam_user_identity()
    if target_uid < 0 or target_gid < 0:
        return result

    def maybe_fix(current_path: str, *, is_dir: bool) -> None:
        if result["examined"] >= max(0, int(max_entries or 0)) > 0:
            return
        result["examined"] += 1
        try:
            stat_result = os.lstat(current_path)
        except Exception:
            return
        if os.path.islink(current_path):
            return
        current_uid = int(getattr(stat_result, "st_uid", -1))
        current_gid = int(getattr(stat_result, "st_gid", -1))
        if current_uid != 0 and current_gid != 0:
            return
        try:
            if os.geteuid() == 0:
                os.chown(current_path, target_uid, target_gid)
        except Exception:
            pass
        try:
            os.chmod(current_path, 0o775 if is_dir else 0o664)
        except Exception:
            pass
        result["repaired"] += 1

    maybe_fix(normalized, is_dir=True)
    for dirpath, dirnames, filenames in os.walk(normalized, topdown=True, followlinks=False):
        for name in list(dirnames):
            maybe_fix(os.path.join(dirpath, name), is_dir=True)
        for name in list(filenames):
            maybe_fix(os.path.join(dirpath, name), is_dir=False)
        if max(0, int(max_entries or 0)) > 0 and result["examined"] >= int(max_entries):
            break

    if result["repaired"] > 0:
        config.logger.info(
            "Repaired root-owned Steam grid entries for user=%s path=%s repaired=%s examined=%s",
            user_name,
            normalized,
            result["repaired"],
            result["examined"],
        )
    return result


def _prepare_runtime_owned_dir(path: str, *, mode: int = 0o775) -> str:
    normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    if not normalized:
        return ""
    os.makedirs(normalized, mode=mode, exist_ok=True)
    _repair_root_owned_tree(normalized)
    try:
        _user_name, target_uid, target_gid, _target_home = _steam_user_identity()
        if os.geteuid() == 0:
            os.chown(normalized, target_uid, target_gid)
    except Exception:
        pass
    try:
        os.chmod(normalized, mode)
    except Exception:
        pass
    return normalized


def _is_steam_managed_path(path: str) -> bool:
    target = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    if not target:
        return False
    steam_root = _find_steam_root()
    if not steam_root:
        return False
    steam_root = os.path.realpath(os.path.expanduser(str(steam_root or "").strip()))
    return target == steam_root or target.startswith(steam_root + os.sep)


def _helper_script_path() -> str:
    return os.path.join(os.path.dirname(__file__), "steam_host_writer.py")


def _lock_file_path(path: str) -> str:
    normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    directory = os.path.dirname(normalized)
    basename = os.path.basename(normalized)
    return os.path.join(directory, f".freedeck-lock-{basename}")


@contextlib.contextmanager
def _exclusive_file_lock(path: str):
    lock_path = _lock_file_path(path)
    os.makedirs(os.path.dirname(lock_path), exist_ok=True)
    with open(lock_path, "a+", encoding="utf-8") as fp:
        fcntl.flock(fp.fileno(), fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(fp.fileno(), fcntl.LOCK_UN)


def _resolve_atomic_write_owner_and_mode(path: str) -> Tuple[int, int, int]:
    target_path = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    target_dir = os.path.dirname(target_path)
    stat_uid = -1
    stat_gid = -1
    stat_mode = _default_file_mode_for_path(target_path)

    # Steam 管理目录中的文件必须跟随目录属主，不能继承一个已经写坏的 nobody/root 文件。
    try:
        st_dir = os.stat(target_dir)
        stat_uid = int(getattr(st_dir, "st_uid", -1))
        stat_gid = int(getattr(st_dir, "st_gid", -1))
    except Exception:
        pass

    try:
        st_target = os.stat(target_path)
        stat_mode = int(st_target.st_mode) & 0o777
        if stat_uid < 0:
            stat_uid = int(getattr(st_target, "st_uid", -1))
        if stat_gid < 0:
            stat_gid = int(getattr(st_target, "st_gid", -1))
    except Exception:
        pass

    return stat_uid, stat_gid, stat_mode


def _atomic_write_bytes_direct(path: str, data: bytes) -> None:
    target_path = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    target_dir = os.path.dirname(target_path)
    os.makedirs(target_dir, exist_ok=True)

    stat_uid, stat_gid, stat_mode = _resolve_atomic_write_owner_and_mode(target_path)

    with tempfile.NamedTemporaryFile(prefix=".freedeck_", suffix=".tmp", dir=target_dir, delete=False) as fp:
        fp.write(data)
        fp.flush()
        os.fsync(fp.fileno())
        try:
            os.fchmod(fp.fileno(), stat_mode)
        except Exception:
            pass
        temp_path = fp.name
    try:
        if stat_uid >= 0 or stat_gid >= 0:
            os.chown(temp_path, stat_uid if stat_uid >= 0 else -1, stat_gid if stat_gid >= 0 else -1)
    except Exception:
        pass
    os.replace(temp_path, target_path)


def _atomic_write_text_direct(path: str, content: str) -> None:
    target_path = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    target_dir = os.path.dirname(target_path)
    os.makedirs(target_dir, exist_ok=True)

    stat_uid, stat_gid, stat_mode = _resolve_atomic_write_owner_and_mode(target_path)

    with tempfile.NamedTemporaryFile(
        mode="w",
        encoding="utf-8",
        prefix=".freedeck_",
        suffix=".tmp",
        dir=target_dir,
        delete=False,
    ) as fp:
        fp.write(content)
        fp.flush()
        os.fsync(fp.fileno())
        try:
            os.fchmod(fp.fileno(), stat_mode)
        except Exception:
            pass
        temp_path = fp.name
    try:
        if stat_uid >= 0 or stat_gid >= 0:
            os.chown(temp_path, stat_uid if stat_uid >= 0 else -1, stat_gid if stat_gid >= 0 else -1)
    except Exception:
        pass
    os.replace(temp_path, target_path)


def _verify_written_file(path: str, *, expected_uid: int, expected_gid: int, expected_mode: int) -> None:
    st = os.stat(path)
    actual_mode = int(st.st_mode) & 0o777
    if expected_uid >= 0 and int(st.st_uid) != expected_uid:
        raise RuntimeError(f"写入后属主异常: uid={st.st_uid}, expected={expected_uid}")
    if expected_gid >= 0 and int(st.st_gid) != expected_gid:
        raise RuntimeError(f"写入后属组异常: gid={st.st_gid}, expected={expected_gid}")
    if actual_mode != (int(expected_mode) & 0o777):
        raise RuntimeError(f"写入后权限异常: mode={oct(actual_mode)}, expected={oct(expected_mode & 0o777)}")


def _atomic_write_via_deck_helper(path: str, data: bytes) -> None:
    target_path = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    if not target_path:
        raise RuntimeError("目标路径为空")

    user_name, user_uid, user_gid, user_home = _steam_user_identity()
    if os.geteuid() != 0:
        stat_uid, stat_gid, _ = _resolve_atomic_write_owner_and_mode(target_path)
        current_uid = int(os.geteuid())
        current_gid = int(os.getegid())
        if stat_uid in {-1, current_uid} and stat_gid in {-1, current_gid}:
            _atomic_write_bytes_direct(target_path, data)
            return
        raise RuntimeError("Steam 配置写入要求 Freedeck 以 root 权限运行，以避免写坏 shortcuts/config")

    helper_script = _helper_script_path()
    if not os.path.isfile(helper_script):
        raise RuntimeError(f"未找到宿主写入 helper: {helper_script}")

    _, _, stat_mode = _resolve_atomic_write_owner_and_mode(target_path)
    python_bin = shutil.which("python3") or sys.executable or "/usr/bin/python3"
    env_bin = shutil.which("env") or "/usr/bin/env"
    sudo_bin = shutil.which("sudo") or "/usr/bin/sudo"
    if not python_bin or not os.path.isfile(python_bin):
        raise RuntimeError("未找到 python3，无法写入 Steam 配置")
    if not sudo_bin or not os.path.isfile(sudo_bin):
        raise RuntimeError("未找到 sudo，无法写入 Steam 配置")
    if not env_bin or not os.path.isfile(env_bin):
        raise RuntimeError("未找到 env，无法写入 Steam 配置")

    command = [
        sudo_bin,
        "-u",
        user_name,
        env_bin,
        f"HOME={user_home}",
        f"USER={user_name}",
        f"LOGNAME={user_name}",
        "PATH=/usr/local/bin:/usr/bin:/bin",
        python_bin,
        helper_script,
        "write",
        target_path,
        format(stat_mode & 0o777, "o"),
    ]
    completed = subprocess.run(
        command,
        input=data,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
        timeout=20.0,
        start_new_session=True,
    )
    if int(completed.returncode or 0) != 0:
        stdout = completed.stdout.decode("utf-8", errors="ignore").strip()
        stderr = completed.stderr.decode("utf-8", errors="ignore").strip()
        detail = stderr or stdout or "unknown error"
        raise RuntimeError(f"deck helper 写入失败: {detail}")

    _verify_written_file(target_path, expected_uid=user_uid, expected_gid=user_gid, expected_mode=stat_mode)


def _atomic_write_bytes(path: str, data: bytes) -> None:
    if _is_steam_managed_path(path):
        _atomic_write_via_deck_helper(path, data)
        return
    _atomic_write_bytes_direct(path, data)


def _atomic_write_text(path: str, content: str) -> None:
    payload = str(content or "").encode("utf-8")
    if _is_steam_managed_path(path):
        _atomic_write_via_deck_helper(path, payload)
        return
    _atomic_write_text_direct(path, str(content or ""))


def _save_shortcuts_vdf(path: str, payload: Dict[str, Any]) -> None:
    if vdf is None:
        raise RuntimeError("vdf module unavailable")
    encoded = vdf.binary_dumps(payload)
    _atomic_write_bytes(path, encoded)
    if _is_steam_managed_path(path):
        _load_shortcuts_vdf(path, strict=True)


def _generate_non_steam_app_id(app_name: str, exe_path: str) -> int:
    key = f"{exe_path}{app_name}"
    crc = binascii.crc32(key.encode("utf-8")) & 0xFFFFFFFF
    unsigned = crc | 0x80000000
    return struct.unpack("i", struct.pack("I", unsigned))[0]


def _upsert_shortcut_sync(
    *,
    game_id: str,
    display_name: str,
    exe_path: str,
    launch_options: str,
) -> Dict[str, Any]:
    if vdf is None:
        return {"ok": False, "message": "vdf 模块不可用，无法写入 Steam shortcuts.vdf"}

    exe_real = os.path.realpath(os.path.expanduser(str(exe_path or "").strip()))
    if not os.path.isfile(exe_real):
        return {"ok": False, "message": "可执行文件不存在", "exe_path": exe_real}

    steam_root = _find_steam_root()
    if not steam_root:
        return {"ok": False, "message": "未找到 Steam 安装目录"}

    user_id = _detect_active_user(steam_root)
    if not user_id:
        return {"ok": False, "message": "未找到已登录 Steam 用户"}

    shortcuts_file = _shortcuts_path(steam_root, user_id)
    try:
        with _exclusive_file_lock(shortcuts_file):
            payload = _load_shortcuts_vdf(shortcuts_file, strict=True)
            shortcuts = payload.setdefault("shortcuts", {})
            if not isinstance(shortcuts, dict):
                shortcuts = {}
                payload["shortcuts"] = shortcuts

            launch_key = str(launch_options or "").strip()
            expected_token = _extract_tianyi_launch_token(launch_key)
            if not expected_token:
                expected_token = _derive_tianyi_launch_token(game_id)
            target_idx: Optional[str] = None
            target_entry: Optional[Dict[str, Any]] = None
            for idx, item in shortcuts.items():
                if not isinstance(item, dict):
                    continue
                current_token = _extract_tianyi_token_from_shortcut(item)
                if expected_token and current_token == expected_token:
                    target_idx = str(idx)
                    target_entry = item
                    break

            action = "created"
            if target_entry is None:
                numeric = []
                for key in shortcuts.keys():
                    try:
                        numeric.append(int(str(key)))
                    except Exception:
                        continue
                target_idx = str((max(numeric) + 1) if numeric else 0)
                target_entry = {}
                shortcuts[target_idx] = target_entry
            else:
                action = "updated"

            app_id = _safe_int(target_entry.get("appid"), 0)
            if app_id == 0:
                app_id = _generate_non_steam_app_id(display_name, exe_real)
            app_id_unsigned = int(app_id) & 0xFFFFFFFF

            quoted_exe = f'"{exe_real}"'
            quoted_start = f'"{os.path.dirname(exe_real)}"'
            expected_devkit = _tianyi_devkit_game_id(expected_token)

            existing_launch_options = str(target_entry.get("LaunchOptions", "") or "").strip()
            existing_launch_options = _strip_tianyi_launch_token(existing_launch_options)
            incoming_launch_options = _strip_tianyi_launch_token(launch_key)
            effective_launch_options = incoming_launch_options if incoming_launch_options else existing_launch_options

            desired_entry = {
                "appid": int(app_id),
                "AppName": str(display_name or Path(exe_real).stem or "Freedeck Game"),
                "exe": quoted_exe,
                "StartDir": quoted_start,
                "icon": str(target_entry.get("icon", "") or ""),
                "ShortcutPath": str(target_entry.get("ShortcutPath", "") or ""),
                "LaunchOptions": effective_launch_options,
                "IsHidden": 0,
                "AllowDesktopConfig": 1,
                "OpenVR": 0,
                "Devkit": 0,
                "DevkitGameID": expected_devkit,
                "DevkitOverrideAppID": "0",
                "LastPlayTime": 0,
                "FlatpakAppID": "",
                "tags": {"0": "Freedeck", "1": "Tianyi"},
            }
            shortcut_changed = action == "created"
            if not shortcut_changed:
                for key, value in desired_entry.items():
                    if target_entry.get(key) != value:
                        shortcut_changed = True
                        break

            if shortcut_changed:
                target_entry.update(desired_entry)
                _save_shortcuts_vdf(shortcuts_file, payload)
            else:
                action = "unchanged"
    except Exception as exc:
        return {"ok": False, "message": f"写入 shortcuts.vdf 失败: {exc}", "shortcut_path": shortcuts_file}

    return {
        "ok": True,
        "action": action,
        "changed": bool(shortcut_changed),
        "needs_restart": bool(shortcut_changed),
        "steam_root": steam_root,
        "user_id": user_id,
        "shortcut_path": shortcuts_file,
        "exe_path": exe_real,
        "appid": int(app_id),
        "appid_unsigned": int(app_id_unsigned),
        "launch_options": launch_key,
    }


def _set_proton_mapping_sync(*, steam_root: str, app_id: int, compat_tool: str) -> Dict[str, Any]:
    config_path = _config_vdf_path(steam_root)
    if not os.path.isfile(config_path):
        return {"ok": False, "message": f"config.vdf 不存在: {config_path}"}

    app_id_unsigned = int(app_id) & 0xFFFFFFFF
    app_id_str = str(app_id_unsigned)
    tool_name = str(compat_tool or "").strip()
    if not tool_name:
        return {"ok": False, "message": "compat_tool 为空"}

    try:
        with _exclusive_file_lock(config_path):
            with open(config_path, "r", encoding="utf-8", errors="ignore") as fp:
                content = fp.read()

            marker = '"CompatToolMapping"'
            marker_pos = content.find(marker)
            if marker_pos < 0:
                return {"ok": False, "message": "config.vdf 中缺少 CompatToolMapping"}

            brace_pos = content.find("{", marker_pos)
            if brace_pos < 0:
                return {"ok": False, "message": "CompatToolMapping 结构异常"}

            compat_entry = (
                f'\n\t\t\t\t\t"{app_id_str}"\n'
                f"\t\t\t\t\t{{\n"
                f'\t\t\t\t\t\t"name"\t\t"{tool_name}"\n'
                f'\t\t\t\t\t\t"config"\t\t""\n'
                f'\t\t\t\t\t\t"priority"\t\t"250"\n'
                f"\t\t\t\t\t}}"
            )

            entry_pattern = re.compile(rf'\s*"{app_id_str}"\s*\{{[^}}]*\}}', re.DOTALL)
            if entry_pattern.search(content):
                updated = entry_pattern.sub(compat_entry, content, count=1)
            else:
                updated = content[: brace_pos + 1] + compat_entry + content[brace_pos + 1 :]

            if updated == content:
                return {"ok": True, "changed": False, "message": "Proton 映射保持不变"}

            _atomic_write_text(config_path, updated)
    except Exception as exc:
        return {"ok": False, "changed": False, "message": f"写入 config.vdf 失败: {exc}"}

    return {"ok": True, "changed": True, "message": f"已设置 Proton: {tool_name}"}


def _get_proton_mapping_sync(*, steam_root: str, app_id: int) -> Dict[str, Any]:
    config_path = _config_vdf_path(steam_root)
    if not os.path.isfile(config_path):
        return {"ok": False, "message": f"config.vdf 不存在: {config_path}", "compat_tool": ""}

    app_id_unsigned = int(app_id) & 0xFFFFFFFF
    app_id_str = str(app_id_unsigned)

    try:
        with open(config_path, "r", encoding="utf-8", errors="ignore") as fp:
            content = fp.read()
    except Exception as exc:
        return {"ok": False, "message": f"读取 config.vdf 失败: {exc}", "compat_tool": ""}

    pattern = re.compile(
        rf'"{re.escape(app_id_str)}"\s*\{{.*?"name"\s*"\s*([^"\r\n]+)"',
        re.DOTALL,
    )
    matched = pattern.search(content)
    compat_tool = str(matched.group(1) or "").strip() if matched else ""
    return {
        "ok": True,
        "message": "已读取 CompatToolMapping" if compat_tool else "CompatToolMapping 不存在",
        "compat_tool": compat_tool,
    }


def _remove_proton_mapping_sync(*, steam_root: str, app_id: int) -> Dict[str, Any]:
    """Remove compat tool mapping for shortcut app id."""
    config_path = _config_vdf_path(steam_root)
    if not os.path.isfile(config_path):
        return {"ok": False, "removed": False, "changed": False, "message": f"config.vdf 不存在: {config_path}"}

    app_id_unsigned = int(app_id) & 0xFFFFFFFF
    app_id_str = str(app_id_unsigned)

    try:
        with _exclusive_file_lock(config_path):
            with open(config_path, "r", encoding="utf-8", errors="ignore") as fp:
                content = fp.read()

            marker = '"CompatToolMapping"'
            marker_pos = content.find(marker)
            if marker_pos < 0:
                return {"ok": True, "removed": False, "changed": False, "message": "config.vdf 中缺少 CompatToolMapping"}

            entry_pattern = re.compile(rf'\s*"{re.escape(app_id_str)}"\s*\{{[^}}]*\}}', re.DOTALL)
            updated, replaced = entry_pattern.subn("", content, count=1)
            if replaced <= 0:
                return {"ok": True, "removed": False, "changed": False, "message": "Proton 映射不存在"}

            _atomic_write_text(config_path, updated)
    except Exception as exc:
        return {"ok": False, "removed": False, "changed": False, "message": f"写入 config.vdf 失败: {exc}"}

    return {"ok": True, "removed": True, "changed": True, "message": "已删除 Proton 映射"}


def _remove_grid_assets_sync(*, steam_root: str, user_id: str, app_id: int) -> Dict[str, Any]:
    """Remove Steam grid assets for shortcut app id."""
    app_id_unsigned = int(app_id) & 0xFFFFFFFF
    grid_dir = _grid_dir(steam_root, user_id)
    bases = [
        (os.path.join(grid_dir, f"{app_id_unsigned}"), [".jpg", ".png"]),
        (os.path.join(grid_dir, f"{app_id_unsigned}p"), [".jpg", ".png"]),
        (os.path.join(grid_dir, f"{app_id_unsigned}_hero"), [".jpg", ".png"]),
        (os.path.join(grid_dir, f"{app_id_unsigned}_logo"), [".png", ".jpg"]),
        (os.path.join(grid_dir, f"{app_id_unsigned}_icon"), [".jpg", ".png"]),
    ]
    targets: List[str] = []
    for base, exts in bases:
        for ext in exts:
            targets.append(f"{base}{ext}")
    removed: List[str] = []
    failed: List[str] = []
    for path in targets:
        if not os.path.isfile(path):
            continue
        try:
            os.remove(path)
            removed.append(path)
        except Exception:
            failed.append(path)
    return {
        "ok": len(failed) == 0,
        "removed_count": len(removed),
        "removed": removed,
        "failed": failed,
    }


def _remove_compatdata_prefix_sync(*, steam_root: str, app_id: int) -> Dict[str, Any]:
    """Remove Steam compatdata prefix for shortcut app id."""
    compat_root = os.path.realpath(os.path.join(str(steam_root or "").strip(), "steamapps", "compatdata"))
    if not compat_root or not os.path.isdir(compat_root):
        return {"ok": False, "removed": False, "message": f"compatdata 目录不存在: {compat_root}"}

    app_id_unsigned = int(app_id) & 0xFFFFFFFF
    if app_id_unsigned <= 0:
        return {"ok": False, "removed": False, "message": "appid 无效"}

    target = os.path.realpath(os.path.join(compat_root, str(app_id_unsigned)))
    if target != compat_root and not target.startswith(compat_root + os.sep):
        return {"ok": False, "removed": False, "message": "compatdata 路径不安全"}
    if not os.path.lexists(target):
        return {"ok": True, "removed": False, "path": target, "message": "Proton 前缀不存在"}

    try:
        if os.path.islink(target) or os.path.isfile(target):
            os.remove(target)
        else:
            shutil.rmtree(target, ignore_errors=False)
    except Exception as exc:
        return {"ok": False, "removed": False, "path": target, "message": f"删除 Proton 前缀失败: {exc}"}

    return {"ok": True, "removed": True, "path": target, "message": "已删除 Proton 前缀"}


def _reindex_shortcuts(shortcuts: Dict[str, Any]) -> Dict[str, Any]:
    """Rebuild numeric shortcut indexes after deletions."""
    rows: List[Tuple[int, Dict[str, Any]]] = []
    for key, value in shortcuts.items():
        if not isinstance(value, dict):
            continue
        try:
            idx = int(str(key))
        except Exception:
            idx = 10**9
        rows.append((idx, value))
    rows.sort(key=lambda item: item[0])
    rebuilt: Dict[str, Any] = {}
    for idx, (_, item) in enumerate(rows):
        rebuilt[str(idx)] = item
    return rebuilt


def _remove_tianyi_shortcut_sync(*, game_id: str) -> Dict[str, Any]:
    """Remove Freedeck shortcut entry from shortcuts.vdf by game_id."""
    if vdf is None:
        return {"ok": False, "message": "vdf 模块不可用，无法写入 Steam shortcuts.vdf", "removed": False}

    expected_token = _derive_tianyi_launch_token(game_id)
    expected_launch_options = _tianyi_devkit_game_id(expected_token) or f"freedeck:tianyi:{expected_token}"

    steam_root = _find_steam_root()
    if not steam_root:
        return {"ok": False, "message": "未找到 Steam 安装目录", "removed": False}

    user_id = _detect_active_user(steam_root)
    if not user_id:
        return {"ok": False, "message": "未找到已登录 Steam 用户", "removed": False}

    shortcuts_file = _shortcuts_path(steam_root, user_id)
    try:
        with _exclusive_file_lock(shortcuts_file):
            payload = _load_shortcuts_vdf(shortcuts_file, strict=True)
            shortcuts = payload.setdefault("shortcuts", {})
            if not isinstance(shortcuts, dict):
                shortcuts = {}
                payload["shortcuts"] = shortcuts

            removed_items: List[Dict[str, Any]] = []
            remove_keys: List[str] = []
            for idx, item in shortcuts.items():
                if not isinstance(item, dict):
                    continue
                token = _extract_tianyi_token_from_shortcut(item)
                if token == expected_token:
                    remove_keys.append(str(idx))
                    removed_items.append(dict(item))

            if not remove_keys:
                return {
                    "ok": True,
                    "removed": False,
                    "message": "未找到对应 Freedeck 快捷方式",
                    "steam_root": steam_root,
                    "user_id": user_id,
                    "shortcut_path": shortcuts_file,
                    "launch_options": expected_launch_options,
                }

            for key in remove_keys:
                shortcuts.pop(key, None)
            payload["shortcuts"] = _reindex_shortcuts(shortcuts)
            _save_shortcuts_vdf(shortcuts_file, payload)
    except Exception as exc:
        return {"ok": False, "removed": False, "message": f"写入 shortcuts.vdf 失败: {exc}", "shortcut_path": shortcuts_file}

    app_id = 0
    app_id_unsigned = 0
    if removed_items:
        app_id = _safe_int(removed_items[0].get("appid"), 0)
        app_id_unsigned = int(app_id) & 0xFFFFFFFF if app_id else 0

    return {
        "ok": True,
        "removed": True,
        "message": f"已删除 {len(remove_keys)} 个快捷方式",
        "steam_root": steam_root,
        "user_id": user_id,
        "shortcut_path": shortcuts_file,
        "launch_options": expected_launch_options,
        "appid": int(app_id),
        "appid_unsigned": int(app_id_unsigned),
        "removed_count": len(remove_keys),
    }


def _infer_image_ext(url: str, content_type: str) -> str:
    ctype = str(content_type or "").split(";", 1)[0].strip().lower()
    if ctype == "image/png":
        return ".png"
    if ctype in {"image/jpeg", "image/jpg"}:
        return ".jpg"

    lowered = str(url or "").strip().lower().split("?", 1)[0].split("#", 1)[0]
    if lowered.endswith(".png"):
        return ".png"
    if lowered.endswith(".jpg") or lowered.endswith(".jpeg"):
        return ".jpg"
    return ""


async def _fetch_image_bytes(
    session: aiohttp.ClientSession,
    url: str,
) -> tuple[int, bytes, str]:
    source = str(url or "").strip()
    if not source:
        return 0, b"", ""
    try:
        async with session.get(source, ssl=False) as resp:
            status = int(resp.status)
            content_type = str(resp.headers.get("Content-Type", "") or "")
            if status < 200 or status >= 300:
                return status, b"", content_type
            data = await resp.read()
            return status, data or b"", content_type
    except Exception:
        return 0, b"", ""


def _remove_variants_sync(base_path: str, exts: List[str]) -> List[str]:
    base = str(base_path or "").strip()
    if not base:
        return []
    removed: List[str] = []
    for ext in exts:
        path = f"{base}{ext}"
        try:
            if os.path.isfile(path):
                os.remove(path)
                removed.append(path)
        except Exception:
            continue
    return removed


def _write_bytes_if_changed_sync(path: str, data: bytes) -> Dict[str, Any]:
    target = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    if not target:
        return {"ok": False, "path": "", "changed": False}

    try:
        if os.path.isfile(target):
            try:
                with open(target, "rb") as fp:
                    if fp.read() == data:
                        return {"ok": True, "path": target, "changed": False}
            except Exception:
                pass
        _atomic_write_bytes(target, data)
        return {"ok": True, "path": target, "changed": True}
    except Exception:
        return {"ok": False, "path": target, "changed": False}


async def _download_image_to_base(
    *,
    session: aiohttp.ClientSession,
    base_path: str,
    urls: List[str],
    allowed_exts: List[str],
    download_cache: Optional[Dict[str, Tuple[bytes, str]]] = None,
) -> Dict[str, Any]:
    """Download first available URL and write to base_path + inferred ext.

    Returns the resolved file path plus whether the local asset changed.
    """
    target_base = str(base_path or "").strip()
    if not target_base:
        return {"path": "", "changed": False}

    for item in urls:
        url = str(item or "").strip()
        if not url:
            continue
        cache_key = str(url or "").strip()
        cached = download_cache.get(cache_key) if isinstance(download_cache, dict) else None
        if cached is not None:
            data, ext = cached
        else:
            status, data, content_type = await _fetch_image_bytes(session, url)
            if status and (status < 200 or status >= 300):
                continue
            if not data:
                continue
            ext = _infer_image_ext(url, content_type)
            if not ext:
                continue
            if isinstance(download_cache, dict):
                download_cache[cache_key] = (data, ext)
        if ext not in allowed_exts:
            continue
        target = f"{target_base}{ext}"
        try:
            write_result = await asyncio.to_thread(_write_bytes_if_changed_sync, target, data)
            if not bool(write_result.get("ok")):
                continue
            cleanup = [value for value in allowed_exts if value != ext]
            removed = await asyncio.to_thread(_remove_variants_sync, target_base, cleanup)
            return {
                "path": str(write_result.get("path", "") or ""),
                "changed": bool(write_result.get("changed")) or bool(removed),
            }
        except Exception:
            continue
    return {"path": "", "changed": False}


def _copy_file_sync(source_path: str, target_path: str) -> Dict[str, Any]:
    try:
        source = os.path.realpath(os.path.expanduser(str(source_path or "").strip()))
        target = os.path.realpath(os.path.expanduser(str(target_path or "").strip()))
        if not source or not target or not os.path.isfile(source):
            return {"ok": False, "path": "", "changed": False}
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(source, "rb") as src:
            data = src.read()
        return _write_bytes_if_changed_sync(target, data)
    except Exception:
        return {"ok": False, "path": "", "changed": False}


async def _apply_grid_assets(
    *,
    steam_root: str,
    user_id: str,
    app_id: int,
    landscape_urls: List[str],
    portrait_urls: List[str],
    hero_urls: List[str],
    logo_urls: List[str],
    icon_urls: List[str],
) -> Dict[str, Any]:
    grid_dir = _grid_dir(steam_root, user_id)
    grid_dir = await asyncio.to_thread(_prepare_runtime_owned_dir, grid_dir, mode=0o775)
    if not grid_dir:
        return {"ok": False, "status": {}, "written": {}, "changed": False, "message": "Steam grid 目录不可写"}

    app_id_unsigned = int(app_id) & 0xFFFFFFFF
    bases = {
        "landscape": os.path.join(grid_dir, f"{app_id_unsigned}"),
        "portrait": os.path.join(grid_dir, f"{app_id_unsigned}p"),
        "hero": os.path.join(grid_dir, f"{app_id_unsigned}_hero"),
        "logo": os.path.join(grid_dir, f"{app_id_unsigned}_logo"),
        "icon": os.path.join(grid_dir, f"{app_id_unsigned}_icon"),
    }

    allowed_exts = {
        "landscape": [".jpg", ".png"],
        "portrait": [".jpg", ".png"],
        "hero": [".jpg", ".png"],
        "logo": [".png", ".jpg"],
        "icon": [".jpg", ".png"],
    }

    status: Dict[str, bool] = {"landscape": False, "portrait": False, "hero": False, "logo": False, "icon": False}
    written: Dict[str, str] = {"landscape": "", "portrait": "", "hero": "", "logo": "", "icon": ""}
    changed = False
    candidates = {
        "landscape": list(landscape_urls or []),
        "portrait": list(portrait_urls or []),
        "hero": list(hero_urls or []),
        "logo": list(logo_urls or []),
        "icon": list(icon_urls or []),
    }

    if not any(bool(urls) for urls in candidates.values()):
        return {"ok": True, "status": status, "written": written, "changed": False, "message": "无可用封面 URL"}

    timeout = aiohttp.ClientTimeout(total=14)
    headers = {"User-Agent": "Mozilla/5.0 (Freedeck/1.0; +https://cloud.189.cn)"}
    download_cache: Dict[str, Tuple[bytes, str]] = {}
    async with aiohttp.ClientSession(timeout=timeout, headers=headers) as session:
        for key, urls in candidates.items():
            if not urls:
                continue
            saved = await _download_image_to_base(
                session=session,
                base_path=bases[key],
                urls=urls,
                allowed_exts=allowed_exts[key],
                download_cache=download_cache,
            )
            saved_path = str(saved.get("path", "") or "")
            if saved_path:
                status[key] = True
                written[key] = saved_path
                changed = changed or bool(saved.get("changed"))

    # Fallback: no portrait -> reuse landscape, then hero.
    if not status.get("portrait"):
        source = written.get("landscape") or written.get("hero")
        if source:
            ext = os.path.splitext(source)[1] or ".jpg"
            if ext not in allowed_exts["portrait"]:
                ext = ".jpg"
            target = f"{bases['portrait']}{ext}"
            reused = await asyncio.to_thread(_copy_file_sync, source, target)
            reused_path = str(reused.get("path", "") or "")
            if reused_path:
                removed = await asyncio.to_thread(
                    _remove_variants_sync,
                    bases["portrait"],
                    [value for value in allowed_exts["portrait"] if value != ext],
                )
                status["portrait"] = True
                written["portrait"] = reused_path
                changed = changed or bool(reused.get("changed")) or bool(removed)

    # Fallback: no landscape -> reuse portrait.
    if not status.get("landscape") and status.get("portrait"):
        source = written.get("portrait")
        if source:
            ext = os.path.splitext(source)[1] or ".jpg"
            if ext not in allowed_exts["landscape"]:
                ext = ".jpg"
            target = f"{bases['landscape']}{ext}"
            reused = await asyncio.to_thread(_copy_file_sync, source, target)
            reused_path = str(reused.get("path", "") or "")
            if reused_path:
                removed = await asyncio.to_thread(
                    _remove_variants_sync,
                    bases["landscape"],
                    [value for value in allowed_exts["landscape"] if value != ext],
                )
                status["landscape"] = True
                written["landscape"] = reused_path
                changed = changed or bool(reused.get("changed")) or bool(removed)

    # Fallback: no hero -> reuse landscape.
    if not status.get("hero") and status.get("landscape"):
        source = written.get("landscape")
        if source:
            ext = os.path.splitext(source)[1] or ".jpg"
            if ext not in allowed_exts["hero"]:
                ext = ".jpg"
            target = f"{bases['hero']}{ext}"
            reused = await asyncio.to_thread(_copy_file_sync, source, target)
            reused_path = str(reused.get("path", "") or "")
            if reused_path:
                removed = await asyncio.to_thread(
                    _remove_variants_sync,
                    bases["hero"],
                    [value for value in allowed_exts["hero"] if value != ext],
                )
                status["hero"] = True
                written["hero"] = reused_path
                changed = changed or bool(reused.get("changed")) or bool(removed)

    # Fallback: no dedicated icon -> reuse portrait, then landscape.
    if not status.get("icon"):
        source = written.get("portrait") or written.get("landscape")
        if source:
            ext = os.path.splitext(source)[1] or ".jpg"
            if ext not in allowed_exts["icon"]:
                ext = ".jpg"
            target = f"{bases['icon']}{ext}"
            reused = await asyncio.to_thread(_copy_file_sync, source, target)
            reused_path = str(reused.get("path", "") or "")
            if reused_path:
                removed = await asyncio.to_thread(
                    _remove_variants_sync,
                    bases["icon"],
                    [value for value in allowed_exts["icon"] if value != ext],
                )
                status["icon"] = True
                written["icon"] = reused_path
                changed = changed or bool(reused.get("changed")) or bool(removed)

    # If this refresh resolved any artwork, remove stale leftovers for types that
    # still have no valid replacement so Steam does not keep showing old mismatched assets.
    if any(status.values()):
        for key, ok in status.items():
            if ok:
                continue
            removed = await asyncio.to_thread(_remove_variants_sync, bases[key], allowed_exts[key])
            changed = changed or bool(removed)

    return {"ok": True, "status": status, "written": written, "changed": changed}


def _default_landscape_cover(app_id: int) -> str:
    app = int(app_id or 0)
    if app <= 0:
        return ""
    return f"https://shared.steamstatic.com/store_item_assets/steam/apps/{app}/header.jpg"


def _default_landscape_cover_fallback(app_id: int) -> str:
    app = int(app_id or 0)
    if app <= 0:
        return ""
    return f"https://shared.steamstatic.com/store_item_assets/steam/apps/{app}/capsule_616x353.jpg"


def _default_portrait_cover(app_id: int) -> str:
    app = int(app_id or 0)
    if app <= 0:
        return ""
    return f"https://shared.steamstatic.com/store_item_assets/steam/apps/{app}/library_600x900_2x.jpg"


def _default_hero_cover(app_id: int) -> str:
    app = int(app_id or 0)
    if app <= 0:
        return ""
    return f"https://shared.steamstatic.com/store_item_assets/steam/apps/{app}/library_hero.jpg"


def _default_logo_cover(app_id: int) -> str:
    app = int(app_id or 0)
    if app <= 0:
        return ""
    return f"https://shared.steamstatic.com/store_item_assets/steam/apps/{app}/logo.png"



def _derive_tianyi_launch_token(game_id: str) -> str:
    """Derive Freedeck launch token for matching shortcuts."""
    token = re.sub(r"[^a-zA-Z0-9._-]+", "_", str(game_id or "")).strip("_")
    return token or "game"

_TIANYI_LAUNCH_TOKEN_RE = re.compile(r"freedeck:tianyi:(?P<token>[A-Za-z0-9._-]+)")


def _extract_tianyi_launch_token(launch_options: str) -> str:
    """Extract Freedeck launch token from Steam LaunchOptions (allow prefix/wrappers)."""
    text = str(launch_options or "").strip()
    if not text:
        return ""
    match = _TIANYI_LAUNCH_TOKEN_RE.search(text)
    if not match:
        return ""
    return str(match.group("token") or "").strip()


def _tianyi_devkit_game_id(token: str) -> str:
    """Encode token into a Steam shortcut field that does NOT affect process args."""
    value = str(token or "").strip()
    if not value:
        return ""
    return f"freedeck:tianyi:{value}"


def _strip_tianyi_launch_token(text: str) -> str:
    """Remove internal Freedeck token from launch options (keep other user args)."""
    raw = str(text or "").strip()
    if not raw:
        return ""
    cleaned = _TIANYI_LAUNCH_TOKEN_RE.sub("", raw)
    return " ".join(cleaned.split()).strip()


def _extract_tianyi_token_from_shortcut(item: Any) -> str:
    """Extract token from shortcut entry.

    Prefer DevkitGameID (new) and fall back to LaunchOptions (legacy).
    """
    if not isinstance(item, dict):
        return ""
    devkit = _extract_tianyi_launch_token(str(item.get("DevkitGameID", "") or ""))
    if devkit:
        return devkit
    launch = _extract_tianyi_launch_token(str(item.get("LaunchOptions", "") or ""))
    from live_steam import lookup
    return launch or lookup(item)


def list_tianyi_shortcuts_sync() -> Dict[str, Any]:
    """List Freedeck Tianyi shortcuts in one pass for fast appid mapping."""
    steam_root = _find_steam_root()
    if not steam_root:
        return {"ok": False, "message": "未找到 Steam 安装目录", "rows": [], "by_token": {}, "by_appid": {}}

    user_id = _detect_active_user(steam_root)
    if not user_id:
        return {"ok": False, "message": "未找到已登录 Steam 用户", "rows": [], "by_token": {}, "by_appid": {}}

    shortcuts_file = _shortcuts_path(steam_root, user_id)
    try:
        payload = _load_shortcuts_vdf(shortcuts_file, strict=True)
    except Exception as exc:
        return {
            "ok": False,
            "changed": False,
            "message": str(exc),
            "steam_root": steam_root,
            "user_id": user_id,
            "shortcut_path": shortcuts_file,
            "migrated": 0,
            "cleaned": 0,
        }
    shortcuts = payload.get("shortcuts") if isinstance(payload, dict) else {}
    if not isinstance(shortcuts, dict):
        shortcuts = {}

    rows: List[Dict[str, Any]] = []
    by_token: Dict[str, Dict[str, Any]] = {}
    by_appid: Dict[str, Dict[str, Any]] = {}

    for _, item in shortcuts.items():
        if not isinstance(item, dict):
            continue

        token = _extract_tianyi_token_from_shortcut(item)
        if not token:
            continue

        launch_options = str(item.get("LaunchOptions", "") or "").strip()
        devkit_game_id = str(item.get("DevkitGameID", "") or "").strip()
        app_id = _safe_int(item.get("appid"), 0)
        app_id_unsigned = int(app_id) & 0xFFFFFFFF if app_id else 0
        row = {
            "token": token,
            "launch_options": launch_options,
            "devkit_game_id": devkit_game_id,
            "appid": int(app_id),
            "appid_unsigned": int(app_id_unsigned),
            "app_name": str(item.get("AppName", "") or "").strip(),
        }
        rows.append(row)
        by_token[token] = row
        if app_id_unsigned > 0:
            by_appid[str(app_id_unsigned)] = row

    return {
        "ok": True,
        "message": "",
        "steam_root": steam_root,
        "user_id": user_id,
        "shortcut_path": shortcuts_file,
        "rows": rows,
        "by_token": by_token,
        "by_appid": by_appid,
    }


def migrate_tianyi_shortcut_tokens_sync() -> Dict[str, Any]:
    """Migrate legacy Freedeck launch tokens from LaunchOptions to DevkitGameID.

    Older versions stored `freedeck:tianyi:<token>` in LaunchOptions which could be passed to the game as an argument,
    causing some titles to fail to launch. The token is now stored in DevkitGameID so Steam launch arguments stay clean.
    """
    steam_root = _find_steam_root()
    if not steam_root:
        return {"ok": False, "changed": False, "message": "未找到 Steam 安装目录", "migrated": 0, "cleaned": 0}

    user_id = _detect_active_user(steam_root)
    if not user_id:
        return {"ok": False, "changed": False, "message": "未找到已登录 Steam 用户", "migrated": 0, "cleaned": 0}

    shortcuts_file = _shortcuts_path(steam_root, user_id)
    migrated = 0
    cleaned = 0
    try:
        with _exclusive_file_lock(shortcuts_file):
            payload = _load_shortcuts_vdf(shortcuts_file, strict=True)
            shortcuts = payload.get("shortcuts") if isinstance(payload, dict) else {}
            if not isinstance(shortcuts, dict) or not shortcuts:
                return {
                    "ok": True,
                    "changed": False,
                    "message": "无需迁移（shortcuts 为空）",
                    "steam_root": steam_root,
                    "user_id": user_id,
                    "shortcut_path": shortcuts_file,
                    "migrated": 0,
                    "cleaned": 0,
                }

            changed = False
            migrated = 0
            cleaned = 0
            for item in shortcuts.values():
                if not isinstance(item, dict):
                    continue
                launch_options = str(item.get("LaunchOptions", "") or "").strip()
                devkit_game_id = str(item.get("DevkitGameID", "") or "").strip()
                token_in_launch = _extract_tianyi_launch_token(launch_options)
                token_in_devkit = _extract_tianyi_launch_token(devkit_game_id)
                token = token_in_devkit or token_in_launch
                if not token:
                    continue

                if token_in_launch:
                    next_launch = _strip_tianyi_launch_token(launch_options)
                    if next_launch != launch_options:
                        item["LaunchOptions"] = next_launch
                        cleaned += 1
                        changed = True
                    if not token_in_devkit:
                        item["DevkitGameID"] = _tianyi_devkit_game_id(token)
                        migrated += 1
                        changed = True

            if not changed:
                return {
                    "ok": True,
                    "changed": False,
                    "message": "无需迁移（已是新格式）",
                    "steam_root": steam_root,
                    "user_id": user_id,
                    "shortcut_path": shortcuts_file,
                    "migrated": 0,
                    "cleaned": 0,
                }

            _save_shortcuts_vdf(shortcuts_file, payload)
    except Exception as exc:
        return {
            "ok": False,
            "changed": False,
            "message": f"写入 shortcuts.vdf 失败: {exc}",
            "steam_root": steam_root,
            "user_id": user_id,
            "shortcut_path": shortcuts_file,
            "migrated": migrated,
            "cleaned": cleaned,
        }

    return {
        "ok": True,
        "changed": True,
        "message": "已迁移 LaunchOptions token",
        "steam_root": steam_root,
        "user_id": user_id,
        "shortcut_path": shortcuts_file,
        "migrated": migrated,
        "cleaned": cleaned,
    }


def resolve_tianyi_shortcut_sync(*, game_id: str) -> Dict[str, Any]:
    """Resolve Freedeck shortcut metadata by game_id."""
    expected_token = _derive_tianyi_launch_token(game_id)
    expected_launch_options = _tianyi_devkit_game_id(expected_token) or f"freedeck:tianyi:{expected_token}"

    steam_root = _find_steam_root()
    if not steam_root:
        return {"ok": False, "message": "未找到 Steam 安装目录"}

    user_id = _detect_active_user(steam_root)
    if not user_id:
        return {"ok": False, "message": "未找到已登录 Steam 用户", "steam_root": steam_root}

    shortcuts_file = _shortcuts_path(steam_root, user_id)
    payload = _load_shortcuts_vdf(shortcuts_file)
    shortcuts = payload.get("shortcuts") if isinstance(payload, dict) else {}
    if not isinstance(shortcuts, dict):
        shortcuts = {}

    target: Optional[Dict[str, Any]] = None
    for _, item in shortcuts.items():
        if not isinstance(item, dict):
            continue
        token = _extract_tianyi_token_from_shortcut(item)
        if token == expected_token:
            target = item
            break

    if not isinstance(target, dict):
        return {
            "ok": False,
            "message": "未找到对应 Freedeck 快捷方式",
            "launch_options": expected_launch_options,
            "steam_root": steam_root,
            "user_id": user_id,
        }

    exe_path = _strip_outer_quotes(str(target.get("exe", "") or target.get("Exe", "") or ""))
    start_dir = _strip_outer_quotes(str(target.get("StartDir", "") or ""))
    app_name = str(target.get("AppName", "") or "").strip()

    app_id = _safe_int(target.get("appid"), 0)
    app_id_unsigned = int(app_id) & 0xFFFFFFFF if app_id else 0
    compat_root = os.path.join(steam_root, "steamapps", "compatdata", str(app_id_unsigned), "pfx", "drive_c", "users")
    compat_candidates = [
        os.path.join(compat_root, "steamuser"),
        os.path.join(compat_root, "deck"),
    ]

    compat_user_dir = ""
    for candidate in compat_candidates:
        if os.path.isdir(candidate):
            compat_user_dir = os.path.realpath(candidate)
            break
    if not compat_user_dir and os.path.isdir(compat_root):
        extra_candidates: List[str] = []
        try:
            with os.scandir(compat_root) as it:
                for entry in it:
                    if entry.is_dir(follow_symlinks=False):
                        extra_candidates.append(entry.path)
        except Exception:
            extra_candidates = []

        if extra_candidates:
            ignored = {"public", "default", "default user", "all users"}

            def score(path: str) -> Tuple[int, str]:
                name = os.path.basename(path).strip()
                lowered = name.lower()
                points = 0
                if lowered in ignored:
                    points -= 50
                if os.path.isdir(os.path.join(path, "AppData")):
                    points += 20
                if os.path.isdir(os.path.join(path, "Documents")):
                    points += 10
                if os.path.isdir(os.path.join(path, "Saved Games")):
                    points += 10
                if "user" in lowered:
                    points += 2
                return points, lowered

            extra_candidates.sort(key=lambda item: score(item), reverse=True)
            compat_user_dir = os.path.realpath(extra_candidates[0])

    return {
        "ok": True,
        "message": "",
        "steam_root": steam_root,
        "user_id": user_id,
        "shortcut_path": shortcuts_file,
        "launch_options": str(target.get("LaunchOptions", "") or "").strip(),
        "app_name": app_name,
        "exe_path": exe_path,
        "start_dir": start_dir,
        "appid": int(app_id),
        "appid_unsigned": int(app_id_unsigned),
        "compat_user_dir": compat_user_dir,
        "compat_candidates": [os.path.realpath(path) for path in compat_candidates],
    }

async def add_or_update_tianyi_shortcut(
    *,
    game_id: str,
    display_name: str,
    exe_path: str,
    launch_options: str,
    proton_tool: str = "",
    cover_landscape_url: str = "",
    cover_portrait_url: str = "",
    cover_hero_url: str = "",
    cover_logo_url: str = "",
    cover_icon_url: str = "",
    steam_app_id: int = 0,
) -> Dict[str, Any]:
    """Add/update shortcut, set Proton mapping, and write Steam grid assets."""
    from live_steam import create
    exe = os.path.realpath(os.path.expanduser(exe_path))
    if not os.path.isfile(exe):
        return {"ok": False, "message": "可执行文件不存在"}
    old = await asyncio.to_thread(resolve_tianyi_shortcut_sync, game_id=game_id)
    root, user = old.get("steam_root"), old.get("user_id")
    if not root or not user:
        return old
    existing = int(old.get("appid_unsigned") or 0)
    options = _strip_tianyi_launch_token(launch_options)
    try:
        appid = await create(display_name, exe, options, proton_tool, existing, _derive_tianyi_launch_token(game_id))
    except asyncio.TimeoutError:
        return {"ok": False, "message": "Steam 界面未响应，请核对游戏库后重试导入"}
    except Exception as exc:
        return {"ok": False, "message": f"Steam 实时导入失败：{exc}"}
    shortcut = dict(ok=True, steam_root=root, user_id=user, appid=appid, appid_unsigned=appid,
                    action="updated" if existing else "created", changed=True, exe_path=exe,
                    launch_options=options, shortcut_path=_shortcuts_path(root, user))

    steam_root = str(shortcut.get("steam_root", "") or "")
    user_id = str(shortcut.get("user_id", "") or "")
    app_id = _safe_int(shortcut.get("appid"), 0)

    proton_tool_name = str(proton_tool or "").strip()
    if proton_tool_name:
        proton = await asyncio.to_thread(
            _set_proton_mapping_sync,
            steam_root=steam_root,
            app_id=app_id,
            compat_tool=proton_tool_name,
        )
    else:
        current_mapping = await asyncio.to_thread(
            _get_proton_mapping_sync,
            steam_root=steam_root,
            app_id=app_id,
        )
        current_tool = str(current_mapping.get("compat_tool", "") or "").strip().lower()
        if current_tool in {"proton_experimental", "proton-experimental"}:
            proton = await asyncio.to_thread(
                _remove_proton_mapping_sync,
                steam_root=steam_root,
                app_id=app_id,
            )
        else:
            proton = {"ok": True, "changed": False, "message": "未设置兼容层映射"}

    landscape = str(cover_landscape_url or "").strip()
    portrait = str(cover_portrait_url or "").strip()
    hero = str(cover_hero_url or "").strip()
    logo = str(cover_logo_url or "").strip()
    icon = str(cover_icon_url or "").strip()
    steam_app = _safe_int(steam_app_id, 0)
    landscape_urls: List[str] = [landscape, _default_landscape_cover(steam_app), _default_landscape_cover_fallback(steam_app)]
    portrait_urls: List[str] = [portrait, _default_portrait_cover(steam_app)]
    hero_urls: List[str] = [hero, _default_hero_cover(steam_app)]
    logo_urls: List[str] = [logo, _default_logo_cover(steam_app)]
    icon_urls: List[str] = [icon]

    artwork = await _apply_grid_assets(
        steam_root=steam_root,
        user_id=user_id,
        app_id=app_id,
        landscape_urls=landscape_urls,
        portrait_urls=portrait_urls,
        hero_urls=hero_urls,
        logo_urls=logo_urls,
        icon_urls=icon_urls,
    )

    result = dict(shortcut)
    result["proton"] = proton
    result["artwork"] = artwork
    result["ok"] = bool(shortcut.get("ok"))
    result["shortcut_changed"] = bool(shortcut.get("changed"))
    result["proton_changed"] = bool(proton.get("changed"))
    result["artwork_changed"] = bool(artwork.get("changed"))
    result["needs_restart"] = False
    return result


async def remove_tianyi_shortcut(*, game_id: str, delete_compatdata: bool = False, fallback_app_id: int = 0) -> Dict[str, Any]:
    """Remove Freedeck shortcut and best-effort cleanup Proton mapping and artwork."""
    target_game_id = str(game_id or "").strip()
    if not target_game_id:
        return {"ok": False, "removed": False, "message": "game_id 不能为空"}

    shortcut = await asyncio.to_thread(_remove_tianyi_shortcut_sync, game_id=target_game_id)
    result: Dict[str, Any] = dict(shortcut)
    if not bool(shortcut.get("ok")):
        return result

    if not bool(shortcut.get("removed")):
        result["proton"] = {"ok": True, "removed": False, "message": "未执行 Proton 清理（快捷方式不存在）"}
        result["artwork"] = {
            "ok": True,
            "removed_count": 0,
            "removed": [],
            "failed": [],
            "message": "未执行封面清理（快捷方式不存在）",
        }
        if delete_compatdata:
            steam_root = str(shortcut.get("steam_root", "") or "").strip()
            compat_app_id = _safe_int(fallback_app_id, 0)
            if steam_root and compat_app_id > 0:
                result["compatdata"] = await asyncio.to_thread(
                    _remove_compatdata_prefix_sync,
                    steam_root=steam_root,
                    app_id=compat_app_id,
                )
            else:
                result["compatdata"] = {"ok": True, "removed": False, "message": "未执行 Proton 前缀清理（快捷方式不存在）"}
        else:
            result["compatdata"] = {"ok": True, "removed": False, "message": "跳过 Proton 前缀清理"}
        result["cleanup_ok"] = bool(result["compatdata"].get("ok"))
        result["artwork_changed"] = False
        result["needs_restart"] = False
        return result

    steam_root = str(shortcut.get("steam_root", "") or "").strip()
    user_id = str(shortcut.get("user_id", "") or "").strip()
    app_id = _safe_int(shortcut.get("appid"), 0)

    proton: Dict[str, Any] = {"ok": True, "removed": False, "message": "跳过 Proton 清理（appid 无效）"}
    artwork: Dict[str, Any] = {
        "ok": True,
        "removed_count": 0,
        "removed": [],
        "failed": [],
        "message": "跳过封面清理（appid 或 user_id 无效）",
    }
    compatdata: Dict[str, Any] = {"ok": True, "removed": False, "message": "跳过 Proton 前缀清理"}

    if steam_root and app_id > 0:
        proton = await asyncio.to_thread(_remove_proton_mapping_sync, steam_root=steam_root, app_id=app_id)
        if user_id:
            artwork = await asyncio.to_thread(
                _remove_grid_assets_sync,
                steam_root=steam_root,
                user_id=user_id,
                app_id=app_id,
            )
        if delete_compatdata:
            compatdata = await asyncio.to_thread(_remove_compatdata_prefix_sync, steam_root=steam_root, app_id=app_id)
    elif delete_compatdata and steam_root and _safe_int(fallback_app_id, 0) > 0:
        compatdata = await asyncio.to_thread(
            _remove_compatdata_prefix_sync,
            steam_root=steam_root,
            app_id=_safe_int(fallback_app_id, 0),
        )
    elif delete_compatdata:
        compatdata = {"ok": False, "removed": False, "message": "缺少 appid，无法删除 Proton 前缀"}

    result["proton"] = proton
    result["artwork"] = artwork
    result["compatdata"] = compatdata
    result["cleanup_ok"] = bool(proton.get("ok")) and bool(artwork.get("ok")) and bool(compatdata.get("ok"))
    result["artwork_changed"] = bool(artwork.get("removed_count"))
    result["needs_restart"] = (
        bool(shortcut.get("removed"))
        or bool(proton.get("removed"))
        or bool(proton.get("changed"))
        or bool(artwork.get("removed_count"))
    )
    return result

