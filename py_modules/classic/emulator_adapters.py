from __future__ import annotations

import configparser
import grp
import os
import pwd
import re
import shutil
import subprocess
import tempfile
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Set, Tuple

from classic import config

EDEN_EMULATOR_ID = "eden"
EDEN_DISPLAY_NAME = "Eden"
SWITCH_EMULATOR_PACKAGE_GAME_ID = "switch_emulator"
DUCKSTATION_EMULATOR_ID = "duckstation"
DUCKSTATION_DISPLAY_NAME = "DuckStation"
PS1_EMULATOR_PACKAGE_GAME_ID = "ps1_emulator"
PCSX2_EMULATOR_ID = "pcsx2"
PCSX2_DISPLAY_NAME = "PCSX2"
PS2_EMULATOR_PACKAGE_GAME_ID = "ps2_emulator"
PPSSPP_EMULATOR_ID = "ppsspp"
PPSSPP_DISPLAY_NAME = "PPSSPP"
PSP_EMULATOR_PACKAGE_GAME_ID = "psp_emulator"
RPCS3_EMULATOR_ID = "rpcs3"
RPCS3_DISPLAY_NAME = "RPCS3"
PS3_EMULATOR_PACKAGE_GAME_ID = "ps3_emulator"
MGBA_EMULATOR_ID = "mgba"
MGBA_DISPLAY_NAME = "mGBA"
GBA_EMULATOR_PACKAGE_GAME_ID = "gba_emulator"
THREEDS_EMULATOR_ID = "lime3ds"
THREEDS_DISPLAY_NAME = "Lime3DS"
THREEDS_EMULATOR_PACKAGE_GAME_ID = "3ds_emulator"
MELONDS_EMULATOR_ID = "melonds"
MELONDS_DISPLAY_NAME = "melonDS"
NDS_EMULATOR_PACKAGE_GAME_ID = "nds_emulator"
NESTOPIA_EMULATOR_ID = "nestopia"
NESTOPIA_DISPLAY_NAME = "Nestopia"
FC_EMULATOR_PACKAGE_GAME_ID = "fc_emulator"
BLASTEM_EMULATOR_ID = "blastem"
BLASTEM_DISPLAY_NAME = "BlastEm"
MD_EMULATOR_PACKAGE_GAME_ID = "md_emulator"
MAME_EMULATOR_ID = "mame"
MAME_DISPLAY_NAME = "MAME"
ARCADE_EMULATOR_PACKAGE_GAME_ID = "arcade_emulator"

EDEN_CONFIG_DIR = os.path.realpath(os.path.expanduser("~/.config/eden"))
EDEN_QT_CONFIG_PATH = os.path.join(EDEN_CONFIG_DIR, "qt-config.ini")
EDEN_DATA_DIR = os.path.realpath(os.path.expanduser("~/.local/share/eden"))
EDEN_KEYS_DIR = os.path.join(EDEN_DATA_DIR, "keys")
EDEN_UI_LANGUAGE = "zh_CN"
EDEN_SYSTEM_LANGUAGE_INDEX = "15"
EDEN_USER_DIRNAME = "user"
EDEN_SAVE_RELATIVE_PATH = os.path.join("nand", "user", "save")
EDEN_FIRMWARE_RELATIVE_PATH = os.path.join("nand", "system", "Contents", "registered")
EDEN_FIRMWARE_DIR = os.path.join(EDEN_DATA_DIR, EDEN_FIRMWARE_RELATIVE_PATH)
EDEN_FIRMWARE_ARCHIVE_SUFFIXES = (
    ".zip",
    ".7z",
    ".rar",
    ".tar",
    ".tgz",
    ".tar.gz",
    ".tar.xz",
    ".tar.zst",
)
EDEN_STEAM_CONTROLLER_GUID = "03000000de280000ff11000001000000"
EDEN_STEAM_CONTROLLER_PORT = "0"
DUCKSTATION_UI_LANGUAGE = "zh-CN"
DUCKSTATION_PORTABLE_MARKER = "portable.txt"
DUCKSTATION_SETTINGS_FILENAME = "settings.ini"
DUCKSTATION_BIOS_DIRNAME = "bios"
DUCKSTATION_PRIMARY_CONTROLLER_SECTION = "Pad1"
DUCKSTATION_PRIMARY_CONTROLLER_TYPE = "AnalogController"
PCSX2_UI_LANGUAGE = "zh-CN"
PCSX2_CONFIG_APP_DIRNAME = "PCSX2"
PCSX2_PORTABLE_CONFIG_SUFFIX = ".config"
PCSX2_INIS_DIRNAME = "inis"
PCSX2_SETTINGS_FILENAME = "PCSX2.ini"
PCSX2_BIOS_DIRNAME = "bios"
PCSX2_BIOS_ARCHIVE_SUFFIXES = (
    ".zip",
    ".7z",
    ".rar",
    ".tar",
    ".tgz",
    ".tar.gz",
    ".tar.xz",
    ".tar.zst",
)
PCSX2_PRIMARY_CONTROLLER_SECTION = "Pad1"
PCSX2_PRIMARY_CONTROLLER_TYPE = "DualShock2"
PCSX2_RENDERER_VULKAN = "12"
PPSSPP_APPEND_CONFIG_FILENAME = "freedeck-ppsspp.ini"
PPSSPP_UI_LANGUAGE = "zh_CN"
PPSSPP_EXECUTABLE_BASENAMES = (
    "ppssppsdl",
    "ppssppqt",
    "ppsspp",
)
PPSSPP_STANDARD_SYSTEM_DIR = os.path.realpath(os.path.expanduser("~/.config/ppsspp/PSP/SYSTEM"))
PPSSPP_FLATPAK_SYSTEM_DIR = os.path.realpath(
    os.path.expanduser("~/.var/app/org.ppsspp.PPSSPP/config/ppsspp/PSP/SYSTEM")
)
PPSSPP_EMUDECK_TEMPLATE_SYSTEM_DIR = os.path.realpath(
    os.path.expanduser("~/.config/EmuDeck/backend/configs/org.ppsspp.PPSSPP/config/ppsspp/PSP/SYSTEM")
)
PPSSPP_EMUDECK_TEMPLATE_CONTROLS_PATH = os.path.join(PPSSPP_EMUDECK_TEMPLATE_SYSTEM_DIR, "controls.ini")
RPCS3_CONFIG_DIR = os.path.realpath(os.path.expanduser("~/.config/rpcs3"))
RPCS3_VFS_CONFIG_PATH = os.path.join(RPCS3_CONFIG_DIR, "vfs.yml")
RPCS3_GUI_SETTINGS_PATH = os.path.join(RPCS3_CONFIG_DIR, "GuiConfigs", "CurrentSettings.ini")
RPCS3_SYSTEM_CONFIG_PATH = os.path.join(RPCS3_CONFIG_DIR, "config.yml")
RPCS3_INPUT_CONFIG_ROOT = os.path.join(RPCS3_CONFIG_DIR, "input_configs")
RPCS3_INPUT_GLOBAL_DIR = os.path.join(RPCS3_INPUT_CONFIG_ROOT, "global")
RPCS3_DEFAULT_INPUT_PROFILE_PATH = os.path.join(RPCS3_INPUT_GLOBAL_DIR, "Default.yml")
RPCS3_ACTIVE_INPUT_CONFIG_PATH = os.path.join(RPCS3_INPUT_CONFIG_ROOT, "active_input_configurations.yml")
RPCS3_ACTIVE_PROFILES_PATH = os.path.join(RPCS3_INPUT_CONFIG_ROOT, "active_profiles.yml")
RPCS3_GAMECONTROLLERDB_PATH = os.path.join(RPCS3_INPUT_CONFIG_ROOT, "gamecontrollerdb.txt")
RPCS3_STEAM_DECK_DEVICE_BASE_NAME = "Steam Deck Controller"
RPCS3_STEAM_DECK_DEVICE_NAME = f"{RPCS3_STEAM_DECK_DEVICE_BASE_NAME} 1"
RPCS3_STEAM_DECK_VENDOR_ID = "10462"
RPCS3_STEAM_DECK_PRODUCT_ID = "4613"
RPCS3_STEAM_INPUT_DEVICE_BASE_NAME = "Microsoft X-Box 360 pad 0"
RPCS3_STEAM_INPUT_DEVICE_NAME = f"{RPCS3_STEAM_INPUT_DEVICE_BASE_NAME} 1"
RPCS3_STEAM_INPUT_VENDOR_ID = "10462"
RPCS3_STEAM_INPUT_PRODUCT_ID = "4607"
RPCS3_DEFAULT_SDL_DEVICE_NAME = RPCS3_STEAM_DECK_DEVICE_NAME
RPCS3_DEFAULT_SDL_VENDOR_ID = RPCS3_STEAM_DECK_VENDOR_ID
RPCS3_DEFAULT_SDL_PRODUCT_ID = RPCS3_STEAM_DECK_PRODUCT_ID
RPCS3_UI_LANGUAGE = "zh-hans"
RPCS3_SYSTEM_LANGUAGE = "11"
RPCS3_LAUNCHER_FILENAME = "freedeck-rpcs3-launcher.sh"
RPCS3_DEFAULT_USER_ID = "00000001"
RPCS3_EXECUTABLE_BASENAMES = (
    "rpcs3",
    "rpcs3.appimage",
)
RPCS3_FIRMWARE_ARCHIVE_SUFFIXES = (
    ".zip",
    ".7z",
    ".rar",
    ".tar",
    ".tgz",
    ".tar.gz",
    ".tar.xz",
    ".tar.zst",
)
MGBA_PORTABLE_MARKER = "portable.ini"
MGBA_CONFIG_FILENAME = "config.ini"
MGBA_QT_CONFIG_FILENAME = "qt.ini"
MGBA_TEMPLATE_CONFIG_DIR = os.path.realpath(os.path.expanduser("~/.config/EmuDeck/backend/configs/mgba"))
MGBA_EXECUTABLE_CANDIDATES = (
    "mgba-qt",
    "mgba",
    "mgba.appimage",
    "mgba-qt.appimage",
)
MGBA_STEAM_CONTROLLER_GUID = "03000000de280000ff11000001000000"
MGBA_DECK_INPUT_DEFAULTS = {
    "keyRight": "-1",
    "keyDown": "-1",
    "axisUpValue": "-12288",
    "device0": MGBA_STEAM_CONTROLLER_GUID,
    "hat0Up": "6",
    "tiltAxisY": "3",
    "axisLeftAxis": "-0",
    "gyroAxisZ": "-1",
    "gyroSensitivity": "2.2e+09",
    "gyroAxisX": "0",
    "axisLeftValue": "-12288",
    "axisRightAxis": "+0",
    "keyR": "5",
    "keyL": "4",
    "hat0Right": "4",
    "hat0Left": "5",
    "tiltAxisX": "2",
    "keyB": "1",
    "keyUp": "-1",
    "gyroAxisY": "1",
    "keySelect": "6",
    "keyLeft": "-1",
    "axisRightValue": "12288",
    "keyA": "0",
    "hat0Down": "7",
    "axisDownValue": "12288",
    "keyStart": "7",
    "axisUpAxis": "-1",
    "axisDownAxis": "+1",
}
MGBA_DECK_PROFILE_DEFAULTS = {
    "tiltAxisY": "3",
    "gyroAxisX": "0",
    "gyroAxisZ": "-1",
    "gyroSensitivity": "2.2e+09",
    "tiltAxisX": "2",
    "gyroAxisY": "1",
}
MGBA_SHORTCUT_KEY_DEFAULTS = {
    "cheatsWindow": "End",
    "fastForward": "Home",
    "fullscreen": "PgDown",
    "loadState": "F1",
    "pause": "PgUp",
    "quickLoad.1": "Alt+End",
    "quickLoad.4": "Alt+Del",
    "quickLoad.6": "Alt+PgUp",
    "quickSave.1": "Shift+End",
    "quit": "Alt+F4",
    "reset": "F6",
    "rewind": "Del",
    "saveState": "Shift+F1",
    "screenshot": "Ctrl+P",
    "settings": "F11",
    "undoLoadState": "Alt+Ins",
}
THREEDS_TEMPLATE_CONFIG_PATH = os.path.realpath(
    os.path.expanduser("~/.config/EmuDeck/backend/configs/citra-emu/qt-config.ini")
)
THREEDS_CONFIG_APP_DIRNAME = "citra-emu"
THREEDS_CONFIG_FILENAME = "qt-config.ini"
THREEDS_LAUNCHER_FILENAME = "freedeck-3ds-launcher.sh"
THREEDS_EXECUTABLE_CANDIDATES = (
    "lime3ds.appimage",
    "lime3ds",
    "lime-3ds.appimage",
    "lime-3ds",
    "azahar-gui.appimage",
    "azahar-gui",
    "citra-qt.appimage",
    "citra-qt",
    "citra.appimage",
    "citra",
)
THREEDS_EXECUTABLE_HINTS = ("lime3ds", "lime-3ds", "azahar", "citra")
PPSSPP_DECK_CONTROL_DEFAULTS = {
    "Up": "10-19",
    "Down": "10-20",
    "Left": "10-21",
    "Right": "10-22",
    "Circle": "10-190",
    "Cross": "10-189",
    "Square": "10-191",
    "Triangle": "10-188",
    "Start": "10-197",
    "Select": "10-196",
    "L": "10-4008,10-192",
    "R": "10-4010,10-193",
    "An.Up": "10-4003,10-4007",
    "An.Down": "10-4002,10-4006",
    "An.Left": "10-4001,10-4005",
    "An.Right": "10-4000,10-4004",
    "Fast-forward": "1-193:10-4010,1-135",
    "Rewind": "10-196:10-4008",
    "Save State": "10-196:10-192,1-132",
    "Load State": "10-196:10-193,1-133",
    "Previous Slot": "10-197:10-193,1-137",
    "Next Slot": "10-197:10-192,1-136",
    "Pause": "10-196:10-107,1-111",
    "Screenshot": "10-196:10-190",
    "Exit App": "10-196:10-197",
    "SpeedToggle": "10-196:10-4010",
}
PPSSPP_EMUDECK_CONTROL_DEFAULTS = {
    "Up": "10-19",
    "Down": "10-20",
    "Left": "10-21",
    "Right": "10-22",
    "Circle": "10-190",
    "Cross": "10-189",
    "Square": "10-191",
    "Triangle": "10-188",
    "Start": "10-197",
    "Select": "10-196",
    "L": "10-193",
    "R": "10-192",
    "An.Up": "10-4003",
    "An.Down": "10-4002",
    "An.Left": "10-4001",
    "An.Right": "10-4000",
    "Fast-forward": "1-193:10-4010,1-135",
    "Rewind": "10-196:10-4008",
    "Save State": "10-196:10-192,1-132",
    "Load State": "10-196:10-193,1-133",
    "Previous Slot": "10-197:10-193,1-137",
    "Next Slot": "10-197:10-192,1-136",
    "Pause": "10-196:10-107,1-111",
    "Screenshot": "10-196:10-190",
    "Exit App": "10-196:10-197",
    "SpeedToggle": "10-196:10-4010",
}
PPSSPP_REQUIRED_CONTROL_KEYS = (
    "Up",
    "Down",
    "Left",
    "Right",
    "Circle",
    "Cross",
    "Square",
    "Triangle",
    "Start",
    "Select",
    "L",
    "R",
    "An.Up",
    "An.Down",
    "An.Left",
    "An.Right",
)
MELONDS_TEMPLATE_CONFIG_PATH = os.path.realpath(
    os.path.expanduser("~/.config/EmuDeck/backend/configs/net.kuribo64.melonDS/config/melonDS/melonDS.ini")
)
MELONDS_CONFIG_FILENAME = "melonDS.ini"
MELONDS_LAUNCHER_FILENAME = "freedeck-melonds-launcher.sh"
MELONDS_EXECUTABLE_CANDIDATES = (
    "melonds",
    "melonds.appimage",
    "melonds.x86_64",
)
MELONDS_CONFIG_DEFAULTS = {
    "Joy_A": "0",
    "Joy_B": "1",
    "Joy_Select": "6",
    "Joy_Start": "7",
    "Joy_Right": "258",
    "Joy_Left": "264",
    "Joy_Up": "257",
    "Joy_Down": "260",
    "Joy_R": "5",
    "Joy_L": "4",
    "Joy_X": "2",
    "Joy_Y": "3",
    "JoystickID": "0",
    "WindowWidth": "1536",
    "WindowHeight": "802",
    "WindowMax": "0",
    "ScreenLayout": "3",
    "ScreenSizing": "3",
    "ScreenFilter": "1",
    "ScreenUseGL": "1",
    "ScreenVSync": "1",
    "ScreenVSyncInterval": "1",
    "3DRenderer": "1",
    "Threaded3D": "1",
    "GL_ScaleFactor": "3",
    "GL_BetterPolygons": "1",
    "LimitFPS": "1",
    "ShowOSD": "1",
    "DirectBoot": "1",
    "ExternalBIOSEnable": "0",
    "FirmwareOverrideSettings": "0",
    "FirmwareUsername": "melonDS",
    "FirmwareLanguage": "1",
    "PauseLostFocus": "0",
    "MouseHide": "1",
    "MouseHideSeconds": "5",
}
NESTOPIA_LAUNCHER_FILENAME = "freedeck-nestopia-launcher.sh"
NESTOPIA_PORTABLE_DIRNAME = ".freedeck-nestopia"
NESTOPIA_PRIMARY_INPUT_SECTION = "nespad1j"
NESTOPIA_LEGACY_INPUT_SECTION = "port1j"
NESTOPIA_EXECUTABLE_CANDIDATES = (
    "nestopia-1.53.2-1-anylinux-x86_64.appimage",
    "nestopia.appimage",
    "nestopia",
)
NESTOPIA_FRONTEND_DEFAULTS = {
    "v_renderer": "0",
    "v_postproc": "2",
    "v_aspect": "0",
    "v_fullscreen": "1",
    "v_scale": "4",
    "a_mute": "0",
    "a_rsqual": "2",
    "m_ffspeed": "2",
    "m_hidecursor": "1",
    "m_hidecrosshair": "0",
    "m_syncmode": "1",
    "l_loglevel": "1",
}
NESTOPIA_CORE_DEFAULTS = {
    "port1": "1",
    "port2": "1",
    "port3": "0",
    "port4": "0",
    "portexp": "0",
}
NESTOPIA_STEAM_DECK_INPUT_DEFAULTS = {
    "Up": "j0h0",
    "Down": "j0h1",
    "Left": "j0h2",
    "Right": "j0h3",
    "Select": "j0b6",
    "Start": "j0b7",
    "A": "j0b0",
    "B": "j0b1",
    "TurboA": "j0b2",
    "TurboB": "j0b3",
}
BLASTEM_LAUNCHER_FILENAME = "freedeck-blastem-launcher.sh"
BLASTEM_PORTABLE_DIRNAME = ".freedeck-blastem"
BLASTEM_EXECUTABLE_CANDIDATES = (
    "blastem",
    "blastem64",
)
BLASTEM_CONFIG_FILENAME = "blastem.cfg"
BLASTEM_DEFAULT_CONFIG_FILENAME = "default.cfg"


def _safe_int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return int(default)


def _normalize_search_token(value: Any) -> str:
    return re.sub(r"[^a-z0-9]+", "", str(value or "").strip().lower())


def _expand_search_alias_variants(value: Any) -> List[str]:
    raw = str(value or "").strip().lower()
    if not raw:
        return []

    variants: List[str] = []
    seen: Set[str] = set()

    def push(candidate: str) -> None:
        normalized = str(candidate or "").strip().lower()
        if not normalized or normalized in seen:
            return
        seen.add(normalized)
        variants.append(normalized)

    push(raw)
    push(re.sub(r"[\s_-]+", "", raw))
    push(re.sub(r"[\s_-]+", "-", raw).strip("-"))
    push(re.sub(r"[\s_-]+", "_", raw).strip("_"))
    return variants


def _resolve_owner_and_mode(path: str, *, default_mode: int = 0o644) -> Tuple[int, int, int]:
    normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    if not normalized:
        return os.getuid(), os.getgid(), int(default_mode)

    try:
        st = os.stat(normalized)
        return int(st.st_uid), int(st.st_gid), int(st.st_mode) & 0o777
    except Exception:
        pass

    parent = os.path.dirname(normalized)
    try:
        st = os.stat(parent)
        return int(st.st_uid), int(st.st_gid), int(default_mode)
    except Exception:
        return os.getuid(), os.getgid(), int(default_mode)


def _owner_looks_unmanaged(uid: int, gid: int) -> bool:
    uid = int(uid)
    gid = int(gid)
    if uid in {0, 65534} or gid in {0, 65534}:
        return True

    try:
        if str(pwd.getpwuid(uid).pw_name or "").strip().lower() in {"root", "nobody"}:
            return True
    except Exception:
        pass

    try:
        if str(grp.getgrgid(gid).gr_name or "").strip().lower() in {"root", "nobody"}:
            return True
    except Exception:
        pass

    return False


def _apply_owner_and_mode(path: str, *, uid: int, gid: int, mode: int) -> None:
    normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    if not normalized or not os.path.exists(normalized):
        return
    try:
        if os.geteuid() == 0:
            os.chown(normalized, int(uid), int(gid))
    except Exception:
        pass
    try:
        os.chmod(normalized, int(mode) & 0o777)
    except Exception:
        pass


def _resolve_user_file_owner_and_mode(path: str, *, default_mode: int = 0o644) -> Tuple[int, int, int]:
    normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    uid, gid, mode = _resolve_owner_and_mode(normalized, default_mode=default_mode)
    parent = os.path.dirname(normalized)
    try:
        st_parent = os.stat(parent)
        parent_uid = int(st_parent.st_uid)
        parent_gid = int(st_parent.st_gid)
        if _owner_looks_unmanaged(uid, gid) and not _owner_looks_unmanaged(parent_uid, parent_gid):
            uid = parent_uid
            gid = parent_gid
    except Exception:
        pass
    if not mode or _owner_looks_unmanaged(uid, gid):
        mode = int(default_mode)
    return int(uid), int(gid), int(mode)


@dataclass(frozen=True)
class ManagedEmulatorDefinition:
    emulator_id: str
    display_name: str
    package_game_id: str
    platform: str
    source_name: str = ""
    package_launch_suffix: Tuple[str, ...] = ()


class ManagedEmulatorAdapter:
    definition: ManagedEmulatorDefinition

    @property
    def emulator_id(self) -> str:
        return str(self.definition.emulator_id)

    @property
    def display_name(self) -> str:
        return str(self.definition.display_name)

    @property
    def package_game_id(self) -> str:
        return str(self.definition.package_game_id)

    @property
    def platform(self) -> str:
        return str(self.definition.platform)

    @property
    def source_name(self) -> str:
        value = str(getattr(self.definition, "source_name", "") or "").strip()
        if value:
            return value
        return str(self.definition.platform or "").strip()

    def extend_package_launch_options(self, launch_options: str, *, root_dir: str = "", exe_path: str = "") -> str:
        suffix = " ".join(part for part in self.definition.package_launch_suffix if str(part or "").strip())
        if not suffix:
            return str(launch_options or "").strip()
        base = str(launch_options or "").strip()
        return f"{base} {suffix}".strip()

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        return str(launch_options or "").strip()

    def build_data_root_candidates(
        self,
        service: Any,
        *,
        emulator_path: str = "",
        data_root_hint: str = "",
    ) -> List[Dict[str, Any]]:
        return []

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        raise NotImplementedError

    def repair_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        return self.bootstrap_install(service, root_dir)

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets: List[str] = []
        seen: Set[str] = set()

        def push(path: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or normalized in seen or not os.path.isdir(normalized):
                return
            seen.add(normalized)
            targets.append(normalized)

        push(root_dir)
        settings = getattr(getattr(service, "store", None), "settings", None)
        install_dir = str(getattr(settings, "install_dir", "") or "").strip() if settings is not None else ""
        download_dir = str(getattr(settings, "download_dir", "") or "").strip() if settings is not None else ""
        push(install_dir)
        push(download_dir)
        if download_dir:
            push(os.path.join(download_dir, "installed"))
        return targets

    def _managed_status_search_aliases(self, *, extra_aliases: Tuple[str, ...] = ()) -> Tuple[Tuple[str, ...], Tuple[str, ...]]:
        exact_names: List[str] = []
        fuzzy_hints: List[str] = []
        seen_exact: Set[str] = set()
        seen_hints: Set[str] = set()

        def push_alias(value: Any) -> None:
            for candidate in _expand_search_alias_variants(value):
                if candidate in seen_exact:
                    continue
                seen_exact.add(candidate)
                exact_names.append(candidate)
            hint = _normalize_search_token(value)
            if hint and len(hint) >= 3 and hint not in seen_hints:
                seen_hints.add(hint)
                fuzzy_hints.append(hint)

        for alias in (self.package_game_id, self.emulator_id, self.display_name, self.platform, self.source_name):
            push_alias(alias)
        for alias in extra_aliases or ():
            push_alias(alias)
        return tuple(exact_names), tuple(fuzzy_hints)

    def _iter_managed_root_candidates(self, service: Any, *, extra_aliases: Tuple[str, ...] = ()) -> List[Tuple[str, str]]:
        candidates: List[Tuple[str, str]] = []
        seen_roots: Set[str] = set()
        settings = getattr(getattr(service, "store", None), "settings", None)
        exact_names, fuzzy_hints = self._managed_status_search_aliases(extra_aliases=extra_aliases)

        def push(path: Any, *, source: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or normalized in seen_roots:
                return
            seen_roots.add(normalized)
            candidates.append((source, normalized))

        installed_candidates: List[Tuple[int, str]] = []
        for record in list(getattr(service.store, "installed_games", []) or []):
            if not record:
                continue
            if str(getattr(record, "game_id", "") or "").strip() != self.package_game_id:
                continue
            root = str(getattr(record, "install_path", "") or "").strip()
            updated_at = _safe_int(getattr(record, "updated_at", 0), 0)
            if root:
                installed_candidates.append((updated_at, root))

        installed_candidates.sort(key=lambda row: row[0], reverse=True)
        for _, root_dir in installed_candidates:
            push(root_dir, source=f"installed.{self.package_game_id}")

        task_candidates: List[Tuple[int, str]] = []
        for task in list(getattr(service.store, "tasks", []) or []):
            if not task:
                continue
            if str(getattr(task, "game_id", "") or "").strip() != self.package_game_id:
                continue
            if str(getattr(task, "install_status", "") or "").strip().lower() != "installed":
                continue
            root = str(getattr(task, "installed_path", "") or "").strip()
            updated_at = _safe_int(getattr(task, "updated_at", 0), 0)
            if root:
                task_candidates.append((updated_at, root))

        task_candidates.sort(key=lambda row: row[0], reverse=True)
        for _, root_dir in task_candidates:
            push(root_dir, source=f"tasks.{self.package_game_id}")

        install_dir = str(getattr(settings, "install_dir", "") or "").strip() if settings is not None else ""
        download_dir = str(getattr(settings, "download_dir", "") or "").strip() if settings is not None else ""
        base_dirs: List[Tuple[str, str]] = []
        if install_dir:
            base_dirs.append(("settings.install_dir", install_dir))
            base_dirs.append(("settings.install_dir.installed", os.path.join(install_dir, "installed")))
        if download_dir:
            base_dirs.append(("settings.download_dir", download_dir))
            base_dirs.append(("settings.download_dir.installed", os.path.join(download_dir, "installed")))

        for source_name, base_dir in base_dirs:
            normalized_base = os.path.realpath(os.path.expanduser(str(base_dir or "").strip()))
            if not normalized_base or not os.path.isdir(normalized_base):
                continue
            for leaf in exact_names:
                push(os.path.join(normalized_base, leaf), source=f"{source_name}.{leaf}")
            try:
                with os.scandir(normalized_base) as it:
                    for entry in it:
                        entry_name = _normalize_search_token(entry.name)
                        if not entry_name:
                            continue
                        if fuzzy_hints and not any(hint in entry_name for hint in fuzzy_hints):
                            continue
                        push(entry.path, source=f"{source_name}.matched")
            except Exception:
                pass

        return candidates

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        raise NotImplementedError

    def get_status(self, service: Any) -> Dict[str, Any]:
        exe_path, diagnostics = self.resolve_executable(service)
        ok = bool(exe_path and os.path.isfile(exe_path))
        message = (
            f"已检测到 {self.display_name} 模拟器"
            if ok
            else f"未检测到 {self.display_name} 模拟器，请先在设置页下载/配置"
        )
        return {
            "installed": ok,
            "exe_path": str(exe_path or ""),
            "message": message,
            "diagnostics": diagnostics,
        }


class EdenEmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=EDEN_EMULATOR_ID,
        display_name=EDEN_DISPLAY_NAME,
        package_game_id=SWITCH_EMULATOR_PACKAGE_GAME_ID,
        platform="switch",
        source_name="switch",
        package_launch_suffix=("-qlaunch", "-f"),
    )

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        escaped = str(game_path or "").replace('"', '\\"')
        base = str(launch_options or "").strip()
        if not escaped:
            return base
        return f'-f -g "{escaped}" {base}'.strip()

    def build_data_root_candidates(
        self,
        service: Any,
        *,
        emulator_path: str = "",
        data_root_hint: str = "",
    ) -> List[Dict[str, Any]]:
        candidates: List[Dict[str, Any]] = []
        seen: Set[str] = set()

        def push(path: str, *, source: str, priority: int) -> None:
            normalized = service._normalize_dir_path(path)
            if not normalized or normalized in seen or not os.path.isdir(normalized):
                return
            seen.add(normalized)
            save_base = service._normalize_existing_dir(os.path.join(normalized, EDEN_SAVE_RELATIVE_PATH))
            candidates.append(
                {
                    "root": normalized,
                    "save_base": save_base,
                    "source": source,
                    "priority": priority,
                }
            )

        hinted = service._normalize_dir_path(str(data_root_hint or "").strip())
        if hinted:
            push(hinted, source="hint", priority=400)

        push(EDEN_DATA_DIR, source="default_data_dir", priority=300)

        emulator_file = service._normalize_dir_path(str(emulator_path or "").strip())
        emulator_root = ""
        if emulator_file and os.path.isfile(emulator_file):
            emulator_root = os.path.dirname(emulator_file)
        elif emulator_file and os.path.isdir(emulator_file):
            emulator_root = emulator_file
        if emulator_root:
            push(os.path.join(emulator_root, EDEN_USER_DIRNAME), source="adjacent_user", priority=200)
            push(emulator_root, source="emulator_root", priority=100)

        candidates.sort(
            key=lambda item: (
                -max(0, _safe_int(item.get("priority"), 0)),
                str(item.get("root", "") or ""),
            )
        )
        return candidates

    def list_key_candidates(self, root_dir: str, max_depth: int = 4) -> List[str]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return []

        base_depth = root.count(os.sep)
        ranked: List[Tuple[Tuple[int, int, int], str]] = []
        seen: Set[str] = set()
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            for name in filenames:
                lower = str(name).lower().strip()
                if not lower:
                    continue

                priority = -1
                if lower == "prod.keys":
                    priority = 0
                elif lower == "title.keys":
                    priority = 1
                elif lower.endswith(".keys"):
                    priority = 2
                elif lower.endswith(".key"):
                    priority = 3
                elif lower in {"key", "keys"}:
                    priority = 4
                else:
                    continue

                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                key = candidate.lower()
                if key in seen:
                    continue
                seen.add(key)
                ranked.append(((priority, max(0, depth), len(candidate)), candidate))

        ranked.sort(key=lambda item: item[0])
        return [path for _, path in ranked]

    def resolve_key_target_name(self, source_path: str) -> str:
        lower = os.path.basename(str(source_path or "")).lower().strip()
        if "title" in lower:
            return "title.keys"
        return "prod.keys"

    def list_firmware_candidates(self, root_dir: str, max_depth: int = 5) -> List[Dict[str, str]]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return []

        base_depth = root.count(os.sep)
        ranked: List[Tuple[Tuple[int, int, int], Dict[str, str]]] = []
        seen: Set[str] = set()
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            candidate_dir = self._resolve_registered_dir(dirpath)
            if candidate_dir:
                key = candidate_dir.lower()
                if key not in seen:
                    seen.add(key)
                    rel = os.path.relpath(candidate_dir, root).replace("\\", "/").lower()
                    priority = 0 if "contents/registered" in rel else 1
                    ranked.append(
                        (
                            (priority, max(0, depth), len(candidate_dir)),
                            {"kind": "dir", "path": candidate_dir},
                        )
                    )

            for name in filenames:
                lower = str(name).lower().strip()
                if not lower.endswith(EDEN_FIRMWARE_ARCHIVE_SUFFIXES):
                    continue
                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                key = candidate.lower()
                if key in seen:
                    continue
                seen.add(key)
                rel_dir = os.path.relpath(dirpath, root).replace("\\", "/").lower()
                in_firmware_path = "firmware" in rel_dir
                looks_like_firmware_name = "firmware" in lower
                # 某些整合包里的固件 rar 并不会带 firmware 关键字，只会放在 switch/emulator 包目录里。
                # 对这类文件降级为低优先级候选，后续通过“解压后能否识别 registered 目录”来最终判定。
                priority = 0 if lower.startswith("firmware") else 1 if looks_like_firmware_name or in_firmware_path else 3
                ranked.append(
                    (
                        (priority, max(0, depth), len(candidate)),
                        {"kind": "archive", "path": candidate},
                    )
                )

        ranked.sort(key=lambda item: item[0])
        return [payload for _, payload in ranked]

    def _resolve_registered_dir(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return ""

        direct_candidates = [
            os.path.join(root, "Contents", "registered"),
            os.path.join(root, "registered"),
        ]
        for candidate in direct_candidates:
            if os.path.isdir(candidate):
                return os.path.realpath(candidate)

        lower_name = os.path.basename(root).lower().strip()
        if lower_name == "registered":
            return root

        nca_count = 0
        try:
            for name in os.listdir(root):
                path = os.path.join(root, name)
                if not os.path.isfile(path):
                    continue
                if str(name).lower().endswith(".nca"):
                    nca_count += 1
                    if nca_count >= 2:
                        return root
        except Exception:
            return ""

        return ""

    def _copy_tree_files(self, source_dir: str, target_dir: str) -> int:
        source_root = os.path.realpath(os.path.expanduser(str(source_dir or "").strip()))
        target_root = os.path.realpath(os.path.expanduser(str(target_dir or "").strip()))
        if not source_root or not os.path.isdir(source_root):
            return 0
        if not target_root:
            return 0

        copied = 0
        for dirpath, _dirnames, filenames in os.walk(source_root):
            relative = os.path.relpath(dirpath, source_root)
            current_target = target_root if relative in {"", "."} else os.path.join(target_root, relative)
            os.makedirs(current_target, mode=0o755, exist_ok=True)
            for name in filenames:
                source_path = os.path.join(dirpath, name)
                if not os.path.isfile(source_path):
                    continue
                target_path = os.path.join(current_target, name)
                if os.path.realpath(source_path) == os.path.realpath(target_path):
                    continue
                shutil.copy2(source_path, target_path)
                try:
                    os.chmod(target_path, 0o644)
                except Exception:
                    pass
                copied += 1
        return copied

    def _resolve_firmware_source_dir(self, root_dir: str, max_depth: int = 6) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return ""

        direct = self._resolve_registered_dir(root)
        if direct:
            return direct

        for candidate in self.list_firmware_candidates(root, max_depth=max_depth):
            if str(candidate.get("kind", "") or "").strip().lower() != "dir":
                continue
            candidate_path = os.path.realpath(os.path.expanduser(str(candidate.get("path", "") or "").strip()))
            if not candidate_path:
                continue
            resolved = self._resolve_registered_dir(candidate_path)
            if resolved:
                return resolved
        return ""

    def install_firmware(self, service: Any, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "installed": False,
            "target_dir": "",
            "source_path": "",
            "file_count": 0,
            "message": "",
        }
        if not root or not os.path.isdir(root):
            result["message"] = f"{self.display_name} 固件导入失败: 安装目录无效"
            return result

        try:
            os.makedirs(EDEN_FIRMWARE_DIR, mode=0o755, exist_ok=True)
        except Exception as exc:
            result["message"] = f"{self.display_name} 固件目录初始化失败: {exc}"
            return result

        candidates = self.list_firmware_candidates(root, max_depth=5)
        config.logger.info(
            "%s firmware install scan: root=%s candidates=%s",
            self.display_name,
            root,
            [
                {
                    "kind": str(item.get("kind", "") or ""),
                    "path": str(item.get("path", "") or ""),
                }
                for item in candidates
            ],
        )
        if not candidates:
            result["message"] = f"未找到可导入的 {self.display_name} 固件"
            return result

        last_error = ""
        for candidate in candidates:
            candidate_kind = str(candidate.get("kind", "") or "").strip().lower()
            candidate_path = os.path.realpath(os.path.expanduser(str(candidate.get("path", "") or "").strip()))
            if not candidate_path:
                continue
            temp_dir = ""
            try:
                source_dir = ""
                config.logger.info(
                    "%s firmware install try: kind=%s path=%s",
                    self.display_name,
                    candidate_kind,
                    candidate_path,
                )
                if candidate_kind == "dir":
                    source_dir = self._resolve_registered_dir(candidate_path)
                elif candidate_kind == "archive":
                    temp_dir = tempfile.mkdtemp(prefix="eden_firmware_")
                    service.seven_zip.extract_archive(candidate_path, temp_dir)
                    source_dir = self._resolve_firmware_source_dir(temp_dir, max_depth=8)
                    config.logger.info(
                        "%s firmware archive extracted: archive=%s temp_dir=%s resolved=%s",
                        self.display_name,
                        candidate_path,
                        temp_dir,
                        source_dir,
                    )
                else:
                    continue

                if not source_dir:
                    raise ValueError("解压后未找到 registered 固件目录")

                copied_count = self._copy_tree_files(source_dir, EDEN_FIRMWARE_DIR)
                if copied_count <= 0:
                    raise ValueError("未检测到可复制的固件文件")

                result.update(
                    installed=True,
                    target_dir=EDEN_FIRMWARE_DIR,
                    source_path=candidate_path,
                    file_count=copied_count,
                    message=f"{self.display_name} 固件已导入",
                )
                return result
            except Exception as exc:
                config.logger.warning(
                    "%s firmware install candidate failed: kind=%s path=%s error=%s",
                    self.display_name,
                    candidate_kind,
                    candidate_path,
                    exc,
                )
                last_error = f"{os.path.basename(candidate_path) or candidate_path}: {exc}"
            finally:
                if temp_dir:
                    shutil.rmtree(temp_dir, ignore_errors=True)

        result["message"] = f"{self.display_name} 固件导入失败: {last_error}" if last_error else f"未找到可导入的 {self.display_name} 固件"
        return result

    def apply_steam_controller_p1_bindings(
        self,
        parser: configparser.RawConfigParser,
        *,
        overwrite: bool = True,
    ) -> bool:
        if not parser.has_section("Controls"):
            parser.add_section("Controls")

        prefix = f"engine:sdl,port:{EDEN_STEAM_CONTROLLER_PORT},guid:{EDEN_STEAM_CONTROLLER_GUID}"
        changed = False

        def set_value(key: str, value: str, *, is_default: bool) -> None:
            nonlocal changed
            default_key = fr"{key}\default"
            default_value = "true" if is_default else "false"
            current_default = str(parser.get("Controls", default_key, fallback="") or "").strip()
            current_value = str(parser.get("Controls", key, fallback="") or "").strip()
            if overwrite or not current_default:
                if current_default != default_value:
                    parser.set("Controls", default_key, default_value)
                    changed = True
            if overwrite or not current_value:
                if current_value != value:
                    parser.set("Controls", key, value)
                    changed = True

        player_defaults = {
            "player_0_type": "0",
            "player_0_profile_name": "",
            "player_0_connected": "true",
            "player_0_vibration_enabled": "true",
            "player_0_vibration_strength": "100",
        }
        for key, value in player_defaults.items():
            set_value(key, value, is_default=True)

        bindings = {
            "player_0_button_a": f"{prefix},button:1",
            "player_0_button_b": f"{prefix},button:0",
            "player_0_button_x": f"{prefix},button:3",
            "player_0_button_y": f"{prefix},button:2",
            "player_0_button_lstick": f"{prefix},button:9",
            "player_0_button_rstick": f"{prefix},button:10",
            "player_0_button_l": f"{prefix},button:4",
            "player_0_button_r": f"{prefix},button:5",
            "player_0_button_zl": f"{prefix},axis:2,threshold:0.500000,invert:+",
            "player_0_button_zr": f"{prefix},axis:5,threshold:0.500000,invert:+",
            "player_0_button_plus": f"{prefix},button:7",
            "player_0_button_minus": f"{prefix},button:6",
            "player_0_button_dleft": f"{prefix},hat:0,direction:left",
            "player_0_button_dup": f"{prefix},hat:0,direction:up",
            "player_0_button_dright": f"{prefix},hat:0,direction:right",
            "player_0_button_ddown": f"{prefix},hat:0,direction:down",
            "player_0_button_slleft": f"{prefix},button:4",
            "player_0_button_srleft": f"{prefix},button:5",
            "player_0_button_home": f"{prefix},button:8",
            "player_0_button_screenshot": "[empty]",
            "player_0_button_slright": f"{prefix},button:4",
            "player_0_button_srright": f"{prefix},button:5",
            "player_0_lstick": f"{prefix},axis_x:0,axis_y:1,offset_x:-0.000000,offset_y:0.000000,invert_x:+,invert_y:+,deadzone:0.150000",
            "player_0_rstick": f"{prefix},axis_x:3,axis_y:4,offset_x:-0.000000,offset_y:0.000000,invert_x:+,invert_y:+,deadzone:0.150000",
            "player_0_motionleft": "[empty]",
            "player_0_motionright": "[empty]",
        }
        for key, value in bindings.items():
            set_value(key, value, is_default=False)

        return changed

    def _recover_inaccessible_qt_config(self) -> Dict[str, Any]:
        result = {
            "config_path": EDEN_QT_CONFIG_PATH,
            "backup_path": "",
            "recovered": False,
            "reason": "",
        }
        path = EDEN_QT_CONFIG_PATH
        if not os.path.isfile(path):
            return result
        if os.access(path, os.R_OK) and os.access(path, os.W_OK):
            return result

        backup_path = f"{path}.bak.inaccessible.{time.strftime('%Y%m%d_%H%M%S')}"
        try:
            os.replace(path, backup_path)
        except Exception as exc:
            result["reason"] = str(exc)
            return result

        result["backup_path"] = backup_path
        result["recovered"] = True
        return result

    def write_qt_config(self, *, force_reset: bool = False) -> Dict[str, Any]:
        os.makedirs(EDEN_CONFIG_DIR, mode=0o755, exist_ok=True)

        parser = configparser.RawConfigParser(interpolation=None)
        parser.optionxform = str

        existed = os.path.isfile(EDEN_QT_CONFIG_PATH)
        changed = False
        if existed:
            try:
                parser.read(EDEN_QT_CONFIG_PATH, encoding="utf-8")
            except Exception:
                parser = configparser.RawConfigParser(interpolation=None)
                parser.optionxform = str

        if not parser.has_section("System"):
            parser.add_section("System")
            changed = True
        if not parser.has_section("UI"):
            parser.add_section("UI")
            changed = True

        def set_if_needed(section: str, key: str, value: str) -> None:
            nonlocal changed
            current = str(parser.get(section, key, fallback="") or "").strip()
            if force_reset or not current:
                if current != value:
                    parser.set(section, key, value)
                    changed = True

        set_if_needed("System", r"language_index\default", "false")
        set_if_needed("System", "language_index", EDEN_SYSTEM_LANGUAGE_INDEX)
        set_if_needed("UI", r"Paths\language\default", "false")
        set_if_needed("UI", r"Paths\language", EDEN_UI_LANGUAGE)
        changed = self.apply_steam_controller_p1_bindings(parser, overwrite=force_reset) or changed

        backup_path = ""
        if existed and changed:
            backup_path = f"{EDEN_QT_CONFIG_PATH}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(EDEN_QT_CONFIG_PATH, backup_path)
        if existed and not changed:
            return {
                "config_path": EDEN_QT_CONFIG_PATH,
                "backup_path": "",
            }

        fd, tmp_path = tempfile.mkstemp(prefix="eden_qt_", suffix=".ini", dir=EDEN_CONFIG_DIR)
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                parser.write(handle, space_around_delimiters=False)
            os.replace(tmp_path, EDEN_QT_CONFIG_PATH)
            os.chmod(EDEN_QT_CONFIG_PATH, 0o600)
        except Exception:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            raise

        return {
            "config_path": EDEN_QT_CONFIG_PATH,
            "backup_path": backup_path,
        }

    def _launcher_path(self, root_dir: str) -> str:
        return ""

    def _repair_runtime_access(self, service: Any, root_dir: str, executable: str, launcher_path: str = "") -> None:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        launcher = os.path.realpath(os.path.expanduser(str(launcher_path or "").strip())) if launcher_path else ""

        try:
            _target_user, target_uid, target_gid, _target_home = service._runtime_repair_user_context()
        except Exception:
            target_uid = os.getuid()
            target_gid = os.getgid()

        exec_paths = {
            normalized
            for normalized in (app_path, launcher)
            if str(normalized or "").strip() and os.path.exists(normalized)
        }
        private_files = {
            os.path.realpath(os.path.expanduser(str(path or "").strip()))
            for path in (
                EDEN_QT_CONFIG_PATH,
                os.path.join(EDEN_KEYS_DIR, "prod.keys"),
                os.path.join(EDEN_KEYS_DIR, "title.keys"),
            )
            if str(path or "").strip()
        }

        def apply_path(path: str, *, is_dir: bool) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or not os.path.exists(normalized):
                return
            try:
                if os.geteuid() == 0:
                    os.chown(normalized, int(target_uid), int(target_gid))
            except Exception:
                pass
            try:
                if is_dir:
                    os.chmod(normalized, 0o755)
                elif normalized in exec_paths:
                    os.chmod(normalized, 0o755)
                elif normalized in private_files:
                    os.chmod(normalized, 0o600)
                else:
                    os.chmod(normalized, 0o644)
            except Exception:
                pass

        direct_dirs = [
            root,
            EDEN_CONFIG_DIR,
            EDEN_DATA_DIR,
            EDEN_KEYS_DIR,
            EDEN_FIRMWARE_DIR,
        ]
        walked_dirs: Set[str] = set()
        for base_dir in direct_dirs:
            normalized_base = os.path.realpath(os.path.expanduser(str(base_dir or "").strip()))
            if not normalized_base or not os.path.isdir(normalized_base) or normalized_base in walked_dirs:
                continue
            walked_dirs.add(normalized_base)
            apply_path(normalized_base, is_dir=True)
            for dirpath, dirnames, filenames in os.walk(normalized_base):
                apply_path(dirpath, is_dir=True)
                for name in list(dirnames):
                    apply_path(os.path.join(dirpath, name), is_dir=True)
                for name in list(filenames):
                    apply_path(os.path.join(dirpath, name), is_dir=False)

        for path in (EDEN_QT_CONFIG_PATH, app_path, launcher):
            if str(path or "").strip():
                apply_path(path, is_dir=False)

    def _bootstrap_install_impl(self, service: Any, root_dir: str, *, force_reset_config: bool) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "appimage_path": "",
            "key_targets": [],
            "firmware_target_dir": "",
            "firmware_source_path": "",
            "firmware_file_count": 0,
            "config_path": EDEN_QT_CONFIG_PATH,
            "config_backup_path": "",
            "messages": [],
            "emulator_dir_updated": False,
        }
        if not root or not os.path.isdir(root):
            result["messages"].append(f"{self.display_name} 初始化失败: 安装目录无效")
            return result

        appimage_path = service._find_first_appimage_candidate(root, max_depth=6)
        if appimage_path and os.path.isfile(appimage_path):
            result["appimage_path"] = appimage_path
            try:
                current_mode = os.stat(appimage_path).st_mode
                os.chmod(appimage_path, current_mode | 0o111)
            except Exception as exc:
                result["messages"].append(f"已找到 {self.display_name} AppImage，但设置执行权限失败: {exc}")
            try:
                service.store.set_settings(emulator_dir=appimage_path)
                result["emulator_dir_updated"] = True
            except Exception as exc:
                result["messages"].append(f"{self.display_name} 模拟器路径保存失败: {exc}")
        else:
            result["messages"].append(f"未找到 {self.display_name} AppImage，已跳过模拟器路径更新")

        try:
            os.makedirs(EDEN_KEYS_DIR, mode=0o755, exist_ok=True)
            copied_targets: List[str] = []
            seen_targets: Set[str] = set()
            for source_path in self.list_key_candidates(root, max_depth=4):
                target_name = self.resolve_key_target_name(source_path)
                if target_name in seen_targets:
                    continue
                target_path = os.path.join(EDEN_KEYS_DIR, target_name)
                shutil.copy2(source_path, target_path)
                try:
                    os.chmod(target_path, 0o600)
                except Exception:
                    pass
                copied_targets.append(target_path)
                seen_targets.add(target_name)
            result["key_targets"] = copied_targets
            if copied_targets:
                result["messages"].append(f"{self.display_name} 密钥已导入")
            else:
                result["messages"].append(f"未找到可导入的 {self.display_name} key 文件")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 密钥导入失败: {exc}")

        try:
            firmware_result = self.install_firmware(service, root)
            result["firmware_target_dir"] = str(firmware_result.get("target_dir", "") or "")
            result["firmware_source_path"] = str(firmware_result.get("source_path", "") or "")
            result["firmware_file_count"] = max(0, _safe_int(firmware_result.get("file_count", 0), 0))
            firmware_message = str(firmware_result.get("message", "") or "").strip()
            if firmware_message:
                result["messages"].append(firmware_message)
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 固件导入失败: {exc}")

        try:
            config_result = self.write_qt_config(force_reset=force_reset_config)
            result["config_path"] = str(config_result.get("config_path", EDEN_QT_CONFIG_PATH) or EDEN_QT_CONFIG_PATH)
            result["config_backup_path"] = str(config_result.get("backup_path", "") or "")
            if force_reset_config:
                result["messages"].append(f"{self.display_name} 已清理旧配置并重新写入推荐设置")
                result["messages"].append("Steam Controller 0 已重新绑定为 P1")
            else:
                result["messages"].append(f"{self.display_name} 已补齐缺失的中文与手柄默认配置")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 中文配置失败: {exc}")

        try:
            self._repair_runtime_access(service, root, appimage_path)
            result["messages"].append(f"{self.display_name} 安装目录与配置目录权限已修复为 deck 可写")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 权限修复失败: {exc}")

        return result

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        return self._bootstrap_install_impl(service, root_dir, force_reset_config=False)

    def repair_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        return self._bootstrap_install_impl(service, root_dir, force_reset_config=True)

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets = super().permission_repair_targets(service, root_dir=root_dir, exe_path=exe_path)
        seen = {str(path or "").strip() for path in targets}
        for candidate in (EDEN_CONFIG_DIR, EDEN_DATA_DIR, EDEN_KEYS_DIR, EDEN_FIRMWARE_DIR):
            normalized = os.path.realpath(os.path.expanduser(str(candidate or "").strip()))
            if not normalized or normalized in seen or not os.path.isdir(normalized):
                continue
            seen.add(normalized)
            targets.append(normalized)
        return targets

    def get_status(self, service: Any) -> Dict[str, Any]:
        status = super().get_status(service)
        exe_path = str(status.get("exe_path", "") or "").strip()
        if not exe_path or not os.path.isfile(exe_path):
            return status

        diagnostics = dict(status.get("diagnostics") or {})
        try:
            recovery = self._recover_inaccessible_qt_config()
            if bool(recovery.get("recovered")):
                rewrite = self.write_qt_config(force_reset=True)
                diagnostics["qt_config_recovered"] = {
                    "config_path": str(rewrite.get("config_path", "") or ""),
                    "backup_path": str(recovery.get("backup_path", "") or ""),
                }
            elif str(recovery.get("reason", "") or "").strip():
                diagnostics["qt_config_recovery_error"] = str(recovery.get("reason", "") or "").strip()
        except Exception as exc:
            diagnostics["qt_config_recovery_error"] = str(exc)

        status["diagnostics"] = diagnostics
        return status

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        diagnostics: Dict[str, Any] = {"checked": [], "source": "", "root_dir": "", "exe_path": ""}

        def try_dir(root_dir: str, *, source: str) -> str:
            root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
            if not root:
                return ""
            diagnostics["checked"].append({"source": source, "root_dir": root})
            if os.path.isfile(root):
                diagnostics["source"] = source
                diagnostics["root_dir"] = os.path.dirname(root)
                diagnostics["exe_path"] = root
                return root
            if not os.path.isdir(root):
                return ""
            exe = service._find_first_executable_candidate(root, max_depth=8)
            if exe and os.path.isfile(exe):
                diagnostics["source"] = source
                diagnostics["root_dir"] = root
                diagnostics["exe_path"] = exe
                return exe
            return ""

        for source, root_dir in self._iter_managed_root_candidates(service):
            exe = try_dir(root_dir, source=source)
            if exe:
                runtime_root = str(diagnostics.get("root_dir", "") or root_dir)
                try:
                    self._repair_runtime_access(service, runtime_root, exe, self._launcher_path(runtime_root))
                except Exception:
                    pass
                return exe, diagnostics

        return "", diagnostics


class DuckStationEmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=DUCKSTATION_EMULATOR_ID,
        display_name=DUCKSTATION_DISPLAY_NAME,
        package_game_id=PS1_EMULATOR_PACKAGE_GAME_ID,
        platform="ps1",
        source_name="ps1",
    )

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        escaped = str(game_path or "").replace('"', '\\"')
        base = str(launch_options or "").strip()
        if not escaped:
            return base
        return f'-batch -fullscreen "{escaped}" {base}'.strip()

    def list_bios_candidates(self, root_dir: str, max_depth: int = 4) -> List[str]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return []

        base_depth = root.count(os.sep)
        ranked: List[Tuple[Tuple[int, int, int], str]] = []
        seen: Set[str] = set()
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            for name in filenames:
                lower = str(name).lower().strip()
                if not lower:
                    continue
                if not lower.endswith((".bin", ".rom", ".bios")):
                    continue

                priority = 2
                if lower.startswith("scph"):
                    priority = 0
                elif "bios" in lower:
                    priority = 1

                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                key = candidate.lower()
                if key in seen:
                    continue
                seen.add(key)
                ranked.append(((priority, max(0, depth), len(candidate)), candidate))

        ranked.sort(key=lambda item: item[0])
        return [path for _, path in ranked]

    def list_bios_archive_candidates(self, root_dir: str, max_depth: int = 4) -> List[str]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return []

        base_depth = root.count(os.sep)
        ranked: List[Tuple[Tuple[int, int, int], str]] = []
        seen: Set[str] = set()
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            for name in filenames:
                lower = str(name).lower().strip()
                if not lower or not lower.endswith(PCSX2_BIOS_ARCHIVE_SUFFIXES):
                    continue
                if not any(token in lower for token in ("bios", "scph", "ps2", "rom")):
                    continue

                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                key = candidate.lower()
                if key in seen:
                    continue
                seen.add(key)

                priority = 2
                if "bios" in lower:
                    priority = 0
                elif "scph" in lower:
                    priority = 1
                ranked.append(((priority, max(0, depth), len(candidate)), candidate))

        ranked.sort(key=lambda item: item[0])
        return [path for _, path in ranked]

    def list_bios_archive_candidates(self, root_dir: str, max_depth: int = 4) -> List[str]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return []

        base_depth = root.count(os.sep)
        ranked: List[Tuple[Tuple[int, int, int], str]] = []
        seen: Set[str] = set()
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            for name in filenames:
                lower = str(name).lower().strip()
                if not lower or not lower.endswith(PCSX2_BIOS_ARCHIVE_SUFFIXES):
                    continue
                if not any(token in lower for token in ("bios", "scph", "ps2", "rom")):
                    continue

                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                key = candidate.lower()
                if key in seen:
                    continue
                seen.add(key)

                priority = 2
                if "bios" in lower:
                    priority = 0
                elif "scph" in lower:
                    priority = 1
                ranked.append(((priority, max(0, depth), len(candidate)), candidate))

        ranked.sort(key=lambda item: item[0])
        return [path for _, path in ranked]

    def build_controller_mapping(self) -> Dict[str, str]:
        source = "SDL-0"
        return {
            "Type": DUCKSTATION_PRIMARY_CONTROLLER_TYPE,
            "Up": f"{source}/DPadUp",
            "Right": f"{source}/DPadRight",
            "Down": f"{source}/DPadDown",
            "Left": f"{source}/DPadLeft",
            "Triangle": f"{source}/Y",
            "Circle": f"{source}/B",
            "Cross": f"{source}/A",
            "Square": f"{source}/X",
            "Select": f"{source}/Back",
            "Start": f"{source}/Start",
            "Analog": f"{source}/Guide",
            "L1": f"{source}/LeftShoulder",
            "R1": f"{source}/RightShoulder",
            "L2": f"{source}/+LeftTrigger",
            "R2": f"{source}/+RightTrigger",
            "L3": f"{source}/LeftStick",
            "R3": f"{source}/RightStick",
            "LLeft": f"{source}/-LeftX",
            "LRight": f"{source}/+LeftX",
            "LUp": f"{source}/-LeftY",
            "LDown": f"{source}/+LeftY",
            "RLeft": f"{source}/-RightX",
            "RRight": f"{source}/+RightX",
            "RUp": f"{source}/-RightY",
            "RDown": f"{source}/+RightY",
            "SmallMotor": f"{source}/SmallMotor",
            "LargeMotor": f"{source}/LargeMotor",
            "ForceAnalogOnReset": "true",
            "AnalogDPadInDigitalMode": "true",
        }

    def build_hotkeys(self) -> Dict[str, str]:
        source = "SDL-0"
        return {
            "OpenPauseMenu": f"{source}/Back & {source}/Start",
        }

    def write_settings(self, root_dir: str) -> Dict[str, Any]:
        config_root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not config_root:
            raise ValueError("DuckStation 配置目录无效")

        os.makedirs(config_root, mode=0o755, exist_ok=True)
        settings_path = os.path.join(config_root, DUCKSTATION_SETTINGS_FILENAME)
        bios_dir = os.path.join(config_root, DUCKSTATION_BIOS_DIRNAME)

        parser = configparser.RawConfigParser(interpolation=None)
        parser.optionxform = str

        existed = os.path.isfile(settings_path)
        if existed:
            parser.read(settings_path, encoding="utf-8")

        for section in ("Main", "BIOS", "InputSources", "Hotkeys", DUCKSTATION_PRIMARY_CONTROLLER_SECTION):
            if not parser.has_section(section):
                parser.add_section(section)

        parser.set("Main", "Language", DUCKSTATION_UI_LANGUAGE)
        parser.set("BIOS", "SearchDirectory", bios_dir)
        parser.set("InputSources", "SDL", "true")
        parser.set("InputSources", "SDLControllerEnhancedMode", "false")
        parser.set("InputSources", "SDLTouchpadAsPointer", "false")
        parser.set("InputSources", "SDLPS5PlayerLED", "false")

        for key, value in self.build_controller_mapping().items():
            parser.set(DUCKSTATION_PRIMARY_CONTROLLER_SECTION, key, value)
        for key, value in self.build_hotkeys().items():
            parser.set("Hotkeys", key, value)

        backup_path = ""
        if existed:
            backup_path = f"{settings_path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(settings_path, backup_path)

        fd, tmp_path = tempfile.mkstemp(prefix="duckstation_", suffix=".ini", dir=config_root)
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                parser.write(handle, space_around_delimiters=False)
            os.replace(tmp_path, settings_path)
        except Exception:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            raise

        return {
            "config_path": settings_path,
            "backup_path": backup_path,
        }

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "appimage_path": "",
            "portable_marker_path": "",
            "bios_targets": [],
            "config_path": "",
            "config_backup_path": "",
            "messages": [],
            "emulator_dir_updated": False,
        }
        if not root or not os.path.isdir(root):
            result["messages"].append(f"{self.display_name} 初始化失败: 安装目录无效")
            return result

        appimage_path = service._find_first_appimage_candidate(root, max_depth=6)
        app_root = root
        if appimage_path and os.path.isfile(appimage_path):
            result["appimage_path"] = appimage_path
            app_root = os.path.dirname(appimage_path)
            try:
                current_mode = os.stat(appimage_path).st_mode
                os.chmod(appimage_path, current_mode | 0o111)
                result["messages"].append(f"{self.display_name} AppImage 已准备就绪")
            except Exception as exc:
                result["messages"].append(f"{self.display_name} AppImage 执行权限设置失败: {exc}")
        else:
            result["messages"].append(f"未找到 {self.display_name} AppImage")

        try:
            os.makedirs(app_root, mode=0o755, exist_ok=True)
            portable_marker_path = os.path.join(app_root, DUCKSTATION_PORTABLE_MARKER)
            if not os.path.isfile(portable_marker_path):
                with open(portable_marker_path, "w", encoding="utf-8", newline="\n") as handle:
                    handle.write("")
            result["portable_marker_path"] = portable_marker_path
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 便携模式初始化失败: {exc}")

        bios_dir = os.path.join(app_root, DUCKSTATION_BIOS_DIRNAME)
        try:
            os.makedirs(bios_dir, mode=0o755, exist_ok=True)
            bios_targets: List[str] = []
            seen_targets: Set[str] = set()
            for source_path in self.list_bios_candidates(root, max_depth=4):
                target_name = os.path.basename(source_path)
                if target_name in seen_targets:
                    continue
                target_path = os.path.join(bios_dir, target_name)
                if os.path.realpath(source_path) != os.path.realpath(target_path):
                    shutil.copy2(source_path, target_path)
                try:
                    os.chmod(target_path, 0o644)
                except Exception:
                    pass
                bios_targets.append(target_path)
                seen_targets.add(target_name)
            result["bios_targets"] = bios_targets
            if bios_targets:
                result["messages"].append(f"{self.display_name} BIOS 已安装")
            else:
                result["messages"].append(f"未找到可导入的 {self.display_name} BIOS 文件")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} BIOS 安装失败: {exc}")

        try:
            config_result = self.write_settings(app_root)
            result["config_path"] = str(config_result.get("config_path", "") or "")
            result["config_backup_path"] = str(config_result.get("backup_path", "") or "")
            result["messages"].append(f"{self.display_name} 已配置为中文")
            result["messages"].append("Steam Deck 控制器映射已写入")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 配置写入失败: {exc}")

        return result

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets = super().permission_repair_targets(service, root_dir=root_dir, exe_path=exe_path)
        seen = {str(path or "").strip() for path in targets}

        def push(path: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or normalized in seen or not os.path.isdir(normalized):
                return
            seen.add(normalized)
            targets.append(normalized)

        executable = os.path.realpath(os.path.expanduser(str(exe_path or "").strip()))
        if executable and os.path.isfile(executable):
            push(os.path.dirname(executable))
        push(root_dir)
        return targets

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        diagnostics: Dict[str, Any] = {"checked": [], "source": "", "root_dir": "", "exe_path": ""}

        def try_dir(root_dir: str, *, source: str) -> str:
            root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
            if not root:
                return ""
            diagnostics["checked"].append({"source": source, "root_dir": root})
            if os.path.isfile(root) and str(root).lower().endswith(".appimage"):
                diagnostics["source"] = source
                diagnostics["root_dir"] = os.path.dirname(root)
                diagnostics["exe_path"] = root
                return root
            if not os.path.isdir(root):
                return ""
            exe = service._find_first_appimage_candidate(root, max_depth=8)
            if exe and os.path.isfile(exe):
                diagnostics["source"] = source
                diagnostics["root_dir"] = os.path.dirname(exe)
                diagnostics["exe_path"] = exe
                return exe
            return ""

        for source, root_dir in self._iter_managed_root_candidates(service):
            exe = try_dir(root_dir, source=source)
            if exe:
                return exe, diagnostics

        return "", diagnostics


class Pcsx2EmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=PCSX2_EMULATOR_ID,
        display_name=PCSX2_DISPLAY_NAME,
        package_game_id=PS2_EMULATOR_PACKAGE_GAME_ID,
        platform="ps2",
        source_name="ps2",
    )

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        escaped = str(game_path or "").replace('"', '\\"')
        base = str(launch_options or "").strip()
        if not escaped:
            return base
        return f'-fullscreen "{escaped}" {base}'.strip()

    def list_bios_candidates(self, root_dir: str, max_depth: int = 4) -> List[str]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return []

        base_depth = root.count(os.sep)
        ranked: List[Tuple[Tuple[int, int, int], str]] = []
        seen: Set[str] = set()
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            for name in filenames:
                lower = str(name).lower().strip()
                if not lower:
                    continue
                if lower.endswith(".appimage"):
                    continue
                if not lower.endswith((".bin", ".rom", ".rom1", ".rom2", ".erom", ".mec", ".nvm")):
                    continue

                priority = 3
                if lower.startswith("scph"):
                    priority = 0
                elif "bios" in lower or "ps2" in lower:
                    priority = 1
                elif lower.endswith((".rom1", ".rom2", ".erom", ".mec", ".nvm")):
                    priority = 2

                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                key = candidate.lower()
                if key in seen:
                    continue
                seen.add(key)
                ranked.append(((priority, max(0, depth), len(candidate)), candidate))

        ranked.sort(key=lambda item: item[0])
        return [path for _, path in ranked]

    def list_bios_archive_candidates(self, root_dir: str, max_depth: int = 4) -> List[str]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return []

        base_depth = root.count(os.sep)
        ranked: List[Tuple[Tuple[int, int, int], str]] = []
        seen: Set[str] = set()
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            for name in filenames:
                lower = str(name).lower().strip()
                if not lower or not lower.endswith(PCSX2_BIOS_ARCHIVE_SUFFIXES):
                    continue
                if not any(token in lower for token in ("bios", "scph", "ps2", "rom")):
                    continue

                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                key = candidate.lower()
                if key in seen:
                    continue
                seen.add(key)

                priority = 2
                if "bios" in lower:
                    priority = 0
                elif "scph" in lower:
                    priority = 1
                ranked.append(((priority, max(0, depth), len(candidate)), candidate))

        ranked.sort(key=lambda item: item[0])
        return [path for _, path in ranked]

    def build_controller_mapping(self) -> Dict[str, str]:
        source = "SDL-0"
        return {
            "Type": PCSX2_PRIMARY_CONTROLLER_TYPE,
            "InvertL": "0",
            "InvertR": "0",
            "Deadzone": "0",
            "AxisScale": "1.33",
            "LargeMotorScale": "1",
            "SmallMotorScale": "1",
            "ButtonDeadzone": "0",
            "PressureModifier": "0.5",
            "Up": f"{source}/DPadUp",
            "Right": f"{source}/DPadRight",
            "Down": f"{source}/DPadDown",
            "Left": f"{source}/DPadLeft",
            "Select": f"{source}/Back",
            "Start": f"{source}/Start",
            "L1": f"{source}/LeftShoulder",
            "L2": f"{source}/+LeftTrigger",
            "R1": f"{source}/RightShoulder",
            "R2": f"{source}/+RightTrigger",
            "L3": f"{source}/LeftStick",
            "R3": f"{source}/RightStick",
            "LUp": f"{source}/-LeftY",
            "LRight": f"{source}/+LeftX",
            "LDown": f"{source}/+LeftY",
            "LLeft": f"{source}/-LeftX",
            "RUp": f"{source}/-RightY",
            "RRight": f"{source}/+RightX",
            "RDown": f"{source}/+RightY",
            "RLeft": f"{source}/-RightX",
            "SmallMotor": f"{source}/SmallMotor",
            "LargeMotor": f"{source}/LargeMotor",
            "Analog": f"{source}/Guide",
            "Triangle": f"{source}/FaceNorth",
            "Circle": f"{source}/FaceEast",
            "Cross": f"{source}/FaceSouth",
            "Square": f"{source}/FaceWest",
        }

    def build_hotkeys(self) -> Dict[str, str]:
        source = "SDL-0"
        return {
            "ToggleFullscreen": f"{source}/Start & {source}/LeftStick",
            "LoadStateFromSlot": f"{source}/Back & {source}/LeftShoulder",
            "SaveStateToSlot": f"{source}/Back & {source}/RightShoulder",
            "ShutdownVM": f"{source}/Back & {source}/RightStick",
            "ToggleSlowMotion": f"{source}/Back & {source}/+LeftTrigger",
            "ToggleTurbo": f"{source}/Back & {source}/+RightTrigger",
            "ResetVM": f"{source}/Back & {source}/LeftStick",
            "OpenPauseMenu": f"{source}/Back & {source}/Start",
            "IncreaseUpscaleMultiplier": f"{source}/Start & {source}/DPadUp",
            "DecreaseUpscaleMultiplier": f"{source}/Start & {source}/DPadDown",
            "CycleAspectRatio": f"{source}/Start & {source}/DPadRight",
            "ToggleSoftwareRendering": f"{source}/Start & {source}/DPadLeft",
            "NextSaveStateSlot": f"{source}/Start & {source}/RightShoulder",
            "PreviousSaveStateSlot": f"{source}/Start & {source}/LeftShoulder",
            "TogglePause": f"{source}/Back & {source}/FaceSouth",
        }

    def _portable_base_root(self, appimage_path: str) -> str:
        appimage = os.path.realpath(os.path.expanduser(str(appimage_path or "").strip()))
        if not appimage:
            return ""
        return f"{appimage}{PCSX2_PORTABLE_CONFIG_SUFFIX}"

    def _config_root(self, appimage_path: str) -> str:
        base_root = self._portable_base_root(appimage_path)
        if not base_root:
            return ""
        return os.path.join(base_root, PCSX2_CONFIG_APP_DIRNAME)

    def _settings_path(self, appimage_path: str) -> str:
        config_root = self._config_root(appimage_path)
        if not config_root:
            return ""
        return os.path.join(config_root, PCSX2_INIS_DIRNAME, PCSX2_SETTINGS_FILENAME)

    def _bios_dir(self, appimage_path: str) -> str:
        config_root = self._config_root(appimage_path)
        if not config_root:
            return ""
        return os.path.join(config_root, PCSX2_BIOS_DIRNAME)

    def _portable_relative_folders(self) -> Dict[str, str]:
        return {
            "Bios": PCSX2_BIOS_DIRNAME,
            "Snapshots": "snaps",
            "Savestates": "sstates",
            "MemoryCards": "memcards",
            "Logs": "logs",
            "Cheats": "cheats",
            "Patches": "patches",
            "UserResources": "resources",
            "Cache": "cache",
            "Textures": "textures",
            "InputProfiles": "inputprofiles",
            "Videos": "videos",
            "DebuggerLayouts": "debuggerlayouts",
            "DebuggerSettings": "debuggersettings",
        }

    def _ensure_portable_dirs(self, appimage_path: str) -> Dict[str, str]:
        settings_path = self._settings_path(appimage_path)
        bios_dir = self._bios_dir(appimage_path)
        config_root = self._config_root(appimage_path)
        portable_root = self._portable_base_root(appimage_path)
        if not settings_path or not bios_dir or not config_root or not portable_root:
            raise ValueError("PCSX2 配置目录无效")

        inis_dir = os.path.dirname(settings_path)
        runtime_dirs = {
            "portable_config_root": portable_root,
            "config_root": config_root,
            "inis_dir": inis_dir,
            "bios_dir": bios_dir,
            "memcards_dir": os.path.join(config_root, "memcards"),
            "savestates_dir": os.path.join(config_root, "sstates"),
            "snapshots_dir": os.path.join(config_root, "snaps"),
            "logs_dir": os.path.join(config_root, "logs"),
            "cheats_dir": os.path.join(config_root, "cheats"),
            "patches_dir": os.path.join(config_root, "patches"),
            "resources_dir": os.path.join(config_root, "resources"),
            "cache_dir": os.path.join(config_root, "cache"),
            "textures_dir": os.path.join(config_root, "textures"),
            "input_profiles_dir": os.path.join(config_root, "inputprofiles"),
            "videos_dir": os.path.join(config_root, "videos"),
            "debugger_layouts_dir": os.path.join(inis_dir, "debuggerlayouts"),
            "debugger_settings_dir": os.path.join(inis_dir, "debuggersettings"),
        }

        for path in runtime_dirs.values():
            if str(path or "").strip():
                os.makedirs(path, mode=0o755, exist_ok=True)
        return runtime_dirs

    def write_settings(self, appimage_path: str) -> Dict[str, Any]:
        settings_path = self._settings_path(appimage_path)
        runtime_dirs = self._ensure_portable_dirs(appimage_path)
        config_root = str(runtime_dirs.get("config_root", "") or "")
        inis_dir = str(runtime_dirs.get("inis_dir", "") or "")
        bios_dir = str(runtime_dirs.get("bios_dir", "") or "")
        portable_root = str(runtime_dirs.get("portable_config_root", "") or "")
        if not settings_path or not config_root or not inis_dir or not bios_dir or not portable_root:
            raise ValueError("PCSX2 配置目录无效")

        parser = configparser.RawConfigParser(interpolation=None, strict=False)
        parser.optionxform = str

        existed = os.path.isfile(settings_path)
        parse_failed = False
        if existed:
            try:
                parser.read(settings_path, encoding="utf-8")
            except configparser.Error:
                parser = configparser.RawConfigParser(interpolation=None, strict=False)
                parser.optionxform = str
                parse_failed = True

        for section in (
            "UI",
            "Folders",
            "MemoryCards",
            "InputSources",
            "Pad",
            "Hotkeys",
            PCSX2_PRIMARY_CONTROLLER_SECTION,
            "EmuCore/GS",
        ):
            if not parser.has_section(section):
                parser.add_section(section)

        parser.set("UI", "Language", PCSX2_UI_LANGUAGE)
        parser.set("UI", "SettingsVersion", "1")
        parser.set("UI", "SetupWizardIncomplete", "false")
        parser.set("UI", "PreferEnglishGameList", "false")
        parser.set("UI", "StartFullscreen", "true")
        parser.set("UI", "Theme", "darkfusionblue")
        parser.set("UI", "InhibitScreensaver", "true")
        parser.set("UI", "ConfirmShutdown", "true")

        for key, value in self._portable_relative_folders().items():
            parser.set("Folders", key, value)

        parser.set("MemoryCards", "Slot1_Enable", "true")
        parser.set("MemoryCards", "Slot1_Filename", "Mcd001.ps2")
        parser.set("MemoryCards", "Slot2_Enable", "true")
        parser.set("MemoryCards", "Slot2_Filename", "Mcd002.ps2")
        parser.set("MemoryCards", "Multitap1_Slot2_Enable", "false")
        parser.set("MemoryCards", "Multitap1_Slot2_Filename", "Mcd-Multitap1-Slot02.ps2")
        parser.set("MemoryCards", "Multitap1_Slot3_Enable", "false")
        parser.set("MemoryCards", "Multitap1_Slot3_Filename", "Mcd-Multitap1-Slot03.ps2")
        parser.set("MemoryCards", "Multitap1_Slot4_Enable", "false")
        parser.set("MemoryCards", "Multitap1_Slot4_Filename", "Mcd-Multitap1-Slot04.ps2")
        parser.set("MemoryCards", "Multitap2_Slot2_Enable", "false")
        parser.set("MemoryCards", "Multitap2_Slot2_Filename", "Mcd-Multitap2-Slot02.ps2")
        parser.set("MemoryCards", "Multitap2_Slot3_Enable", "false")
        parser.set("MemoryCards", "Multitap2_Slot3_Filename", "Mcd-Multitap2-Slot03.ps2")
        parser.set("MemoryCards", "Multitap2_Slot4_Enable", "false")
        parser.set("MemoryCards", "Multitap2_Slot4_Filename", "Mcd-Multitap2-Slot04.ps2")

        parser.set("InputSources", "Keyboard", "true")
        parser.set("InputSources", "Mouse", "true")
        parser.set("InputSources", "SDL", "true")
        parser.set("InputSources", "SDLControllerEnhancedMode", "true")
        parser.set("InputSources", "SDLPS5PlayerLED", "true")

        parser.set("Pad", "MultitapPort1", "false")
        parser.set("Pad", "MultitapPort2", "false")
        parser.set("Pad", "PointerXScale", "8")
        parser.set("Pad", "PointerYScale", "8")

        for key, value in self.build_controller_mapping().items():
            parser.set(PCSX2_PRIMARY_CONTROLLER_SECTION, key, value)
        for key, value in self.build_hotkeys().items():
            parser.set("Hotkeys", key, value)

        # Ensure the portable runtime can load bundled texture translation packs.
        # Force Vulkan so lsfg-vk has a stable graphics backend to hook into.
        parser.set("EmuCore/GS", "Renderer", PCSX2_RENDERER_VULKAN)
        parser.set("EmuCore/GS", "DumpReplaceableTextures", "false")
        parser.set("EmuCore/GS", "DumpReplaceableMipmaps", "false")
        parser.set("EmuCore/GS", "DumpTexturesWithFMVActive", "false")
        parser.set("EmuCore/GS", "DumpDirectTextures", "true")
        parser.set("EmuCore/GS", "DumpPaletteTextures", "true")
        parser.set("EmuCore/GS", "LoadTextureReplacements", "true")
        parser.set("EmuCore/GS", "LoadTextureReplacementsAsync", "false")
        parser.set("EmuCore/GS", "PrecacheTextureReplacements", "true")

        backup_path = ""
        if existed:
            backup_path = f"{settings_path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(settings_path, backup_path)

        fd, tmp_path = tempfile.mkstemp(prefix="pcsx2_", suffix=".ini", dir=inis_dir)
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                parser.write(handle)
            os.replace(tmp_path, settings_path)
        except Exception:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            raise

        return {
            "portable_config_root": portable_root,
            "config_root": config_root,
            "config_path": settings_path,
            "bios_dir": bios_dir,
            "backup_path": backup_path,
            "parse_failed": parse_failed,
        }

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "appimage_path": "",
            "portable_config_root": "",
            "bios_targets": [],
            "config_path": "",
            "config_backup_path": "",
            "messages": [],
            "emulator_dir_updated": False,
        }
        if not root or not os.path.isdir(root):
            result["messages"].append(f"{self.display_name} 初始化失败: 安装目录无效")
            return result

        appimage_path = service._find_first_appimage_candidate(root, max_depth=6)
        if appimage_path and os.path.isfile(appimage_path):
            result["appimage_path"] = appimage_path
            try:
                current_mode = os.stat(appimage_path).st_mode
                os.chmod(appimage_path, current_mode | 0o111)
                result["messages"].append(f"{self.display_name} AppImage 已准备就绪")
            except Exception as exc:
                result["messages"].append(f"{self.display_name} AppImage 执行权限设置失败: {exc}")
        else:
            result["messages"].append(f"未找到 {self.display_name} AppImage")
            return result

        try:
            config_result = self.write_settings(appimage_path)
            bios_dir = str(config_result.get("bios_dir", "") or "")
            result["portable_config_root"] = str(config_result.get("portable_config_root", "") or "")
            result["config_path"] = str(config_result.get("config_path", "") or "")
            result["config_backup_path"] = str(config_result.get("backup_path", "") or "")
            if bios_dir:
                os.makedirs(bios_dir, mode=0o755, exist_ok=True)
                bios_targets: List[str] = []
                seen_targets: Set[str] = set()
                archive_errors: List[str] = []

                def copy_bios_candidates(source_root: str, *, depth: int) -> None:
                    for source_path in self.list_bios_candidates(source_root, max_depth=depth):
                        target_name = os.path.basename(source_path)
                        if not target_name or target_name in seen_targets:
                            continue
                        target_path = os.path.join(bios_dir, target_name)
                        if os.path.realpath(source_path) != os.path.realpath(target_path):
                            shutil.copy2(source_path, target_path)
                        try:
                            os.chmod(target_path, 0o644)
                        except Exception:
                            pass
                        bios_targets.append(target_path)
                        seen_targets.add(target_name)

                copy_bios_candidates(root, depth=4)

                if not bios_targets:
                    for archive_path in self.list_bios_archive_candidates(root, max_depth=4):
                        temp_dir = ""
                        try:
                            temp_dir = tempfile.mkdtemp(prefix="pcsx2_bios_")
                            service.seven_zip.extract_archive(archive_path, temp_dir)
                            copy_bios_candidates(temp_dir, depth=6)
                            if bios_targets:
                                break
                        except Exception as exc:
                            archive_errors.append(f"{os.path.basename(archive_path) or archive_path}: {exc}")
                        finally:
                            if temp_dir:
                                shutil.rmtree(temp_dir, ignore_errors=True)

                result["bios_targets"] = bios_targets
                if bios_targets:
                    result["messages"].append(f"{self.display_name} BIOS 已安装")
                elif archive_errors:
                    result["messages"].append(f"{self.display_name} BIOS 安装失败: {archive_errors[0]}")
                else:
                    result["messages"].append(f"未找到可导入的 {self.display_name} BIOS 文件")
            result["messages"].append(f"{self.display_name} 已配置为中文")
            result["messages"].append("Steam Deck 控制器映射已写入")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 配置写入失败: {exc}")

        return result

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets = super().permission_repair_targets(service, root_dir=root_dir, exe_path=exe_path)
        seen = {str(path or "").strip() for path in targets}

        def push(path: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or normalized in seen or not os.path.isdir(normalized):
                return
            seen.add(normalized)
            targets.append(normalized)

        executable = os.path.realpath(os.path.expanduser(str(exe_path or "").strip()))
        push(root_dir)
        if executable and os.path.isfile(executable):
            push(os.path.dirname(executable))
            push(self._portable_base_root(executable))
            push(self._config_root(executable))
            push(self._bios_dir(executable))
        return targets

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        diagnostics: Dict[str, Any] = {"checked": [], "source": "", "root_dir": "", "exe_path": ""}

        def try_dir(root_dir: str, *, source: str) -> str:
            root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
            if not root:
                return ""
            diagnostics["checked"].append({"source": source, "root_dir": root})
            if os.path.isfile(root) and str(root).lower().endswith(".appimage"):
                diagnostics["source"] = source
                diagnostics["root_dir"] = os.path.dirname(root)
                diagnostics["exe_path"] = root
                return root
            if not os.path.isdir(root):
                return ""
            exe = service._find_first_appimage_candidate(root, max_depth=8)
            if exe and os.path.isfile(exe):
                diagnostics["source"] = source
                diagnostics["root_dir"] = os.path.dirname(exe)
                diagnostics["exe_path"] = exe
                return exe
            return ""

        for source, root_dir in self._iter_managed_root_candidates(service):
            exe = try_dir(root_dir, source=source)
            if exe:
                return exe, diagnostics

        return "", diagnostics


class PpssppEmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=PPSSPP_EMULATOR_ID,
        display_name=PPSSPP_DISPLAY_NAME,
        package_game_id=PSP_EMULATOR_PACKAGE_GAME_ID,
        platform="psp",
        source_name="psp",
    )

    def _append_config_path(self, exe_path: str = "", root_dir: str = "") -> str:
        exe = os.path.realpath(os.path.expanduser(str(exe_path or "").strip())) if exe_path else ""
        if exe and os.path.isfile(exe):
            return os.path.join(os.path.dirname(exe), PPSSPP_APPEND_CONFIG_FILENAME)
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip())) if root_dir else ""
        if root:
            return os.path.join(root, PPSSPP_APPEND_CONFIG_FILENAME)
        return ""

    def _system_config_dir_candidates(self, exe_path: str = "", root_dir: str = "") -> List[str]:
        candidates: List[str] = []
        seen: Set[str] = set()

        def push(path: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or normalized in seen:
                return
            seen.add(normalized)
            candidates.append(normalized)

        exe = os.path.realpath(os.path.expanduser(str(exe_path or "").strip())) if exe_path else ""
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip())) if root_dir else ""
        target = exe or root
        lower_target = str(target or "").lower()

        if lower_target and (
            "/.var/app/org.ppsspp.ppsspp/" in lower_target
            or "/flatpak/app/org.ppsspp.ppsspp/" in lower_target
            or "/exports/bin/org.ppsspp.ppsspp" in lower_target
        ):
            push(PPSSPP_FLATPAK_SYSTEM_DIR)
        else:
            push(PPSSPP_STANDARD_SYSTEM_DIR)

        # If the chosen runtime changes in the future, keeping the standard path as a
        # fallback prevents managed installs from silently reusing stale broken mappings.
        if PPSSPP_STANDARD_SYSTEM_DIR not in seen:
            push(PPSSPP_STANDARD_SYSTEM_DIR)
        if PPSSPP_FLATPAK_SYSTEM_DIR not in seen and "/org.ppsspp.ppsspp" in lower_target:
            push(PPSSPP_FLATPAK_SYSTEM_DIR)

        return candidates

    def _build_common_launch_prefix(self, *, root_dir: str = "", exe_path: str = "") -> str:
        # PPSSPP's append config is useful for one-time bootstrap defaults, but
        # keeping it in every launch option makes legacy keys win over the user's
        # own saved settings on the next boot. Only keep the fullscreen flag in
        # generated launch options and repair old append configs separately.
        return "--fullscreen"

    def extend_package_launch_options(self, launch_options: str, *, root_dir: str = "", exe_path: str = "") -> str:
        base = str(launch_options or "").strip()
        prefix = self._build_common_launch_prefix(root_dir=root_dir, exe_path=exe_path)
        return f"{prefix} {base}".strip() if prefix else base

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        base = self.extend_package_launch_options(launch_options, root_dir=root_dir, exe_path=exe_path)
        escaped = str(game_path or "").replace('"', '\\"')
        if not escaped:
            return base
        return f'"{escaped}" {base}'.strip()

    def write_append_config(self, exe_path: str, *, force_reset: bool = False) -> Dict[str, Any]:
        executable = os.path.realpath(os.path.expanduser(str(exe_path or "").strip()))
        if not executable:
            raise ValueError("PPSSPP 可执行文件无效")
        config_path = self._append_config_path(exe_path=executable)
        if not config_path:
            raise ValueError("PPSSPP 配置文件路径无效")
        target_uid, target_gid, target_mode = _resolve_user_file_owner_and_mode(config_path, default_mode=0o644)

        os.makedirs(os.path.dirname(config_path), mode=0o755, exist_ok=True)
        parser = configparser.RawConfigParser(interpolation=None, strict=False)
        parser.optionxform = str
        existed = os.path.isfile(config_path)
        changed = not existed
        if existed:
            try:
                parser.read(config_path, encoding="utf-8-sig")
            except configparser.Error:
                parser = configparser.RawConfigParser(interpolation=None, strict=False)
                parser.optionxform = str
                changed = True

        # Keep the legacy append config file minimal and input-agnostic.
        # Older plugin versions wrote Control and fullscreen keys here, which
        # caused PPSSPP to appear unable to save those options after restart.
        allowed_general_keys = {"Language"}
        extra_sections = [section for section in list(parser.sections()) if section != "General"]
        general_keys = set(parser.options("General")) if parser.has_section("General") else set()
        if force_reset or extra_sections or any(key not in allowed_general_keys for key in general_keys):
            for section in list(parser.sections()):
                parser.remove_section(section)
            changed = True

        for section in ("General",):
            if not parser.has_section(section):
                parser.add_section(section)
                changed = True

        current_language = str(parser.get("General", "Language", fallback="") or "").strip()
        if force_reset or not current_language:
            if current_language != PPSSPP_UI_LANGUAGE:
                parser.set("General", "Language", PPSSPP_UI_LANGUAGE)
                changed = True

        backup_path = ""
        if existed and changed:
            backup_path = f"{config_path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(config_path, backup_path)
        if existed and not changed:
            return {
                "config_path": config_path,
                "backup_path": "",
            }

        fd, tmp_path = tempfile.mkstemp(prefix="ppsspp_", suffix=".ini", dir=os.path.dirname(config_path))
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                parser.write(handle, space_around_delimiters=False)
            os.replace(tmp_path, config_path)
            _apply_owner_and_mode(config_path, uid=target_uid, gid=target_gid, mode=target_mode)
        except Exception:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            raise

        return {
            "config_path": config_path,
            "backup_path": backup_path,
        }

    def get_status(self, service: Any) -> Dict[str, Any]:
        status = super().get_status(service)
        exe_path = str(status.get("exe_path", "") or "").strip()
        if not exe_path or not os.path.isfile(exe_path):
            return status

        diagnostics = dict(status.get("diagnostics") or {})
        # Narrow legacy migration only: sanitize the old append config and
        # remove exact legacy Freedeck control overrides, without touching
        # user-owned PPSSPP settings.
        try:
            repair = self.write_append_config(exe_path)
            if str(repair.get("backup_path", "") or "").strip():
                diagnostics["append_config_migrated"] = {
                    "config_path": str(repair.get("config_path", "") or ""),
                    "backup_path": str(repair.get("backup_path", "") or ""),
                }
        except Exception as exc:
            diagnostics["append_config_migration_error"] = str(exc)
        try:
            controls_result = self.clear_controller_overrides(exe_path=exe_path)
            control_targets = controls_result.get("targets") if isinstance(controls_result, dict) else []
            if control_targets:
                diagnostics["control_mapping_repaired"] = control_targets
        except Exception as exc:
            diagnostics["control_mapping_migration_error"] = str(exc)
        try:
            access_result = self.repair_runtime_access(exe_path=exe_path)
            repaired_paths = access_result.get("paths") if isinstance(access_result, dict) else []
            if repaired_paths:
                diagnostics["runtime_access_repaired"] = list(repaired_paths)
        except Exception as exc:
            diagnostics["runtime_access_repair_error"] = str(exc)

        status["diagnostics"] = diagnostics
        return status

    def clear_controller_overrides(self, exe_path: str = "", root_dir: str = "") -> Dict[str, Any]:
        targets: List[Dict[str, str]] = []

        for system_dir in self._system_config_dir_candidates(exe_path=exe_path, root_dir=root_dir):
            if not system_dir:
                continue
            controls_path = os.path.join(system_dir, "controls.ini")
            target_uid, target_gid, target_mode = _resolve_user_file_owner_and_mode(controls_path, default_mode=0o644)
            parser = configparser.RawConfigParser(interpolation=None, strict=False)
            parser.optionxform = str
            existed = os.path.isfile(controls_path)
            if existed:
                try:
                    parser.read(controls_path, encoding="utf-8-sig")
                except configparser.Error:
                    parser = configparser.RawConfigParser(interpolation=None, strict=False)
                    parser.optionxform = str
            if not parser.has_section("ControlMapping"):
                parser.add_section("ControlMapping")

            existing_mapping = {key: str(value or "").strip() for key, value in parser.items("ControlMapping")}
            legacy_keys_present = [key for key in PPSSPP_DECK_CONTROL_DEFAULTS.keys() if key in existing_mapping]
            exact_legacy_match = all(
                str(existing_mapping.get(key, "") or "").strip() == str(expected_value or "").strip()
                for key, expected_value in PPSSPP_DECK_CONTROL_DEFAULTS.items()
            ) and len(legacy_keys_present) == len(PPSSPP_DECK_CONTROL_DEFAULTS)

            template_mapping = self._load_emudeck_controller_mapping()
            missing_required_keys = [
                key
                for key in PPSSPP_REQUIRED_CONTROL_KEYS
                if not str(existing_mapping.get(key, "") or "").strip()
            ]
            if not existed and not template_mapping:
                continue
            if not exact_legacy_match and not missing_required_keys:
                continue

            changed = False
            action = "merged_missing_emudeck_controls"
            if exact_legacy_match:
                action = "replaced_legacy_freedeck_controls_with_emudeck"
                for key, expected_value in template_mapping.items():
                    next_value = str(expected_value or "").strip()
                    if not next_value:
                        continue
                    if str(existing_mapping.get(key, "") or "").strip() != next_value:
                        parser.set("ControlMapping", key, next_value)
                        changed = True
            else:
                for key in missing_required_keys:
                    next_value = str(template_mapping.get(key, "") or "").strip()
                    if not next_value:
                        continue
                    parser.set("ControlMapping", key, next_value)
                    changed = True

            if not changed:
                continue

            backup_path = ""
            if existed:
                backup_path = f"{controls_path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
                shutil.copy2(controls_path, backup_path)

            fd, tmp_path = tempfile.mkstemp(prefix="ppsspp_controls_", suffix=".ini", dir=os.path.dirname(controls_path))
            try:
                with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                    parser.write(handle, space_around_delimiters=False)
                os.replace(tmp_path, controls_path)
                _apply_owner_and_mode(controls_path, uid=target_uid, gid=target_gid, mode=target_mode)
            except Exception:
                try:
                    os.remove(tmp_path)
                except Exception:
                    pass
                raise

            targets.append(
                {
                    "controls_path": controls_path,
                    "backup_path": backup_path,
                    "action": action,
                }
            )

        return {
            "targets": targets,
        }

    def _load_emudeck_controller_mapping(self) -> Dict[str, str]:
        parser = configparser.RawConfigParser(interpolation=None, strict=False)
        parser.optionxform = str
        if os.path.isfile(PPSSPP_EMUDECK_TEMPLATE_CONTROLS_PATH):
            try:
                parser.read(PPSSPP_EMUDECK_TEMPLATE_CONTROLS_PATH, encoding="utf-8-sig")
            except configparser.Error:
                parser = configparser.RawConfigParser(interpolation=None, strict=False)
                parser.optionxform = str
        if parser.has_section("ControlMapping"):
            loaded = {
                str(key or "").strip(): str(value or "").strip()
                for key, value in parser.items("ControlMapping")
                if str(key or "").strip() and str(value or "").strip()
            }
            if loaded:
                return loaded
        return {key: str(value or "").strip() for key, value in PPSSPP_EMUDECK_CONTROL_DEFAULTS.items()}

    def repair_runtime_access(self, exe_path: str = "", root_dir: str = "") -> Dict[str, Any]:
        repaired_paths: List[str] = []
        try:
            info = pwd.getpwnam("deck")
            target_uid = int(info.pw_uid)
            target_gid = int(info.pw_gid)
        except Exception:
            target_uid = os.getuid()
            target_gid = os.getgid()

        def apply_path(path: str, *, is_dir: bool) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or not os.path.exists(normalized):
                return
            try:
                if os.geteuid() == 0:
                    os.chown(normalized, target_uid, target_gid)
            except Exception:
                pass
            try:
                os.chmod(normalized, 0o755 if is_dir else 0o644)
            except Exception:
                pass

        append_path = self._append_config_path(exe_path=exe_path, root_dir=root_dir)
        if append_path and os.path.isfile(append_path):
            apply_path(os.path.dirname(append_path), is_dir=True)
            apply_path(append_path, is_dir=False)
            repaired_paths.append(append_path)

        for system_dir in self._system_config_dir_candidates(exe_path=exe_path, root_dir=root_dir):
            normalized_dir = os.path.realpath(os.path.expanduser(str(system_dir or "").strip()))
            if not normalized_dir or not os.path.isdir(normalized_dir):
                continue
            ancestor = normalized_dir
            for _ in range(3):
                apply_path(ancestor, is_dir=True)
                parent = os.path.dirname(ancestor)
                if not parent or parent == ancestor:
                    break
                ancestor = parent
            for dirpath, dirnames, filenames in os.walk(normalized_dir, topdown=True, followlinks=False):
                apply_path(dirpath, is_dir=True)
                for name in list(dirnames):
                    apply_path(os.path.join(dirpath, name), is_dir=True)
                for name in list(filenames):
                    apply_path(os.path.join(dirpath, name), is_dir=False)
            repaired_paths.append(normalized_dir)

        return {
            "paths": repaired_paths,
        }

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "exe_path": "",
            "config_path": "",
            "config_backup_path": "",
            "messages": [],
            "emulator_dir_updated": False,
        }
        if not root or not os.path.isdir(root):
            result["messages"].append(f"{self.display_name} 初始化失败: 安装目录无效")
            return result

        exe_path = self._find_executable(root)
        if exe_path and os.path.isfile(exe_path):
            result["exe_path"] = exe_path
            try:
                current_mode = os.stat(exe_path).st_mode
                os.chmod(exe_path, current_mode | 0o111)
                result["messages"].append(f"{self.display_name} 可执行文件已准备就绪")
            except Exception as exc:
                result["messages"].append(f"{self.display_name} 执行权限设置失败: {exc}")
        else:
            result["messages"].append(f"未找到 {self.display_name} 可执行文件")
            return result

        try:
            config_result = self.write_append_config(exe_path)
            result["config_path"] = str(config_result.get("config_path", "") or "")
            result["config_backup_path"] = str(config_result.get("backup_path", "") or "")
            result["messages"].append(f"{self.display_name} 已补齐缺失的推荐配置")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 配置写入失败: {exc}")

        try:
            controls_result = self.clear_controller_overrides(exe_path=exe_path, root_dir=root)
            control_targets = controls_result.get("targets") if isinstance(controls_result, dict) else []
            if control_targets:
                result["messages"].append("已按 EmuDeck 模板修复或补齐 PPSSPP 手柄映射")
            else:
                result["messages"].append("未发现需要修复的 PPSSPP 手柄映射")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 手柄映射修复失败: {exc}")

        try:
            access_result = self.repair_runtime_access(exe_path=exe_path, root_dir=root)
            access_targets = access_result.get("paths") if isinstance(access_result, dict) else []
            if access_targets:
                result["messages"].append(f"{self.display_name} 安装目录与配置目录权限已修复为 deck 可写")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 权限修复失败: {exc}")

        return result

    def repair_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        result = self.bootstrap_install(service, root_dir)
        exe_path = str(result.get("exe_path", "") or "").strip()
        if exe_path and os.path.isfile(exe_path):
            try:
                config_result = self.write_append_config(exe_path, force_reset=True)
                result["config_path"] = str(config_result.get("config_path", "") or result.get("config_path", "") or "")
                result["config_backup_path"] = str(config_result.get("backup_path", "") or result.get("config_backup_path", "") or "")
                result.setdefault("messages", []).append(f"{self.display_name} 已清理旧附加配置并重新写入推荐值")
            except Exception as exc:
                result.setdefault("messages", []).append(f"{self.display_name} 旧附加配置清理失败: {exc}")
        try:
            access_result = self.repair_runtime_access(exe_path=exe_path, root_dir=root_dir)
            access_targets = access_result.get("paths") if isinstance(access_result, dict) else []
            if access_targets:
                result.setdefault("messages", []).append(f"{self.display_name} 配置目录权限已重新修复为 deck 可写")
        except Exception as exc:
            result.setdefault("messages", []).append(f"{self.display_name} 配置目录权限重修失败: {exc}")
        return result

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets = super().permission_repair_targets(service, root_dir=root_dir, exe_path=exe_path)
        seen = {str(path or "").strip() for path in targets}
        for system_dir in self._system_config_dir_candidates(exe_path=exe_path, root_dir=root_dir):
            current = os.path.realpath(os.path.expanduser(str(system_dir or "").strip()))
            for _ in range(3):
                if not current or current in seen or not os.path.isdir(current):
                    break
                seen.add(current)
                targets.append(current)
                parent = os.path.dirname(current)
                if not parent or parent == current:
                    break
                current = parent
        return targets

    def _find_executable(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return ""

        best_path = ""
        best_rank: Tuple[int, int, int, int] = (99, 99, 99, 99999)
        base_depth = root.count(os.sep)
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= 8:
                dirnames[:] = []

            for name in filenames:
                lower = str(name or "").strip().lower()
                if not lower:
                    continue
                is_appimage = lower.endswith(".appimage")
                stem = os.path.splitext(lower)[0] if is_appimage else lower
                if not any(token in stem for token in PPSSPP_EXECUTABLE_BASENAMES):
                    continue
                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                rank = (
                    0 if is_appimage else 1,
                    0 if stem == "ppssppsdl" else 1 if stem == "ppssppqt" else 2,
                    max(0, depth),
                    len(candidate),
                )
                if rank < best_rank:
                    best_rank = rank
                    best_path = candidate
        return best_path

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        diagnostics: Dict[str, Any] = {"checked": [], "source": "", "root_dir": "", "exe_path": ""}

        def try_dir(root_dir: str, *, source: str) -> str:
            root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
            if not root:
                return ""
            diagnostics["checked"].append({"source": source, "root_dir": root})
            if os.path.isfile(root):
                lower = str(root).lower()
                stem = os.path.splitext(os.path.basename(lower))[0]
                if lower.endswith(".appimage") or any(token in stem for token in PPSSPP_EXECUTABLE_BASENAMES):
                    diagnostics["source"] = source
                    diagnostics["root_dir"] = os.path.dirname(root)
                    diagnostics["exe_path"] = root
                    return root
            if not os.path.isdir(root):
                return ""
            exe = self._find_executable(root)
            if exe and os.path.isfile(exe):
                diagnostics["source"] = source
                diagnostics["root_dir"] = os.path.dirname(exe)
                diagnostics["exe_path"] = exe
                return exe
            return ""

        for source, root_dir in self._iter_managed_root_candidates(service):
            exe = try_dir(root_dir, source=source)
            if exe:
                return exe, diagnostics

        return "", diagnostics


class Rpcs3EmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=RPCS3_EMULATOR_ID,
        display_name=RPCS3_DISPLAY_NAME,
        package_game_id=PS3_EMULATOR_PACKAGE_GAME_ID,
        platform="ps3",
        source_name="ps3",
    )

    def extend_package_launch_options(self, launch_options: str, *, root_dir: str = "", exe_path: str = "") -> str:
        base = str(launch_options or "").strip()
        return base

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets = super().permission_repair_targets(service, root_dir=root_dir, exe_path=exe_path)
        normalized = os.path.realpath(os.path.expanduser(str(RPCS3_CONFIG_DIR or "").strip()))
        if normalized and os.path.isdir(normalized) and normalized not in {str(path or "").strip() for path in targets}:
            targets.append(normalized)
        return targets

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        base = str(launch_options or "").strip()
        escaped = str(game_path or "").replace('"', '\\"')
        upper_game_path = str(game_path or "").upper()
        # MGS4 relies on a multi-stage launch/install flow. Forcing RPCS3 into
        # no-gui mode can leave the title stuck on a black screen after the
        # bootstrap SELF hands off to the main executable.
        if "BLUS30109" in upper_game_path or "BLES00246" in upper_game_path:
            if not escaped:
                return f"--fullscreen {base}".strip()
            return f'--fullscreen "{escaped}" {base}'.strip()
        if not escaped:
            return f"--no-gui --fullscreen {base}".strip()
        return f'--no-gui --fullscreen "{escaped}" {base}'.strip()

    def _launcher_path(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        return os.path.join(root, RPCS3_LAUNCHER_FILENAME)

    def _find_primary_executable(self, root_dir: str, max_depth: int = 6) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return ""

        best_path = ""
        best_rank: Tuple[int, int, int, int] = (99, 99, 999, 99999)
        base_depth = root.count(os.sep)
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            for name in filenames:
                lower = str(name or "").strip().lower()
                if not lower:
                    continue
                if "rpcs3" not in lower:
                    continue
                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                is_appimage = lower.endswith(".appimage")
                is_exec = os.access(candidate, os.X_OK)
                if not is_appimage and not is_exec:
                    continue
                rank = (
                    0 if is_appimage else 1,
                    0 if lower in {"rpcs3.appimage", "rpcs3"} else 1,
                    max(0, depth),
                    len(candidate),
                )
                if rank < best_rank:
                    best_rank = rank
                    best_path = candidate
        return best_path

    def _find_executable(self, root_dir: str, max_depth: int = 6) -> str:
        executable = self._find_primary_executable(root_dir, max_depth=max_depth)
        if executable and os.path.isfile(executable):
            return executable
        launcher_path = self._launcher_path(root_dir)
        if launcher_path and os.path.isfile(launcher_path) and os.access(launcher_path, os.X_OK):
            return launcher_path
        return ""

    def _write_launcher(self, root_dir: str, executable: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        if not root or not os.path.isdir(root) or not app_path or not os.path.isfile(app_path):
            return ""

        launcher_path = self._launcher_path(root)
        dev_hdd0_root = self._resolve_vfs_mount("/dev_hdd0/") or os.path.join(RPCS3_CONFIG_DIR, "dev_hdd0")
        hdd0_user_root = os.path.join(dev_hdd0_root, "home", RPCS3_DEFAULT_USER_ID)
        script_text = "\n".join(
            [
                "#!/usr/bin/env bash",
                "set -u",
                f'ROOT_DIR="{root}"',
                f'APP_PATH="{app_path}"',
                f'DEV_HDD0_ROOT="{dev_hdd0_root}"',
                f'HDD0_USER_ROOT="{hdd0_user_root}"',
                'uid="$(id -u)"',
                'runtime_dir="${XDG_RUNTIME_DIR:-/run/user/$uid}"',
                'if [ -d "$runtime_dir" ]; then',
                '  export XDG_RUNTIME_DIR="$runtime_dir"',
                '  if [ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ] && [ -S "$runtime_dir/bus" ]; then',
                '    export DBUS_SESSION_BUS_ADDRESS="unix:path=$runtime_dir/bus"',
                "  fi",
                '  if [ -z "${GAMESCOPE_WAYLAND_DISPLAY:-}" ] && [ -S "$runtime_dir/gamescope-0" ]; then',
                '    export GAMESCOPE_WAYLAND_DISPLAY="gamescope-0"',
                "  fi",
                '  if [ -z "${WAYLAND_DISPLAY:-}" ] && [ -n "${GAMESCOPE_WAYLAND_DISPLAY:-}" ]; then',
                '    export WAYLAND_DISPLAY="$GAMESCOPE_WAYLAND_DISPLAY"',
                "  fi",
                '  if [ -z "${WAYLAND_DISPLAY:-}" ] && [ -S "$runtime_dir/wayland-0" ]; then',
                '    export WAYLAND_DISPLAY="wayland-0"',
                "  fi",
                "fi",
                'if [ -z "${DISPLAY:-}" ] && [ -S /tmp/.X11-unix/X0 ]; then',
                '  export DISPLAY=":0"',
                "fi",
                'mkdir -p "$HDD0_USER_ROOT/trophy"',
                'mkdir -p "$HDD0_USER_ROOT/savedata"',
                'mkdir -p "$HDD0_USER_ROOT/exdata"',
                'mkdir -p "$DEV_HDD0_ROOT/game"',
                'mkdir -p "$DEV_HDD0_ROOT/disc"',
                'firmware_ready="0"',
                'if [ -d "$HOME/.config/rpcs3/dev_flash" ] && find "$HOME/.config/rpcs3/dev_flash" -mindepth 1 -maxdepth 1 | read -r _; then',
                '  firmware_ready="1"',
                "fi",
                'if [ "$firmware_ready" != "1" ]; then',
                '  firmware_path="$(find "$ROOT_DIR" -maxdepth 6 -type f \\( -iname "*.pup" -o -iname "PS3UPDAT*.PUP" \\) | head -n 1)"',
                '  if [ -n "$firmware_path" ] && [ -f "$firmware_path" ]; then',
                '    "$APP_PATH" --installfw "$firmware_path" >/dev/null 2>&1 || true',
                "  fi",
                "fi",
                'export SDL_GAMECONTROLLER_ALLOW_STEAM_VIRTUAL_GAMEPAD=1',
                'args=("$@")',
                'joined_args=" $* "',
                'if [[ "$joined_args" == *" BLUS30109 "* ]] || [[ "$joined_args" == *" BLES00246 "* ]]; then',
                "  filtered_args=()",
                '  for arg in "${args[@]}"; do',
                '    if [ "$arg" = "--no-gui" ]; then',
                "      continue",
                "    fi",
                '    filtered_args+=("$arg")',
                "  done",
                '  args=("${filtered_args[@]}")',
                "fi",
                'exec "$APP_PATH" "${args[@]}"',
                "",
            ]
        )
        with open(launcher_path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(script_text)
        os.chmod(launcher_path, 0o755)
        return launcher_path

    def _resolve_vfs_mount(self, mount_name: str) -> str:
        raw_mount = str(mount_name or "").strip()
        if not raw_mount:
            return ""

        emulator_dir = RPCS3_CONFIG_DIR + os.sep
        mapping: Dict[str, str] = {"$(EmulatorDir)": emulator_dir}
        if os.path.isfile(RPCS3_VFS_CONFIG_PATH):
            try:
                with open(RPCS3_VFS_CONFIG_PATH, "r", encoding="utf-8", errors="ignore") as handle:
                    for raw_line in handle:
                        line = str(raw_line or "").rstrip("\r\n")
                        if not line or line.lstrip().startswith("#") or ":" not in line:
                            continue
                        key, value = line.split(":", 1)
                        key = str(key or "").strip()
                        value = str(value or "").strip()
                        if not key:
                            continue
                        if ((key.startswith('"') and key.endswith('"')) or (key.startswith("'") and key.endswith("'"))) and len(key) >= 2:
                            key = key[1:-1]
                        if ((value.startswith('"') and value.endswith('"')) or (value.startswith("'") and value.endswith("'"))) and len(value) >= 2:
                            value = value[1:-1]
                        mapping[key] = value
            except Exception:
                pass

        target = str(mapping.get(raw_mount, "") or "").strip()
        if not target:
            return ""
        for token, replacement in mapping.items():
            if token.startswith("$(") and token.endswith(")"):
                target = target.replace(token, str(replacement or ""))
        normalized = os.path.realpath(os.path.expanduser(target))
        return normalized if normalized else ""

    def _ensure_user_data_dirs(self) -> List[str]:
        created: List[str] = []
        dev_hdd0_root = self._resolve_vfs_mount("/dev_hdd0/") or os.path.join(RPCS3_CONFIG_DIR, "dev_hdd0")
        roots = [
            dev_hdd0_root,
            os.path.join(dev_hdd0_root, "home"),
            os.path.join(dev_hdd0_root, "home", RPCS3_DEFAULT_USER_ID),
            os.path.join(dev_hdd0_root, "home", RPCS3_DEFAULT_USER_ID, "trophy"),
            os.path.join(dev_hdd0_root, "home", RPCS3_DEFAULT_USER_ID, "savedata"),
            os.path.join(dev_hdd0_root, "home", RPCS3_DEFAULT_USER_ID, "exdata"),
            os.path.join(dev_hdd0_root, "game"),
            os.path.join(dev_hdd0_root, "disc"),
        ]
        for path in roots:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized:
                continue
            os.makedirs(normalized, mode=0o755, exist_ok=True)
            created.append(normalized)
        return created

    def _repair_runtime_access(self, service: Any, root_dir: str, executable: str, launcher_path: str = "") -> None:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        launcher = os.path.realpath(os.path.expanduser(str(launcher_path or "").strip())) if launcher_path else ""
        if not root or not os.path.isdir(root):
            return

        try:
            _target_user, target_uid, target_gid, _target_home = service._runtime_repair_user_context()
        except Exception:
            target_uid = os.getuid()
            target_gid = os.getgid()

        exec_paths = {path for path in (app_path, launcher) if path}

        def apply_path(path: str, *, is_dir: bool) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or not os.path.exists(normalized):
                return
            try:
                if os.geteuid() == 0:
                    os.chown(normalized, int(target_uid), int(target_gid))
            except Exception:
                pass
            try:
                if is_dir:
                    os.chmod(normalized, 0o775)
                elif normalized in exec_paths:
                    os.chmod(normalized, 0o755)
                else:
                    os.chmod(normalized, 0o664)
            except Exception:
                pass

        apply_path(root, is_dir=True)
        for dirpath, dirnames, filenames in os.walk(root):
            apply_path(dirpath, is_dir=True)
            for name in list(dirnames):
                apply_path(os.path.join(dirpath, name), is_dir=True)
            for name in list(filenames):
                apply_path(os.path.join(dirpath, name), is_dir=False)

    def _repair_config_access(self, service: Any) -> None:
        config_root = RPCS3_CONFIG_DIR
        if not config_root or not os.path.isdir(config_root):
            return

        try:
            _target_user, target_uid, target_gid, _target_home = service._runtime_repair_user_context()
        except Exception:
            target_uid = os.getuid()
            target_gid = os.getgid()

        exec_like = {
            os.path.realpath(os.path.expanduser(str(path or "").strip()))
            for path in (RPCS3_GUI_SETTINGS_PATH, RPCS3_SYSTEM_CONFIG_PATH)
            if str(path or "").strip()
        }

        def apply_path(path: str, *, is_dir: bool) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or not os.path.exists(normalized):
                return
            try:
                if os.geteuid() == 0:
                    os.chown(normalized, int(target_uid), int(target_gid))
            except Exception:
                pass
            try:
                if is_dir:
                    os.chmod(normalized, 0o755)
                elif normalized in exec_like:
                    os.chmod(normalized, 0o644)
                else:
                    os.chmod(normalized, 0o644)
            except Exception:
                pass

        apply_path(config_root, is_dir=True)
        for dirpath, dirnames, filenames in os.walk(config_root):
            apply_path(dirpath, is_dir=True)
            for name in list(dirnames):
                apply_path(os.path.join(dirpath, name), is_dir=True)
            for name in list(filenames):
                apply_path(os.path.join(dirpath, name), is_dir=False)

    def _ensure_rpcs3_system_language(self) -> Dict[str, str]:
        path = RPCS3_SYSTEM_CONFIG_PATH
        os.makedirs(os.path.dirname(path), mode=0o755, exist_ok=True)
        existed = os.path.isfile(path)
        backup_path = ""
        raw = ""
        if existed:
            raw = open(path, "r", encoding="utf-8", errors="ignore").read()
            backup_path = f"{path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(path, backup_path)

        lines = raw.splitlines() if raw else []
        output: List[str] = []
        in_system = False
        system_seen = False
        language_written = False
        for line in lines:
            stripped = line.strip()
            if re.match(r"^[^\s].*:\s*$", line):
                if in_system and not language_written:
                    output.append(f"  Language: {RPCS3_SYSTEM_LANGUAGE}")
                    language_written = True
                in_system = stripped.startswith("System:")
                if in_system:
                    system_seen = True
                output.append(line)
                continue
            if in_system and re.match(r"^\s+Language:\s*", line):
                output.append(f"  Language: {RPCS3_SYSTEM_LANGUAGE}")
                language_written = True
                continue
            output.append(line)

        if not system_seen:
            if output and str(output[-1]).strip():
                output.append("")
            output.append("System:")
            output.append(f"  Language: {RPCS3_SYSTEM_LANGUAGE}")
        elif in_system and not language_written:
            output.append(f"  Language: {RPCS3_SYSTEM_LANGUAGE}")

        with open(path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write("\n".join(output).rstrip() + "\n")
        return {"config_path": path, "backup_path": backup_path}

    def _write_gui_settings(self) -> Dict[str, str]:
        path = RPCS3_GUI_SETTINGS_PATH
        os.makedirs(os.path.dirname(path), mode=0o755, exist_ok=True)
        parser = configparser.RawConfigParser(interpolation=None, strict=False)
        parser.optionxform = str
        existed = os.path.isfile(path)
        backup_path = ""
        if existed and (not os.access(path, os.R_OK) or not os.access(path, os.W_OK)):
            inaccessible_backup_path = f"{path}.bak.inaccessible.{time.strftime('%Y%m%d_%H%M%S')}"
            try:
                os.replace(path, inaccessible_backup_path)
                backup_path = inaccessible_backup_path
                existed = False
            except Exception:
                pass
        if existed:
            try:
                parser.read(path, encoding="utf-8")
            except configparser.Error:
                parser = configparser.RawConfigParser(interpolation=None, strict=False)
                parser.optionxform = str
            if not backup_path:
                backup_path = f"{path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
                shutil.copy2(path, backup_path)
        if not parser.has_section("Localization"):
            parser.add_section("Localization")
        parser.set("Localization", "language", RPCS3_UI_LANGUAGE)
        fd, tmp_path = tempfile.mkstemp(prefix="rpcs3_gui_", suffix=".ini", dir=os.path.dirname(path))
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                parser.write(handle, space_around_delimiters=False)
            os.replace(tmp_path, path)
        except Exception:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            raise
        return {"config_path": path, "backup_path": backup_path}

    def _recover_inaccessible_gui_settings(self) -> Dict[str, str]:
        path = RPCS3_GUI_SETTINGS_PATH
        result = {
            "config_path": path,
            "backup_path": "",
            "recovered": False,
            "reason": "",
        }
        if not os.path.isfile(path):
            return result
        if os.access(path, os.R_OK) and os.access(path, os.W_OK):
            return result

        backup_path = f"{path}.bak.inaccessible.{time.strftime('%Y%m%d_%H%M%S')}"
        try:
            os.replace(path, backup_path)
        except Exception as exc:
            result["reason"] = str(exc)
            return result

        parser = configparser.RawConfigParser(interpolation=None, strict=False)
        parser.optionxform = str
        parser.add_section("Localization")
        parser.set("Localization", "language", RPCS3_UI_LANGUAGE)

        fd, tmp_path = tempfile.mkstemp(prefix="rpcs3_gui_", suffix=".ini", dir=os.path.dirname(path))
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                parser.write(handle, space_around_delimiters=False)
            os.replace(tmp_path, path)
            os.chmod(path, 0o644)
        except Exception as exc:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            result["reason"] = str(exc)
            return result

        result["backup_path"] = backup_path
        result["recovered"] = True
        return result

    def _ensure_default_input_profile(self) -> Dict[str, str]:
        os.makedirs(RPCS3_INPUT_GLOBAL_DIR, mode=0o755, exist_ok=True)
        path = RPCS3_DEFAULT_INPUT_PROFILE_PATH
        backup_path = ""
        preferred_device_name = RPCS3_DEFAULT_SDL_DEVICE_NAME
        preferred_vendor_id = RPCS3_DEFAULT_SDL_VENDOR_ID
        preferred_product_id = RPCS3_DEFAULT_SDL_PRODUCT_ID

        log_candidates = [
            os.path.realpath(os.path.expanduser("~/.cache/rpcs3/RPCS3.log")),
            os.path.realpath(os.path.expanduser("~/.cache/RPCS3/RPCS3.log")),
        ]
        for log_path in log_candidates:
            if not os.path.isfile(log_path):
                continue
            try:
                raw_log = open(log_path, "r", encoding="utf-8", errors="ignore").read()
            except Exception:
                raw_log = ""
            if not raw_log:
                continue
            found_matches = list(
                re.finditer(
                    r"SDL: Found game pad \d+: .*name='([^']+)'.*vid=0x([0-9A-Fa-f]+), pid=0x([0-9A-Fa-f]+)",
                    raw_log,
                )
            )
            if not found_matches:
                continue
            latest = found_matches[-1]
            base_name = str(latest.group(1) or "").strip()
            vendor_hex = str(latest.group(2) or "").strip()
            product_hex = str(latest.group(3) or "").strip()
            if base_name:
                preferred_device_name = f"{base_name} 1"
            if vendor_hex:
                preferred_vendor_id = str(int(vendor_hex, 16))
            if product_hex:
                preferred_product_id = str(int(product_hex, 16))
            break

        try:
            with open("/proc/bus/input/devices", "r", encoding="utf-8", errors="ignore") as handle:
                devices_raw = handle.read()
        except Exception:
            devices_raw = ""

        for section in re.split(r"\n\s*\n", devices_raw):
            name = ""
            vendor = ""
            product = ""
            handlers = ""
            for raw_line in str(section or "").splitlines():
                line = str(raw_line or "").strip()
                if line.startswith("N: Name="):
                    match = re.search(r'^N:\s+Name="(.*)"$', line)
                    if match:
                        name = str(match.group(1) or "").strip()
                elif line.startswith("I:"):
                    vendor_match = re.search(r"\bVendor=([0-9A-Fa-f]{4})\b", line)
                    product_match = re.search(r"\bProduct=([0-9A-Fa-f]{4})\b", line)
                    if vendor_match:
                        vendor = str(vendor_match.group(1) or "").strip().lower()
                    if product_match:
                        product = str(product_match.group(1) or "").strip().lower()
                elif line.startswith("H: Handlers="):
                    handlers = line
            if (
                name == "Valve Software Steam Controller"
                and vendor == "28de"
                and product == "1205"
                and "event" in handlers
            ):
                preferred_device_name = RPCS3_STEAM_DECK_DEVICE_NAME
                preferred_vendor_id = RPCS3_STEAM_DECK_VENDOR_ID
                preferred_product_id = RPCS3_STEAM_DECK_PRODUCT_ID
                break
            if (
                name == RPCS3_STEAM_INPUT_DEVICE_BASE_NAME
                and vendor == "28de"
                and product == "11ff"
                and "js" in handlers
            ):
                preferred_device_name = RPCS3_STEAM_INPUT_DEVICE_NAME
                preferred_vendor_id = RPCS3_STEAM_INPUT_VENDOR_ID
                preferred_product_id = RPCS3_STEAM_INPUT_PRODUCT_ID

        profile_text = "\n".join(
            [
                "Player 1 Input:",
                "  Handler: SDL",
                f"  Device: {preferred_device_name}",
                "  Config:",
                "    Left Stick Left: LS X-",
                "    Left Stick Down: LS Y-",
                "    Left Stick Right: LS X+",
                "    Left Stick Up: LS Y+",
                "    Right Stick Left: RS X-",
                "    Right Stick Down: RS Y-",
                "    Right Stick Right: RS X+",
                "    Right Stick Up: RS Y+",
                "    Start: Start",
                "    Select: Back",
                '    PS Button: "Back&Start,Guide"',
                "    Square: West",
                "    Cross: South",
                "    Circle: East",
                "    Triangle: North",
                "    Left: Left",
                "    Down: Down",
                "    Right: Right",
                "    Up: Up",
                "    R1: RB",
                "    R2: RT",
                "    R3: RS",
                "    L1: LB",
                "    L2: LT",
                "    L3: LS",
                f"    Vendor ID: {preferred_vendor_id}",
                f"    Product ID: {preferred_product_id}",
                "  Buddy Device: \"\"",
                "",
            ]
        )

        current = ""
        if os.path.isfile(path):
            try:
                current = open(path, "r", encoding="utf-8", errors="ignore").read()
            except Exception:
                current = ""
            if current == profile_text:
                return {"path": path, "backup_path": backup_path}
            backup_path = f"{path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(path, backup_path)

        with open(path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(profile_text)
        return {"path": path, "backup_path": backup_path}

    def _ensure_active_input_configuration(self) -> Dict[str, str]:
        os.makedirs(RPCS3_INPUT_CONFIG_ROOT, mode=0o755, exist_ok=True)
        path = RPCS3_ACTIVE_INPUT_CONFIG_PATH
        backup_path = ""
        text = "\n".join(
            [
                "Active Configurations:",
                "  global: Default",
                "",
            ]
        )
        if os.path.isfile(path):
            current = ""
            try:
                current = open(path, "r", encoding="utf-8", errors="ignore").read()
            except Exception:
                current = ""
            if current == text:
                return {"path": path, "backup_path": backup_path}
            backup_path = f"{path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(path, backup_path)
        with open(path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
        return {"path": path, "backup_path": backup_path}

    def clear_controller_overrides(self) -> Dict[str, Any]:
        removed: List[Dict[str, str]] = []

        def remove_path(path: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or not os.path.exists(normalized):
                return
            try:
                if os.path.isdir(normalized):
                    shutil.rmtree(normalized)
                else:
                    os.remove(normalized)
                removed.append({"path": normalized})
            except Exception:
                pass

        remove_path(RPCS3_GAMECONTROLLERDB_PATH)
        remove_path(RPCS3_ACTIVE_PROFILES_PATH)

        if os.path.isdir(RPCS3_INPUT_GLOBAL_DIR):
            for name in os.listdir(RPCS3_INPUT_GLOBAL_DIR):
                candidate = os.path.join(RPCS3_INPUT_GLOBAL_DIR, name)
                if not os.path.isfile(candidate):
                    continue
                if os.path.basename(candidate) == "Default.yml":
                    continue
                remove_path(candidate)

        return {"targets": removed}

    def get_status(self, service: Any) -> Dict[str, Any]:
        status = super().get_status(service)
        exe_path = str(status.get("exe_path", "") or "").strip()
        if not exe_path or not os.path.isfile(exe_path):
            return status

        diagnostics = dict(status.get("diagnostics") or {})
        # Narrow legacy migration only: older plugin versions could leave the
        # GUI settings file unreadable/unwritable for deck, which prevented
        # RPCS3 from persisting GUI options like the start menu toggle.
        try:
            recovery = self._recover_inaccessible_gui_settings()
            if bool(recovery.get("recovered")):
                diagnostics["gui_settings_recovered"] = {
                    "config_path": str(recovery.get("config_path", "") or ""),
                    "backup_path": str(recovery.get("backup_path", "") or ""),
                }
            elif str(recovery.get("reason", "") or "").strip():
                diagnostics["gui_settings_recovery_error"] = str(recovery.get("reason", "") or "").strip()
        except Exception as exc:
            diagnostics["gui_settings_recovery_error"] = str(exc)

        status["diagnostics"] = diagnostics
        return status

    def _sanitize_vfs_config(self) -> Dict[str, Any]:
        path = RPCS3_VFS_CONFIG_PATH
        result: Dict[str, Any] = {
            "config_path": path,
            "updated": False,
            "removed_mounts": [],
            "backup_path": "",
        }
        if not os.path.isfile(path):
            return result

        try:
            raw = open(path, "r", encoding="utf-8", errors="ignore").read()
        except Exception:
            return result

        if not raw.strip():
            return result

        emulator_dir = RPCS3_CONFIG_DIR + os.sep
        output_lines: List[str] = []
        updated = False
        removed_mounts: List[str] = []

        for raw_line in raw.splitlines():
            line = str(raw_line or "")
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or ":" not in line:
                output_lines.append(line)
                continue

            key_raw, value_raw = line.split(":", 1)
            key = str(key_raw or "").strip()
            value = str(value_raw or "").strip()
            normalized_key = key[1:-1] if len(key) >= 2 and key[:1] == key[-1:] and key[:1] in {'"', "'"} else key

            if normalized_key != "/games/":
                output_lines.append(line)
                continue

            if value[:1] == value[-1:] and value[:1] in {'"', "'"} and len(value) >= 2:
                value = value[1:-1]
            candidate = str(value or "").replace("$(EmulatorDir)", emulator_dir).strip()
            normalized_candidate = os.path.realpath(os.path.expanduser(candidate)) if candidate else ""
            if normalized_candidate and os.path.isdir(normalized_candidate):
                output_lines.append(line)
                continue

            output_lines.append(f'{key_raw}: ""')
            updated = True
            removed_mounts.append("/games/")

        if not updated:
            return result

        backup_path = f"{path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
        shutil.copy2(path, backup_path)
        with open(path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write("\n".join(output_lines).rstrip() + "\n")
        result["updated"] = True
        result["removed_mounts"] = removed_mounts
        result["backup_path"] = backup_path
        return result

    def _list_firmware_candidates(self, root_dir: str, max_depth: int = 6) -> List[str]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return []
        base_depth = root.count(os.sep)
        ranked: List[Tuple[Tuple[int, int, int], str]] = []
        seen: Set[str] = set()
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []
            for name in filenames:
                lower = str(name or "").strip().lower()
                if not lower.endswith(".pup"):
                    continue
                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate) or candidate in seen:
                    continue
                seen.add(candidate)
                priority = 0 if "ps3updat" in lower or "firmware" in lower else 1
                ranked.append(((priority, max(0, depth), len(candidate)), candidate))
        ranked.sort(key=lambda item: item[0])
        return [path for _, path in ranked]

    def _list_firmware_archive_candidates(self, root_dir: str, max_depth: int = 6) -> List[str]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return []
        base_depth = root.count(os.sep)
        ranked: List[Tuple[Tuple[int, int, int], str]] = []
        seen: Set[str] = set()
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []
            for name in filenames:
                lower = str(name or "").strip().lower()
                if not lower.endswith(RPCS3_FIRMWARE_ARCHIVE_SUFFIXES):
                    continue
                if "firmware" not in lower and "pup" not in lower and "ps3" not in lower:
                    continue
                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate) or candidate in seen:
                    continue
                seen.add(candidate)
                priority = 0 if "firmware" in lower or "ps3updat" in lower else 1
                ranked.append(((priority, max(0, depth), len(candidate)), candidate))
        ranked.sort(key=lambda item: item[0])
        return [path for _, path in ranked]

    def _resolve_firmware_pup(self, service: Any, root_dir: str) -> Tuple[str, str]:
        direct_candidates = self._list_firmware_candidates(root_dir, max_depth=6)
        if direct_candidates:
            return direct_candidates[0], ""

        for archive_path in self._list_firmware_archive_candidates(root_dir, max_depth=6):
            temp_dir = ""
            try:
                temp_dir = tempfile.mkdtemp(prefix="rpcs3_fw_")
                service.seven_zip.extract_archive(archive_path, temp_dir)
                extracted = self._list_firmware_candidates(temp_dir, max_depth=8)
                if extracted:
                    return extracted[0], temp_dir
            except Exception:
                if temp_dir:
                    shutil.rmtree(temp_dir, ignore_errors=True)
                continue
        return "", ""

    def _firmware_target_ready(self) -> bool:
        dev_flash_dir = os.path.join(RPCS3_CONFIG_DIR, "dev_flash")
        try:
            return os.path.isdir(dev_flash_dir) and bool(os.listdir(dev_flash_dir))
        except Exception:
            return False

    def install_firmware(self, service: Any, exe_path: str, root_dir: str) -> Dict[str, Any]:
        executable = os.path.realpath(os.path.expanduser(str(exe_path or "").strip()))
        if not executable or not os.path.isfile(executable):
            return {"message": "", "installed": False, "reason": "exe_missing", "pup_path": ""}
        if self._firmware_target_ready():
            return {"message": "检测到 RPCS3 固件已存在，跳过重复安装", "installed": True, "reason": "already_installed", "pup_path": ""}

        pup_path, temp_root = self._resolve_firmware_pup(service, root_dir)
        if not pup_path:
            return {"message": "未在 RPCS3 安装包中发现可安装的固件文件", "installed": False, "reason": "pup_missing", "pup_path": ""}

        target_user, target_uid, target_gid, target_home = service._runtime_repair_user_context()
        graphical_env, _env_source = service._runtime_repair_graphical_session_env(
            target_uid=target_uid,
            target_home=target_home,
        )
        run_env = os.environ.copy()
        run_env.update(graphical_env)
        run_env["HOME"] = target_home
        run_env["USER"] = target_user
        run_env["LOGNAME"] = target_user
        if not str(run_env.get("DISPLAY", "") or "").strip() and not str(run_env.get("WAYLAND_DISPLAY", "") or "").strip():
            if temp_root:
                shutil.rmtree(temp_root, ignore_errors=True)
            return {
                "message": "当前未检测到图形会话，已跳过 RPCS3 固件自动安装",
                "installed": False,
                "reason": "graphical_env_missing",
                "pup_path": pup_path,
            }

        def demote() -> None:
            if os.geteuid() != 0:
                return
            os.setgid(int(target_gid))
            os.setuid(int(target_uid))

        try:
            process = subprocess.Popen(
                [executable, "--installfw", pup_path],
                cwd=os.path.dirname(executable) or None,
                env=run_env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                preexec_fn=demote if os.geteuid() == 0 else None,
            )
            try:
                return_code = process.wait(timeout=300)
                installed = return_code == 0 or self._firmware_target_ready()
                if installed:
                    return {
                        "message": "RPCS3 固件已自动安装",
                        "installed": True,
                        "reason": "",
                        "pup_path": pup_path,
                    }
                return {
                    "message": f"RPCS3 固件安装失败（exit={return_code}）",
                    "installed": False,
                    "reason": "install_failed",
                    "pup_path": pup_path,
                }
            except subprocess.TimeoutExpired:
                return {
                    "message": "已触发 RPCS3 固件安装，请等待 RPCS3 完成后台初始化",
                    "installed": self._firmware_target_ready(),
                    "reason": "install_started",
                    "pup_path": pup_path,
                }
        finally:
            if temp_root:
                shutil.rmtree(temp_root, ignore_errors=True)

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "exe_path": "",
            "appimage_path": "",
            "launcher_path": "",
            "real_exe_path": "",
            "gui_config_path": "",
            "system_config_path": "",
            "firmware_pup_path": "",
            "messages": [],
            "emulator_dir_updated": False,
        }
        if not root or not os.path.isdir(root):
            result["messages"].append(f"{self.display_name} 初始化失败: 安装目录无效")
            return result

        exe_path = self._find_primary_executable(root)
        if exe_path and os.path.isfile(exe_path):
            result["appimage_path"] = exe_path
            result["real_exe_path"] = exe_path
            result["exe_path"] = exe_path
            try:
                current_mode = os.stat(exe_path).st_mode
                os.chmod(exe_path, current_mode | 0o111)
                result["messages"].append(f"{self.display_name} 可执行文件已准备就绪")
            except Exception as exc:
                result["messages"].append(f"{self.display_name} 执行权限设置失败: {exc}")
        else:
            result["messages"].append(f"未找到 {self.display_name} 可执行文件")
            return result

        try:
            gui_result = self._write_gui_settings()
            result["gui_config_path"] = str(gui_result.get("config_path", "") or "")
            result["messages"].append(f"{self.display_name} 已配置中文界面")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 图形界面配置写入失败: {exc}")

        try:
            system_result = self._ensure_rpcs3_system_language()
            result["system_config_path"] = str(system_result.get("config_path", "") or "")
            result["messages"].append("PS3 系统语言已配置为简体中文")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 系统配置写入失败: {exc}")

        try:
            vfs_result = self._sanitize_vfs_config()
            if bool(vfs_result.get("updated")):
                result["messages"].append("已清理 RPCS3 无效的 VFS 游戏目录挂载")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} VFS 配置修复失败: {exc}")

        try:
            input_result = self._ensure_default_input_profile()
            if str(input_result.get("path", "") or "").strip():
                result["messages"].append("已修正 RPCS3 Player 1 为首个可用 SDL 手柄，避免落到 empty device")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 默认输入配置修复失败: {exc}")

        try:
            active_result = self._ensure_active_input_configuration()
            if str(active_result.get("path", "") or "").strip():
                result["messages"].append("已固定 RPCS3 默认活动输入配置为 Default")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 活动输入配置修复失败: {exc}")

        try:
            clear_result = self.clear_controller_overrides()
            control_targets = clear_result.get("targets") if isinstance(clear_result, dict) else []
            if control_targets:
                result["messages"].append("已移除 RPCS3 自定义手柄覆盖，改回默认方案")
            else:
                result["messages"].append("未发现需要清理的 RPCS3 自定义手柄覆盖")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 手柄覆盖清理失败: {exc}")

        launcher_path = ""
        try:
            launcher_path = self._write_launcher(root, exe_path)
            if launcher_path:
                result["launcher_path"] = launcher_path
                result["messages"].append("已生成 RPCS3 启动包装器，首次启动时会补装固件")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 启动包装器写入失败: {exc}")

        try:
            self._repair_runtime_access(service, root, exe_path, launcher_path)
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 安装目录权限修复失败: {exc}")

        try:
            self._repair_config_access(service)
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 配置目录权限修复失败: {exc}")

        try:
            created_dirs = self._ensure_user_data_dirs()
            if created_dirs:
                result["messages"].append("已初始化 RPCS3 用户目录与奖杯目录")
            self._repair_config_access(service)
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 用户目录初始化失败: {exc}")

        try:
            gui_result = self._write_gui_settings()
            result["gui_config_path"] = str(gui_result.get("config_path", "") or result.get("gui_config_path", "") or "")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 中文界面配置重写失败: {exc}")

        try:
            system_result = self._ensure_rpcs3_system_language()
            result["system_config_path"] = str(system_result.get("config_path", "") or result.get("system_config_path", "") or "")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 系统语言配置重写失败: {exc}")

        try:
            firmware_result = self.install_firmware(service, exe_path, root)
            result["firmware_pup_path"] = str(firmware_result.get("pup_path", "") or "")
            firmware_message = str(firmware_result.get("message", "") or "").strip()
            if firmware_message:
                result["messages"].append(firmware_message)
            firmware_reason = str(firmware_result.get("reason", "") or "").strip()
            if launcher_path and firmware_reason in {"graphical_env_missing", "install_failed", "install_started"}:
                result["messages"].append("若本次安装阶段未完成固件写入，将在首次启动 RPCS3 时自动继续安装")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 固件安装失败: {exc}")

        result["emulator_dir_updated"] = True
        return result

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        diagnostics: Dict[str, Any] = {"checked": [], "source": "", "root_dir": "", "exe_path": ""}

        def try_dir(root_dir: str, *, source: str) -> str:
            root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
            if not root:
                return ""
            diagnostics["checked"].append({"source": source, "root_dir": root})
            if os.path.isfile(root):
                lower = os.path.basename(root).strip().lower()
                if "rpcs3" in lower and (lower.endswith(".appimage") or os.access(root, os.X_OK)):
                    app_root = os.path.dirname(root)
                    diagnostics["source"] = source
                    diagnostics["root_dir"] = app_root
                    diagnostics["exe_path"] = root
                    return root
                return ""
            if not os.path.isdir(root):
                return ""
            exe = self._find_primary_executable(root, max_depth=8)
            if exe and os.path.isfile(exe):
                diagnostics["source"] = source
                diagnostics["root_dir"] = root
                diagnostics["exe_path"] = exe
                return exe
            launcher = self._launcher_path(root)
            if launcher and os.path.isfile(launcher) and os.access(launcher, os.X_OK):
                diagnostics["source"] = source
                diagnostics["root_dir"] = root
                diagnostics["exe_path"] = launcher
                return launcher
            return ""

        for source, root_dir in self._iter_managed_root_candidates(service):
            exe = try_dir(root_dir, source=source)
            if exe:
                return exe, diagnostics

        return "", diagnostics


class MgbaEmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=MGBA_EMULATOR_ID,
        display_name=MGBA_DISPLAY_NAME,
        package_game_id=GBA_EMULATOR_PACKAGE_GAME_ID,
        platform="gba",
        source_name="gba",
    )

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        base = str(launch_options or "").strip()
        escaped = str(game_path or "").replace('"', '\\"')
        if not escaped:
            return base
        return f'-f "{escaped}" {base}'.strip()

    def _portable_root(self, exe_path: str) -> str:
        executable = os.path.realpath(os.path.expanduser(str(exe_path or "").strip()))
        if not executable:
            return ""
        return os.path.dirname(executable)

    def _portable_marker_path(self, exe_path: str) -> str:
        root = self._portable_root(exe_path)
        return os.path.join(root, MGBA_PORTABLE_MARKER) if root else ""

    def _config_path(self, exe_path: str) -> str:
        root = self._portable_root(exe_path)
        return os.path.join(root, MGBA_CONFIG_FILENAME) if root else ""

    def _qt_config_path(self, exe_path: str) -> str:
        root = self._portable_root(exe_path)
        return os.path.join(root, MGBA_QT_CONFIG_FILENAME) if root else ""

    def _runtime_dirs(self, exe_path: str) -> Dict[str, str]:
        root = self._portable_root(exe_path)
        if not root:
            return {}
        return {
            "root": root,
            "savegame_path": os.path.join(root, "saves"),
            "savestate_path": os.path.join(root, "states"),
            "screenshot_path": os.path.join(root, "screenshots"),
            "cheats_path": os.path.join(root, "storage", "cheats"),
            "patch_path": os.path.join(root, "storage", "patches"),
        }

    def _repair_runtime_access(self, service: Any, exe_path: str) -> None:
        """确保 mGBA 运行目录由 deck 可读写，避免存档/配置读取失败。"""
        executable = os.path.realpath(os.path.expanduser(str(exe_path or "").strip()))
        portable_root = self._portable_root(executable)
        config_path = self._config_path(executable)
        qt_config_path = self._qt_config_path(executable)
        marker_path = self._portable_marker_path(executable)
        runtime_dirs = self._runtime_dirs(executable)
        if not portable_root:
            return

        try:
            _target_user, target_uid, target_gid, _target_home = service._runtime_repair_user_context()
        except Exception:
            target_uid = os.getuid()
            target_gid = os.getgid()

        writable_dirs = {
            os.path.realpath(path)
            for path in runtime_dirs.values()
            if str(path or "").strip()
        }

        def apply_path(path: str, *, is_dir: bool, writable: bool = False, executable_flag: bool = False) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or not os.path.exists(normalized):
                return
            try:
                if os.geteuid() == 0:
                    os.chown(normalized, int(target_uid), int(target_gid))
            except Exception:
                pass
            try:
                if is_dir:
                    os.chmod(normalized, 0o775 if writable else 0o755)
                elif executable_flag:
                    os.chmod(normalized, 0o755)
                else:
                    os.chmod(normalized, 0o664)
            except Exception:
                pass

        apply_path(portable_root, is_dir=True, writable=True)
        for dirpath, dirnames, filenames in os.walk(portable_root):
            normalized_dirpath = os.path.realpath(dirpath)
            apply_path(normalized_dirpath, is_dir=True, writable=(normalized_dirpath in writable_dirs or normalized_dirpath == portable_root))
            for name in list(dirnames):
                child_dir = os.path.join(dirpath, name)
                normalized_child = os.path.realpath(child_dir)
                apply_path(child_dir, is_dir=True, writable=(normalized_child in writable_dirs))
            for name in list(filenames):
                candidate = os.path.join(dirpath, name)
                is_exec = normalized_dirpath == portable_root and os.path.basename(candidate) == os.path.basename(executable)
                apply_path(candidate, is_dir=False, executable_flag=is_exec)

        apply_path(executable, is_dir=False, executable_flag=True)
        apply_path(config_path, is_dir=False)
        apply_path(qt_config_path, is_dir=False)
        apply_path(marker_path, is_dir=False)
        for path in runtime_dirs.values():
            apply_path(path, is_dir=True, writable=True)

    def _load_template_parser(self, filename: str) -> configparser.RawConfigParser:
        parser = configparser.RawConfigParser(interpolation=None, strict=False)
        parser.optionxform = str
        template_path = os.path.join(MGBA_TEMPLATE_CONFIG_DIR, str(filename or "").strip())
        if os.path.isfile(template_path):
            try:
                parser.read(template_path, encoding="utf-8")
            except configparser.Error:
                parser = configparser.RawConfigParser(interpolation=None, strict=False)
                parser.optionxform = str
        return parser

    def _ensure_section(self, parser: configparser.RawConfigParser, section: str) -> None:
        if not parser.has_section(section):
            parser.add_section(section)

    def _write_parser_file(self, path: str, parser: configparser.RawConfigParser, *, prefix: str) -> str:
        os.makedirs(os.path.dirname(path), mode=0o755, exist_ok=True)
        existed = os.path.isfile(path)
        backup_path = ""
        if existed:
            backup_path = f"{path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(path, backup_path)

        fd, tmp_path = tempfile.mkstemp(prefix=prefix, suffix=".ini", dir=os.path.dirname(path))
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                parser.write(handle, space_around_delimiters=False)
            os.replace(tmp_path, path)
        except Exception:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            raise
        return backup_path

    def write_portable_configs(self, exe_path: str) -> Dict[str, Any]:
        executable = os.path.realpath(os.path.expanduser(str(exe_path or "").strip()))
        if not executable:
            raise ValueError("mGBA 可执行文件无效")

        portable_root = self._portable_root(executable)
        config_path = self._config_path(executable)
        qt_config_path = self._qt_config_path(executable)
        marker_path = self._portable_marker_path(executable)
        runtime_dirs = self._runtime_dirs(executable)
        if not portable_root or not config_path or not qt_config_path or not marker_path or not runtime_dirs:
            raise ValueError("mGBA 便携配置目录无效")

        os.makedirs(portable_root, mode=0o755, exist_ok=True)
        for path in runtime_dirs.values():
            if str(path or "").strip():
                os.makedirs(path, mode=0o755, exist_ok=True)

        if not os.path.isfile(marker_path):
            with open(marker_path, "w", encoding="utf-8", newline="\n") as handle:
                handle.write("# Freedeck portable mGBA config\n")

        config_parser = self._load_template_parser(MGBA_CONFIG_FILENAME)
        qt_parser = self._load_template_parser(MGBA_QT_CONFIG_FILENAME)

        self._ensure_section(config_parser, "General")
        self._ensure_section(config_parser, "shortcutKey")
        self._ensure_section(config_parser, "gba.input.SDLB")
        self._ensure_section(config_parser, f"gba.input-profile.{MGBA_STEAM_CONTROLLER_GUID}")
        self._ensure_section(config_parser, "ports.qt")
        self._ensure_section(qt_parser, "shortcutKey")

        config_parser.set("General", "maximized", "true")
        config_parser.set("General", "multiplayerAudio", "all")
        config_parser.set("General", "windowPos", "@Point(0 0)")

        for key, value in MGBA_SHORTCUT_KEY_DEFAULTS.items():
            config_parser.set("shortcutKey", key, value)
            qt_parser.set("shortcutKey", key, value)

        for key, value in MGBA_DECK_INPUT_DEFAULTS.items():
            config_parser.set("gba.input.SDLB", key, value)

        for key, value in MGBA_DECK_PROFILE_DEFAULTS.items():
            config_parser.set(f"gba.input-profile.{MGBA_STEAM_CONTROLLER_GUID}", key, value)

        config_parser.set("ports.qt", "showLibrary", "1")
        config_parser.set("ports.qt", "suspendScreensaver", "1")
        config_parser.set("ports.qt", "allowOpposingDirections", "0")
        config_parser.set("ports.qt", "videoScale", "5")
        config_parser.set("ports.qt", "audioSync", "1")
        config_parser.set("ports.qt", "fullscreen", "1")
        config_parser.set("ports.qt", "updateAutoCheck", "0")
        config_parser.set("ports.qt", "savegamePath", runtime_dirs["savegame_path"])
        config_parser.set("ports.qt", "savestatePath", runtime_dirs["savestate_path"])
        config_parser.set("ports.qt", "screenshotPath", runtime_dirs["screenshot_path"])
        config_parser.set("ports.qt", "cheatsPath", runtime_dirs["cheats_path"])
        config_parser.set("ports.qt", "patchPath", runtime_dirs["patch_path"])
        config_parser.set("ports.qt", "lastDirectory", runtime_dirs["root"])
        config_parser.set("ports.qt", "showFilenameInLibrary", "0")
        config_parser.set("ports.qt", "showFilename", "0")
        config_parser.set("ports.qt", "useBios", "0")
        config_parser.set("ports.qt", "muteOnFocusLost", "0")
        config_parser.set("ports.qt", "pauseOnFocusLost", "0")
        config_parser.set("ports.qt", "lockAspectRatio", "1")
        config_parser.set("ports.qt", "showFps", "0")

        config_backup_path = self._write_parser_file(config_path, config_parser, prefix="mgba_")
        qt_backup_path = self._write_parser_file(qt_config_path, qt_parser, prefix="mgba_qt_")

        return {
            "portable_root": portable_root,
            "marker_path": marker_path,
            "config_path": config_path,
            "qt_config_path": qt_config_path,
            "config_backup_path": config_backup_path,
            "qt_backup_path": qt_backup_path,
            "runtime_dirs": runtime_dirs,
        }

    def _find_executable(self, root_dir: str, max_depth: int = 6) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return ""

        base_depth = root.count(os.sep)
        best_path = ""
        best_rank: Tuple[int, int, int] = (99, 999, 99999)

        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            for name in filenames:
                lower_name = str(name or "").strip().lower()
                if not lower_name or "mgba" not in lower_name:
                    continue

                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue

                is_appimage = lower_name.endswith(".appimage")
                is_exec = os.access(candidate, os.X_OK)
                if not is_appimage and not is_exec:
                    continue

                priority = 4
                if lower_name in {"mgba-qt.appimage", "mgba.appimage"}:
                    priority = 0
                elif lower_name == "mgba-qt":
                    priority = 1
                elif lower_name == "mgba":
                    priority = 2
                elif lower_name in MGBA_EXECUTABLE_CANDIDATES:
                    priority = 3

                rank = (priority, max(0, depth), len(candidate))
                if rank < best_rank:
                    best_rank = rank
                    best_path = candidate

        return best_path

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "exe_path": "",
            "config_path": "",
            "qt_config_path": "",
            "config_backup_path": "",
            "qt_config_backup_path": "",
            "messages": [],
            "emulator_dir_updated": False,
        }
        if not root or not os.path.isdir(root):
            result["messages"].append(f"{self.display_name} 初始化失败: 安装目录无效")
            return result

        exe_path = self._find_executable(root)
        if exe_path and os.path.isfile(exe_path):
            result["exe_path"] = exe_path
            try:
                current_mode = os.stat(exe_path).st_mode
                os.chmod(exe_path, current_mode | 0o111)
                result["messages"].append(f"{self.display_name} 可执行文件已准备就绪")
            except Exception as exc:
                result["messages"].append(f"{self.display_name} 执行权限设置失败: {exc}")
        else:
            result["messages"].append(f"未找到 {self.display_name} 可执行文件")
            return result

        try:
            config_result = self.write_portable_configs(exe_path)
            self._repair_runtime_access(service, exe_path)
            result["config_path"] = str(config_result.get("config_path", "") or "")
            result["qt_config_path"] = str(config_result.get("qt_config_path", "") or "")
            result["config_backup_path"] = str(config_result.get("config_backup_path", "") or "")
            result["qt_config_backup_path"] = str(config_result.get("qt_backup_path", "") or "")
            result["emulator_dir_updated"] = True
            result["messages"].append(f"{self.display_name} 已写入便携配置")
            result["messages"].append(f"{self.display_name} 已配置 Steam Deck 手柄默认映射")
            result["messages"].append(f"{self.display_name} 将跟随系统语言优先使用中文界面")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 配置写入失败: {exc}")

        return result

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets = super().permission_repair_targets(service, root_dir=root_dir, exe_path=exe_path)
        seen = {str(path or "").strip() for path in targets}

        def push(path: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or normalized in seen or not os.path.isdir(normalized):
                return
            seen.add(normalized)
            targets.append(normalized)

        executable = os.path.realpath(os.path.expanduser(str(exe_path or "").strip()))
        if executable and os.path.isfile(executable):
            push(os.path.dirname(executable))
            push(self._portable_root(executable))
            for path in self._runtime_dirs(executable).values():
                push(path)
        push(root_dir)
        return targets

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        diagnostics: Dict[str, Any] = {"checked": [], "source": "", "root_dir": "", "exe_path": ""}

        def try_dir(root_dir: str, *, source: str) -> str:
            root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
            if not root:
                return ""
            diagnostics["checked"].append({"source": source, "root_dir": root})
            if os.path.isfile(root):
                name = os.path.basename(root).strip().lower()
                if "mgba" in name and (name.endswith(".appimage") or os.access(root, os.X_OK)):
                    diagnostics["source"] = source
                    diagnostics["root_dir"] = os.path.dirname(root)
                    diagnostics["exe_path"] = root
                    return root
                return ""
            if not os.path.isdir(root):
                return ""
            exe = self._find_executable(root, max_depth=8)
            if exe and os.path.isfile(exe):
                diagnostics["source"] = source
                diagnostics["root_dir"] = os.path.dirname(exe)
                diagnostics["exe_path"] = exe
                return exe
            return ""

        for source, root_dir in self._iter_managed_root_candidates(service):
            exe = try_dir(root_dir, source=source)
            if exe:
                try:
                    self._repair_runtime_access(service, exe)
                except Exception:
                    pass
                return exe, diagnostics

        return "", diagnostics


class NestopiaEmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=NESTOPIA_EMULATOR_ID,
        display_name=NESTOPIA_DISPLAY_NAME,
        package_game_id=FC_EMULATOR_PACKAGE_GAME_ID,
        platform="fc",
        source_name="fc",
    )

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        base = str(launch_options or "").strip()
        escaped = str(game_path or "").replace('"', '\\"')
        if not escaped:
            return base
        return f'-f "{escaped}" {base}'.strip()

    def _portable_root(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        return os.path.join(root, NESTOPIA_PORTABLE_DIRNAME)

    def _xdg_config_home(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, "config")

    def _xdg_data_home(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, "share")

    def _xdg_cache_home(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, "cache")

    def _config_root(self, root_dir: str) -> str:
        xdg_config_home = self._xdg_config_home(root_dir)
        if not xdg_config_home:
            return ""
        return os.path.join(xdg_config_home, "nestopia")

    def _data_root(self, root_dir: str) -> str:
        xdg_data_home = self._xdg_data_home(root_dir)
        if not xdg_data_home:
            return ""
        return os.path.join(xdg_data_home, "nestopia")

    def _config_path(self, root_dir: str) -> str:
        config_root = self._config_root(root_dir)
        if not config_root:
            return ""
        return os.path.join(config_root, "nestopia.conf")

    def _input_config_path(self, root_dir: str) -> str:
        config_root = self._config_root(root_dir)
        if not config_root:
            return ""
        return os.path.join(config_root, "input.conf")

    def _launcher_path(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        return os.path.join(root, NESTOPIA_LAUNCHER_FILENAME)

    def _runtime_dirs(self, root_dir: str) -> Dict[str, str]:
        portable_root = self._portable_root(root_dir)
        xdg_config_home = self._xdg_config_home(root_dir)
        xdg_data_home = self._xdg_data_home(root_dir)
        xdg_cache_home = self._xdg_cache_home(root_dir)
        config_root = self._config_root(root_dir)
        data_root = self._data_root(root_dir)
        if not portable_root or not xdg_config_home or not xdg_data_home or not xdg_cache_home or not config_root or not data_root:
            return {}
        return {
            "portable_root": portable_root,
            "xdg_config_home": xdg_config_home,
            "xdg_data_home": xdg_data_home,
            "xdg_cache_home": xdg_cache_home,
            "config_root": config_root,
            "data_root": data_root,
            "save_path": os.path.join(data_root, "save"),
            "state_path": os.path.join(data_root, "state"),
            "screenshots_path": os.path.join(data_root, "screenshots"),
        }

    def _load_ini_parser(self, path: str) -> configparser.RawConfigParser:
        parser = configparser.RawConfigParser(interpolation=None, strict=False)
        parser.optionxform = str
        normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
        if normalized and os.path.isfile(normalized):
            try:
                parser.read(normalized, encoding="utf-8")
            except configparser.Error:
                parser = configparser.RawConfigParser(interpolation=None, strict=False)
                parser.optionxform = str
        return parser

    def _ensure_section(self, parser: configparser.RawConfigParser, section: str) -> None:
        if not parser.has_section(section):
            parser.add_section(section)

    def _write_ini_file(self, path: str, parser: configparser.RawConfigParser, *, prefix: str) -> str:
        os.makedirs(os.path.dirname(path), mode=0o755, exist_ok=True)
        existed = os.path.isfile(path)
        backup_path = ""
        if existed:
            backup_path = f"{path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(path, backup_path)
        fd, tmp_path = tempfile.mkstemp(prefix=prefix, suffix=".ini", dir=os.path.dirname(path))
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                parser.write(handle, space_around_delimiters=True)
            os.replace(tmp_path, path)
        except Exception:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            raise
        return backup_path

    def _seed_config_parser(self, parser: configparser.RawConfigParser) -> bool:
        changed = False
        for section in ("frontend", "nestopia"):
            if not parser.has_section(section):
                parser.add_section(section)
                changed = True
        for key, value in NESTOPIA_FRONTEND_DEFAULTS.items():
            current = str(parser.get("frontend", key, fallback="") or "").strip()
            if current != value:
                parser.set("frontend", key, value)
                changed = True
        for key, value in NESTOPIA_CORE_DEFAULTS.items():
            current = str(parser.get("nestopia", key, fallback="") or "").strip()
            if current != value:
                parser.set("nestopia", key, value)
                changed = True
        return changed

    def _seed_input_parser(self, parser: configparser.RawConfigParser) -> bool:
        changed = False
        for section in (NESTOPIA_PRIMARY_INPUT_SECTION, NESTOPIA_LEGACY_INPUT_SECTION):
            if not parser.has_section(section):
                parser.add_section(section)
                changed = True
            for key, value in NESTOPIA_STEAM_DECK_INPUT_DEFAULTS.items():
                current = str(parser.get(section, key, fallback="") or "").strip()
                if current != value:
                    parser.set(section, key, value)
                    changed = True
        return changed

    def write_configs(self, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        runtime_dirs = self._runtime_dirs(root)
        config_path = self._config_path(root)
        input_config_path = self._input_config_path(root)
        if not root or not runtime_dirs or not config_path or not input_config_path:
            raise ValueError("Nestopia 配置目录无效")

        for path in runtime_dirs.values():
            if str(path or "").strip():
                os.makedirs(path, mode=0o755, exist_ok=True)

        config_exists = os.path.isfile(config_path)
        input_exists = os.path.isfile(input_config_path)
        config_parser = self._load_ini_parser(config_path)
        input_parser = self._load_ini_parser(input_config_path)
        config_changed = self._seed_config_parser(config_parser)
        input_changed = self._seed_input_parser(input_parser)

        config_backup_path = ""
        input_backup_path = ""
        config_written = bool(config_changed or not config_exists)
        input_written = bool(input_changed or not input_exists)
        if config_written:
            config_backup_path = self._write_ini_file(config_path, config_parser, prefix="nestopia_cfg_")
        if input_written:
            input_backup_path = self._write_ini_file(input_config_path, input_parser, prefix="nestopia_input_")
        return {
            "config_path": config_path,
            "input_config_path": input_config_path,
            "config_backup_path": config_backup_path,
            "input_backup_path": input_backup_path,
            "config_written": config_written,
            "input_written": input_written,
            "runtime_dirs": runtime_dirs,
        }

    def _write_launcher(self, root_dir: str, executable: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        runtime_dirs = self._runtime_dirs(root)
        config_path = self._config_path(root)
        if not root or not os.path.isdir(root) or not app_path or not os.path.isfile(app_path) or not runtime_dirs or not config_path:
            return ""

        launcher_path = self._launcher_path(root)
        script_text = "\n".join(
            [
                "#!/usr/bin/env bash",
                "set -u",
                f'ROOT_DIR="{root}"',
                f'APP_PATH="{app_path}"',
                f'XDG_CONFIG_HOME="{runtime_dirs["xdg_config_home"]}"',
                f'XDG_DATA_HOME="{runtime_dirs["xdg_data_home"]}"',
                f'XDG_CACHE_HOME="{runtime_dirs["xdg_cache_home"]}"',
                'export XDG_CONFIG_HOME',
                'export XDG_DATA_HOME',
                'export XDG_CACHE_HOME',
                'export SDL_GAMECONTROLLER_ALLOW_STEAM_VIRTUAL_GAMEPAD=1',
                'uid="$(id -u)"',
                'runtime_dir="${XDG_RUNTIME_DIR:-/run/user/$uid}"',
                'if [ -d "$runtime_dir" ]; then',
                '  export XDG_RUNTIME_DIR="$runtime_dir"',
                '  if [ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ] && [ -S "$runtime_dir/bus" ]; then',
                '    export DBUS_SESSION_BUS_ADDRESS="unix:path=$runtime_dir/bus"',
                "  fi",
                "fi",
                'mkdir -p "$XDG_CONFIG_HOME/nestopia" "$XDG_DATA_HOME/nestopia" "$XDG_CACHE_HOME"',
                'cd "$ROOT_DIR" || exit 1',
                'exec "$APP_PATH" --fullscreen "$@"',
                "",
            ]
        )
        with open(launcher_path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(script_text)
        os.chmod(launcher_path, 0o755)
        return launcher_path

    def _repair_runtime_access(self, service: Any, root_dir: str, executable: str, launcher_path: str = "") -> None:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        launcher = os.path.realpath(os.path.expanduser(str(launcher_path or "").strip())) if launcher_path else ""
        runtime_dirs = self._runtime_dirs(root)
        config_path = self._config_path(root)
        input_config_path = self._input_config_path(root)
        if not root or not os.path.isdir(root) or not runtime_dirs:
            return

        try:
            _target_user, target_uid, target_gid, _target_home = service._runtime_repair_user_context()
        except Exception:
            target_uid = os.getuid()
            target_gid = os.getgid()

        writable_dirs = {
            os.path.realpath(path)
            for path in runtime_dirs.values()
            if str(path or "").strip()
        }
        exec_paths = {path for path in (app_path, launcher) if path}

        def apply_path(path: str, *, is_dir: bool, writable: bool = False, executable_flag: bool = False) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or not os.path.exists(normalized):
                return
            try:
                if os.geteuid() == 0:
                    os.chown(normalized, int(target_uid), int(target_gid))
            except Exception:
                pass
            try:
                if is_dir:
                    os.chmod(normalized, 0o775 if writable else 0o755)
                elif executable_flag or normalized in exec_paths:
                    os.chmod(normalized, 0o755)
                else:
                    os.chmod(normalized, 0o664 if writable else 0o644)
            except Exception:
                pass

        apply_path(root, is_dir=True, writable=True)
        for dirpath, dirnames, filenames in os.walk(root):
            normalized_dirpath = os.path.realpath(dirpath)
            apply_path(normalized_dirpath, is_dir=True, writable=(normalized_dirpath in writable_dirs or normalized_dirpath == root))
            for name in list(dirnames):
                child_dir = os.path.join(dirpath, name)
                normalized_child = os.path.realpath(child_dir)
                apply_path(child_dir, is_dir=True, writable=(normalized_child in writable_dirs))
            for name in list(filenames):
                candidate = os.path.join(dirpath, name)
                apply_path(
                    candidate,
                    is_dir=False,
                    writable=(normalized_dirpath in writable_dirs),
                    executable_flag=(os.path.realpath(candidate) in exec_paths),
                )

        apply_path(config_path, is_dir=False, writable=True)
        apply_path(input_config_path, is_dir=False, writable=True)
        for path in runtime_dirs.values():
            apply_path(path, is_dir=True, writable=True)

    def _find_executable(self, root_dir: str, max_depth: int = 6) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        if os.path.isfile(root):
            lower = os.path.basename(root).strip().lower()
            if lower == NESTOPIA_LAUNCHER_FILENAME.lower():
                return ""
            if "nestopia" in lower and (lower.endswith(".appimage") or os.access(root, os.X_OK)):
                return root
            return ""
        if not os.path.isdir(root):
            return ""

        best_path = ""
        best_rank: Tuple[int, int, int] = (99, 999, 99999)
        base_depth = root.count(os.sep)
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []
            for name in filenames:
                lower = str(name or "").strip().lower()
                if not lower or "nestopia" not in lower:
                    continue
                if lower == NESTOPIA_LAUNCHER_FILENAME.lower():
                    continue
                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                is_appimage = lower.endswith(".appimage")
                is_exec = os.access(candidate, os.X_OK)
                if not is_appimage and not is_exec:
                    continue

                priority = 4
                if lower == "nestopia-1.53.2-1-anylinux-x86_64.appimage":
                    priority = 0
                elif lower == "nestopia.appimage":
                    priority = 1
                elif lower == "nestopia":
                    priority = 2
                elif lower in NESTOPIA_EXECUTABLE_CANDIDATES:
                    priority = 3
                rank = (priority, max(0, depth), len(candidate))
                if rank < best_rank:
                    best_rank = rank
                    best_path = candidate
        return best_path

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "exe_path": "",
            "appimage_path": "",
            "launcher_path": "",
            "config_path": "",
            "input_config_path": "",
            "config_backup_path": "",
            "input_backup_path": "",
            "messages": [],
            "emulator_dir_updated": False,
        }
        if not root or not os.path.isdir(root):
            result["messages"].append(f"{self.display_name} 初始化失败: 安装目录无效")
            return result

        exe_path = self._find_executable(root)
        if not exe_path or not os.path.isfile(exe_path):
            result["messages"].append(f"未找到 {self.display_name} AppImage")
            return result

        result["appimage_path"] = exe_path
        try:
            current_mode = os.stat(exe_path).st_mode
            os.chmod(exe_path, current_mode | 0o111)
            result["messages"].append(f"{self.display_name} 可执行文件已准备就绪")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 执行权限设置失败: {exc}")

        try:
            config_result = self.write_configs(root)
            result["config_path"] = str(config_result.get("config_path", "") or "")
            result["input_config_path"] = str(config_result.get("input_config_path", "") or "")
            result["config_backup_path"] = str(config_result.get("config_backup_path", "") or "")
            result["input_backup_path"] = str(config_result.get("input_backup_path", "") or "")
            result["messages"].append(f"{self.display_name} 已写入全屏与路径默认配置")
            result["messages"].append(f"{self.display_name} 已写入 Steam Deck 手柄默认映射")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 配置写入失败: {exc}")

        try:
            launcher_path = self._write_launcher(root, exe_path)
            if launcher_path:
                result["launcher_path"] = launcher_path
                result["exe_path"] = launcher_path
                result["messages"].append(f"{self.display_name} 启动脚本已生成")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 启动脚本生成失败: {exc}")

        try:
            self._repair_runtime_access(service, root, exe_path, result.get("launcher_path", ""))
            result["messages"].append(f"{self.display_name} 运行目录权限已修复")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 运行目录权限修复失败: {exc}")

        if result.get("exe_path"):
            result["emulator_dir_updated"] = True
        else:
            result["exe_path"] = exe_path

        return result

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets = super().permission_repair_targets(service, root_dir=root_dir, exe_path=exe_path)
        seen = {str(path or "").strip() for path in targets}

        def push(path: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or normalized in seen or not os.path.isdir(normalized):
                return
            seen.add(normalized)
            targets.append(normalized)

        push(root_dir)
        for path in self._runtime_dirs(root_dir).values():
            push(path)
        return targets

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        diagnostics: Dict[str, Any] = {
            "checked": [],
            "source": "",
            "root_dir": "",
            "exe_path": "",
            "appimage_path": "",
            "launcher_path": "",
            "config_path": "",
            "input_config_path": "",
            "xdg_config_home": "",
            "xdg_data_home": "",
            "xdg_cache_home": "",
        }

        def try_dir(root_dir: str, *, source: str) -> str:
            root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
            if not root:
                return ""
            diagnostics["checked"].append({"source": source, "root_dir": root})
            if os.path.isfile(root):
                appimage = self._find_executable(root)
                if not appimage:
                    return ""
                root = os.path.dirname(appimage)
            elif os.path.isdir(root):
                appimage = self._find_executable(root)
                if not appimage:
                    return ""
            else:
                return ""

            launcher = self._launcher_path(root)
            runtime_dirs = self._runtime_dirs(root)
            exe_path = launcher if os.path.isfile(launcher) and os.access(launcher, os.X_OK) else appimage
            diagnostics["source"] = source
            diagnostics["root_dir"] = root
            diagnostics["exe_path"] = exe_path
            diagnostics["appimage_path"] = appimage
            diagnostics["launcher_path"] = launcher
            diagnostics["config_path"] = self._config_path(root)
            diagnostics["input_config_path"] = self._input_config_path(root)
            diagnostics["xdg_config_home"] = str(runtime_dirs.get("xdg_config_home", "") or "")
            diagnostics["xdg_data_home"] = str(runtime_dirs.get("xdg_data_home", "") or "")
            diagnostics["xdg_cache_home"] = str(runtime_dirs.get("xdg_cache_home", "") or "")
            return exe_path

        for source, root_dir in self._iter_managed_root_candidates(service, extra_aliases=("nes",)):
            exe = try_dir(root_dir, source=source)
            if exe:
                try:
                    self._repair_runtime_access(
                        service,
                        str(diagnostics.get("root_dir", "") or root_dir),
                        str(diagnostics.get("appimage_path", "") or exe),
                        str(diagnostics.get("launcher_path", "") or ""),
                    )
                except Exception:
                    pass
                return exe, diagnostics

        return "", diagnostics

    def get_status(self, service: Any) -> Dict[str, Any]:
        exe_path, diagnostics = self.resolve_executable(service)
        appimage_path = str(diagnostics.get("appimage_path", "") or "").strip()
        launcher_path = str(diagnostics.get("launcher_path", "") or "").strip()
        has_appimage = bool(appimage_path and os.path.isfile(appimage_path))
        has_launcher = bool(launcher_path and os.path.isfile(launcher_path) and os.access(launcher_path, os.X_OK))
        installed = bool(has_appimage and has_launcher and exe_path)
        if installed:
            message = f"已检测到 {self.display_name} 模拟器"
        elif has_appimage and not has_launcher:
            message = f"已检测到 {self.display_name} AppImage，但启动脚本缺失，请重新修复或下载"
        else:
            message = f"未检测到 {self.display_name} 模拟器，请先在设置页下载/配置"
        diagnostics["appimage_present"] = has_appimage
        diagnostics["launcher_present"] = has_launcher
        diagnostics["input_section"] = NESTOPIA_PRIMARY_INPUT_SECTION
        diagnostics["legacy_input_section"] = NESTOPIA_LEGACY_INPUT_SECTION
        diagnostics["input_config_repaired"] = False
        diagnostics["input_config_error"] = ""

        root_dir = str(diagnostics.get("root_dir", "") or "").strip()
        if has_appimage and root_dir and os.path.isdir(root_dir):
            try:
                repair_result = self.write_configs(root_dir)
                repaired = bool(
                    repair_result.get("config_written")
                    or repair_result.get("input_written")
                )
                diagnostics["config_path"] = str(repair_result.get("config_path", "") or diagnostics.get("config_path", "") or "")
                diagnostics["input_config_path"] = str(
                    repair_result.get("input_config_path", "") or diagnostics.get("input_config_path", "") or ""
                )
                diagnostics["input_config_repaired"] = repaired
                if repaired and installed:
                    message = f"已检测到 {self.display_name} 模拟器，并已修正手柄默认映射"
            except Exception as exc:
                diagnostics["input_config_error"] = str(exc)
        return {
            "installed": installed,
            "exe_path": str(exe_path or ""),
            "message": message,
            "diagnostics": diagnostics,
        }

class MameEmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=MAME_EMULATOR_ID,
        display_name=MAME_DISPLAY_NAME,
        package_game_id=ARCADE_EMULATOR_PACKAGE_GAME_ID,
        platform="arcade",
        source_name="arcade",
    )


class BlastEmEmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=BLASTEM_EMULATOR_ID,
        display_name=BLASTEM_DISPLAY_NAME,
        package_game_id=MD_EMULATOR_PACKAGE_GAME_ID,
        platform="md",
        source_name="md",
    )

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        base = str(launch_options or "").strip()
        escaped = str(game_path or "").replace('"', '\\"')
        if not escaped:
            return base
        return f'"{escaped}" {base}'.strip()

    def _portable_root(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        return os.path.join(root, BLASTEM_PORTABLE_DIRNAME)

    def _config_home(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, ".config")

    def _data_home(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, ".local", "share")

    def _cache_home(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, ".cache")

    def _config_root(self, root_dir: str) -> str:
        config_home = self._config_home(root_dir)
        if not config_home:
            return ""
        return os.path.join(config_home, "blastem")

    def _config_path(self, root_dir: str) -> str:
        config_root = self._config_root(root_dir)
        if not config_root:
            return ""
        return os.path.join(config_root, BLASTEM_CONFIG_FILENAME)

    def _data_root(self, root_dir: str) -> str:
        data_home = self._data_home(root_dir)
        if not data_home:
            return ""
        return os.path.join(data_home, "blastem")

    def _screenshots_path(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, "screenshots")

    def _default_config_path(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        return os.path.join(root, BLASTEM_DEFAULT_CONFIG_FILENAME)

    def _launcher_path(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        return os.path.join(root, BLASTEM_LAUNCHER_FILENAME)

    def _runtime_dirs(self, root_dir: str) -> Dict[str, str]:
        portable_root = self._portable_root(root_dir)
        config_home = self._config_home(root_dir)
        data_home = self._data_home(root_dir)
        cache_home = self._cache_home(root_dir)
        config_root = self._config_root(root_dir)
        data_root = self._data_root(root_dir)
        screenshots_path = self._screenshots_path(root_dir)
        if not portable_root or not config_home or not data_home or not cache_home or not config_root or not data_root or not screenshots_path:
            return {}
        return {
            "portable_root": portable_root,
            "config_home": config_home,
            "data_home": data_home,
            "cache_home": cache_home,
            "config_root": config_root,
            "data_root": data_root,
            "screenshots_path": screenshots_path,
        }

    def _read_text_file(self, path: str) -> str:
        normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
        if not normalized or not os.path.isfile(normalized):
            return ""
        try:
            with open(normalized, "r", encoding="utf-8") as handle:
                return handle.read()
        except UnicodeDecodeError:
            with open(normalized, "r", encoding="utf-8", errors="ignore") as handle:
                return handle.read()
        except Exception:
            return ""

    def _scan_top_level_sections(self, lines: List[str]) -> Dict[str, Tuple[int, int]]:
        sections: Dict[str, Tuple[int, int]] = {}
        depth = 0
        current_name = ""
        current_start = -1
        for index, line in enumerate(lines):
            stripped = str(line or "").strip()
            if depth == 0:
                match = re.match(r"^([A-Za-z0-9_.-]+)\s*\{\s*$", stripped)
                if match:
                    current_name = str(match.group(1) or "").strip()
                    current_start = index
            depth += line.count("{")
            depth -= line.count("}")
            if current_name and depth == 0 and current_start >= 0:
                sections[current_name] = (current_start, index)
                current_name = ""
                current_start = -1
        return sections

    def _set_top_level_value(
        self,
        text: str,
        *,
        section: str,
        key: str,
        value: str,
        overwrite: bool,
    ) -> Tuple[str, bool]:
        content = str(text or "").replace("\r\n", "\n").replace("\r", "\n")
        lines = content.split("\n")
        if len(lines) == 1 and lines[0] == "":
            lines = []
        sections = self._scan_top_level_sections(lines)
        changed = False

        if section in sections:
            start, end = sections[section]
            nested_depth = 1
            insert_at = end
            replaced = False
            for index in range(start + 1, end):
                line = lines[index]
                stripped = str(line or "").strip()
                if nested_depth == 1 and stripped and not stripped.startswith("#"):
                    match = re.match(rf"^{re.escape(key)}(?:\s+(.*?))?\s*$", stripped)
                    if match:
                        if overwrite:
                            prefix = re.match(r"^\s*", line).group(0) if re.match(r"^\s*", line) else "\t"
                            next_line = f"{prefix}{key} {value}".rstrip()
                            if next_line != line:
                                lines[index] = next_line
                                changed = True
                        replaced = True
                        break
                nested_depth += line.count("{")
                nested_depth -= line.count("}")
            if not replaced:
                lines.insert(insert_at, f"\t{key} {value}".rstrip())
                changed = True
        else:
            if lines and str(lines[-1]).strip():
                lines.append("")
            lines.extend(
                [
                    f"{section} {{",
                    f"\t{key} {value}".rstrip(),
                    "}",
                ]
            )
            changed = True

        next_text = "\n".join(lines).rstrip("\n") + "\n"
        return next_text, changed

    def _write_text_file(self, path: str, content: str, *, prefix: str) -> str:
        normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
        if not normalized:
            raise ValueError("配置文件路径无效")
        os.makedirs(os.path.dirname(normalized), mode=0o755, exist_ok=True)
        backup_path = ""
        if os.path.isfile(normalized):
            backup_path = f"{normalized}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(normalized, backup_path)
        fd, tmp_path = tempfile.mkstemp(prefix=prefix, suffix=".cfg", dir=os.path.dirname(normalized))
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(str(content or "").replace("\r\n", "\n").replace("\r", "\n"))
            os.replace(tmp_path, normalized)
        except Exception:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            raise
        return backup_path

    def write_configs(self, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        runtime_dirs = self._runtime_dirs(root)
        config_path = self._config_path(root)
        default_config_path = self._default_config_path(root)
        if not root or not runtime_dirs or not config_path:
            raise ValueError("BlastEm 配置目录无效")

        for path in runtime_dirs.values():
            if str(path or "").strip():
                os.makedirs(path, mode=0o755, exist_ok=True)

        config_exists = os.path.isfile(config_path)
        config_text = self._read_text_file(config_path)
        if not config_text:
            config_text = self._read_text_file(default_config_path)
        if not config_text:
            config_text = ""

        changed = False
        next_text = config_text
        fullscreen_overwrite = not config_exists

        next_text, delta = self._set_top_level_value(
            next_text,
            section="video",
            key="fullscreen",
            value="on",
            overwrite=fullscreen_overwrite,
        )
        changed = changed or delta
        next_text, delta = self._set_top_level_value(
            next_text,
            section="ui",
            key="initial_path",
            value="$EXEDIR",
            overwrite=True,
        )
        changed = changed or delta
        next_text, delta = self._set_top_level_value(
            next_text,
            section="ui",
            key="remember_path",
            value="on",
            overwrite=not config_exists,
        )
        changed = changed or delta
        next_text, delta = self._set_top_level_value(
            next_text,
            section="ui",
            key="screenshot_path",
            value="$HOME/screenshots",
            overwrite=True,
        )
        changed = changed or delta
        next_text, delta = self._set_top_level_value(
            next_text,
            section="ui",
            key="save_path",
            value="$USERDATA/blastem/$ROMNAME",
            overwrite=True,
        )
        changed = changed or delta

        config_backup_path = ""
        config_written = bool(changed or not config_exists)
        if config_written:
            config_backup_path = self._write_text_file(config_path, next_text, prefix="blastem_cfg_")
        return {
            "config_path": config_path,
            "config_backup_path": config_backup_path,
            "config_written": config_written,
            "runtime_dirs": runtime_dirs,
            "default_config_path": default_config_path,
        }

    def _write_launcher(self, root_dir: str, executable: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        runtime_dirs = self._runtime_dirs(root)
        if not root or not os.path.isdir(root) or not app_path or not os.path.isfile(app_path) or not runtime_dirs:
            return ""

        launcher_path = self._launcher_path(root)
        portable_root = runtime_dirs["portable_root"]
        config_home = runtime_dirs["config_home"]
        data_home = runtime_dirs["data_home"]
        cache_home = runtime_dirs["cache_home"]
        script_text = "\n".join(
            [
                "#!/usr/bin/env bash",
                "set -u",
                f'ROOT_DIR="{root}"',
                f'APP_PATH="{app_path}"',
                f'HOME_DIR="{portable_root}"',
                f'XDG_CONFIG_HOME="{config_home}"',
                f'XDG_DATA_HOME="{data_home}"',
                f'XDG_CACHE_HOME="{cache_home}"',
                'export HOME="$HOME_DIR"',
                'export XDG_CONFIG_HOME',
                'export XDG_DATA_HOME',
                'export XDG_CACHE_HOME',
                'export SDL_GAMECONTROLLER_ALLOW_STEAM_VIRTUAL_GAMEPAD=1',
                'export LD_LIBRARY_PATH="$ROOT_DIR/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"',
                'uid="$(id -u)"',
                'runtime_dir="${XDG_RUNTIME_DIR:-/run/user/$uid}"',
                'if [ -d "$runtime_dir" ]; then',
                '  export XDG_RUNTIME_DIR="$runtime_dir"',
                '  if [ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ] && [ -S "$runtime_dir/bus" ]; then',
                '    export DBUS_SESSION_BUS_ADDRESS="unix:path=$runtime_dir/bus"',
                "  fi",
                "fi",
                'mkdir -p "$XDG_CONFIG_HOME/blastem" "$XDG_DATA_HOME/blastem" "$XDG_CACHE_HOME" "$HOME_DIR/screenshots"',
                'cd "$ROOT_DIR" || exit 1',
                'exec "$APP_PATH" "$@"',
                "",
            ]
        )
        with open(launcher_path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(script_text)
        os.chmod(launcher_path, 0o755)
        return launcher_path

    def _repair_runtime_access(self, service: Any, root_dir: str, executable: str, launcher_path: str = "") -> None:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        launcher = os.path.realpath(os.path.expanduser(str(launcher_path or "").strip())) if launcher_path else ""
        runtime_dirs = self._runtime_dirs(root)
        config_path = self._config_path(root)
        if not root or not os.path.isdir(root) or not runtime_dirs:
            return

        try:
            _target_user, target_uid, target_gid, _target_home = service._runtime_repair_user_context()
        except Exception:
            target_uid = os.getuid()
            target_gid = os.getgid()

        writable_dirs = {
            os.path.realpath(path)
            for path in runtime_dirs.values()
            if str(path or "").strip()
        }
        exec_paths = {path for path in (app_path, launcher) if path}

        def apply_path(path: str, *, is_dir: bool, writable: bool = False, executable_flag: bool = False) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or not os.path.exists(normalized):
                return
            try:
                if os.geteuid() == 0:
                    os.chown(normalized, int(target_uid), int(target_gid))
            except Exception:
                pass
            try:
                if is_dir:
                    os.chmod(normalized, 0o775 if writable else 0o755)
                elif executable_flag or normalized in exec_paths:
                    os.chmod(normalized, 0o755)
                else:
                    os.chmod(normalized, 0o664 if writable else 0o644)
            except Exception:
                pass

        apply_path(root, is_dir=True, writable=True)
        for dirpath, dirnames, filenames in os.walk(root):
            normalized_dirpath = os.path.realpath(dirpath)
            apply_path(normalized_dirpath, is_dir=True, writable=(normalized_dirpath in writable_dirs or normalized_dirpath == root))
            for name in list(dirnames):
                child_dir = os.path.join(dirpath, name)
                normalized_child = os.path.realpath(child_dir)
                apply_path(child_dir, is_dir=True, writable=(normalized_child in writable_dirs))
            for name in list(filenames):
                candidate = os.path.join(dirpath, name)
                apply_path(
                    candidate,
                    is_dir=False,
                    writable=(normalized_dirpath in writable_dirs),
                    executable_flag=(os.path.realpath(candidate) in exec_paths),
                )

        apply_path(config_path, is_dir=False, writable=True)
        for path in runtime_dirs.values():
            apply_path(path, is_dir=True, writable=True)

    def _find_executable(self, root_dir: str, max_depth: int = 6) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        if os.path.isfile(root):
            lower = os.path.basename(root).strip().lower()
            if lower == BLASTEM_LAUNCHER_FILENAME.lower():
                return ""
            if lower in BLASTEM_EXECUTABLE_CANDIDATES and os.access(root, os.X_OK):
                return root
            return ""
        if not os.path.isdir(root):
            return ""

        best_path = ""
        best_rank: Tuple[int, int, int] = (99, 999, 99999)
        base_depth = root.count(os.sep)
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []
            for name in filenames:
                lower = str(name or "").strip().lower()
                if not lower or lower == BLASTEM_LAUNCHER_FILENAME.lower():
                    continue
                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate) or not os.access(candidate, os.X_OK):
                    continue
                if lower == "blastem":
                    priority = 0
                elif lower in BLASTEM_EXECUTABLE_CANDIDATES:
                    priority = 1
                elif "blastem" in lower:
                    priority = 2
                else:
                    continue
                rank = (priority, max(0, depth), len(candidate))
                if rank < best_rank:
                    best_rank = rank
                    best_path = candidate
        return best_path

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "exe_path": "",
            "binary_path": "",
            "launcher_path": "",
            "config_path": "",
            "config_backup_path": "",
            "messages": [],
            "emulator_dir_updated": False,
        }
        if not root or not os.path.isdir(root):
            result["messages"].append(f"{self.display_name} 初始化失败: 安装目录无效")
            return result

        exe_path = self._find_executable(root)
        if not exe_path or not os.path.isfile(exe_path):
            result["messages"].append(f"未找到 {self.display_name} 可执行文件")
            return result

        result["binary_path"] = exe_path
        try:
            current_mode = os.stat(exe_path).st_mode
            os.chmod(exe_path, current_mode | 0o111)
            result["messages"].append(f"{self.display_name} 可执行文件已准备就绪")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 执行权限设置失败: {exc}")

        try:
            config_result = self.write_configs(root)
            result["config_path"] = str(config_result.get("config_path", "") or "")
            result["config_backup_path"] = str(config_result.get("config_backup_path", "") or "")
            result["emulator_dir_updated"] = bool(config_result.get("config_written"))
            result["messages"].append(f"{self.display_name} 已写入便携运行与存档路径配置")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 配置写入失败: {exc}")

        try:
            launcher_path = self._write_launcher(root, exe_path)
            if launcher_path:
                result["launcher_path"] = launcher_path
                result["exe_path"] = launcher_path
                result["messages"].append(f"{self.display_name} 启动脚本已生成")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 启动脚本生成失败: {exc}")

        try:
            self._repair_runtime_access(service, root, exe_path, result.get("launcher_path", ""))
            result["messages"].append(f"{self.display_name} 运行目录权限已修复")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 运行目录权限修复失败: {exc}")

        if result.get("exe_path"):
            result["emulator_dir_updated"] = True
        else:
            result["exe_path"] = exe_path

        return result

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets = super().permission_repair_targets(service, root_dir=root_dir, exe_path=exe_path)
        seen = {str(path or "").strip() for path in targets}

        def push(path: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or normalized in seen or not os.path.isdir(normalized):
                return
            seen.add(normalized)
            targets.append(normalized)

        push(root_dir)
        for path in self._runtime_dirs(root_dir).values():
            push(path)
        return targets

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        diagnostics: Dict[str, Any] = {
            "checked": [],
            "source": "",
            "root_dir": "",
            "exe_path": "",
            "binary_path": "",
            "launcher_path": "",
            "config_path": "",
            "portable_root": "",
            "config_home": "",
            "data_home": "",
            "cache_home": "",
            "screenshots_path": "",
        }

        def try_dir(root_dir: str, *, source: str) -> str:
            root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
            if not root:
                return ""
            if os.path.isfile(root):
                root = os.path.dirname(root)
            diagnostics["checked"].append({"source": source, "root_dir": root})
            if not os.path.isdir(root):
                return ""

            binary_path = self._find_executable(root, max_depth=8)
            if not binary_path or not os.path.isfile(binary_path):
                return ""

            config_path = self._config_path(root)
            launcher_path = self._launcher_path(root)
            runtime_dirs = self._runtime_dirs(root)
            try:
                self.write_configs(root)
            except Exception:
                pass
            if not (os.path.isfile(launcher_path) and os.access(launcher_path, os.X_OK)):
                try:
                    created_launcher = self._write_launcher(root, binary_path)
                    if created_launcher:
                        launcher_path = created_launcher
                except Exception:
                    pass
            try:
                self._repair_runtime_access(service, root, binary_path, launcher_path)
            except Exception:
                pass

            exe_path = launcher_path if os.path.isfile(launcher_path) and os.access(launcher_path, os.X_OK) else binary_path
            diagnostics["source"] = source
            diagnostics["root_dir"] = root
            diagnostics["exe_path"] = exe_path
            diagnostics["binary_path"] = binary_path
            diagnostics["launcher_path"] = launcher_path
            diagnostics["config_path"] = config_path
            diagnostics["portable_root"] = str(runtime_dirs.get("portable_root", "") or "")
            diagnostics["config_home"] = str(runtime_dirs.get("config_home", "") or "")
            diagnostics["data_home"] = str(runtime_dirs.get("data_home", "") or "")
            diagnostics["cache_home"] = str(runtime_dirs.get("cache_home", "") or "")
            diagnostics["screenshots_path"] = str(runtime_dirs.get("screenshots_path", "") or "")
            return exe_path

        for source, root_dir in self._iter_managed_root_candidates(
            service,
            extra_aliases=("genesis", "mega-drive", "megadrive"),
        ):
            exe = try_dir(root_dir, source=source)
            if exe:
                return exe, diagnostics

        return "", diagnostics

    def get_status(self, service: Any) -> Dict[str, Any]:
        exe_path, diagnostics = self.resolve_executable(service)
        binary_path = str(diagnostics.get("binary_path", "") or "").strip()
        launcher_path = str(diagnostics.get("launcher_path", "") or "").strip()
        has_binary = bool(binary_path and os.path.isfile(binary_path))
        has_launcher = bool(launcher_path and os.path.isfile(launcher_path) and os.access(launcher_path, os.X_OK))
        installed = bool(has_binary and has_launcher and exe_path)
        if installed:
            message = f"已检测到 {self.display_name} 模拟器"
        elif has_binary and not has_launcher:
            message = f"已检测到 {self.display_name} 可执行文件，但启动脚本缺失，请重新修复或下载"
        else:
            message = f"未检测到 {self.display_name} 模拟器，请先在设置页下载/配置"
        diagnostics["binary_present"] = has_binary
        diagnostics["launcher_present"] = has_launcher
        return {
            "installed": installed,
            "exe_path": str(exe_path or ""),
            "message": message,
            "diagnostics": diagnostics,
        }


class ThreeDsEmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=THREEDS_EMULATOR_ID,
        display_name=THREEDS_DISPLAY_NAME,
        package_game_id=THREEDS_EMULATOR_PACKAGE_GAME_ID,
        platform="3ds",
        source_name="3ds",
    )

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        base = str(launch_options or "").strip()
        escaped = str(game_path or "").replace('"', '\\"')
        if not escaped:
            return base
        return f'"{escaped}" {base}'.strip()

    def _portable_root(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        return os.path.join(root, ".freedeck-3ds")

    def _config_root(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, "config", THREEDS_CONFIG_APP_DIRNAME)

    def _data_root(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, "share", THREEDS_CONFIG_APP_DIRNAME)

    def _cache_root(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, "cache")

    def _config_path(self, root_dir: str) -> str:
        config_root = self._config_root(root_dir)
        if not config_root:
            return ""
        return os.path.join(config_root, THREEDS_CONFIG_FILENAME)

    def _launcher_path(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        return os.path.join(root, THREEDS_LAUNCHER_FILENAME)

    def _runtime_dirs(self, root_dir: str) -> Dict[str, str]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        portable_root = self._portable_root(root)
        config_root = self._config_root(root)
        data_root = self._data_root(root)
        cache_root = self._cache_root(root)
        if not root or not portable_root or not config_root or not data_root or not cache_root:
            return {}
        return {
            "root": root,
            "portable_root": portable_root,
            "config_root": config_root,
            "data_root": data_root,
            "cache_root": cache_root,
            "nand_path": os.path.join(data_root, "nand"),
            "sdmc_path": os.path.join(data_root, "sdmc"),
            "states_path": os.path.join(data_root, "states"),
            "load_path": os.path.join(data_root, "load"),
            "dump_path": os.path.join(data_root, "dump"),
            "screenshots_path": os.path.join(data_root, "screenshots"),
        }

    def _load_config_parser(self, existing_config_path: str = "") -> configparser.RawConfigParser:
        parser = configparser.RawConfigParser(interpolation=None, strict=False)
        parser.optionxform = str

        template_path = THREEDS_TEMPLATE_CONFIG_PATH
        if template_path and os.path.isfile(template_path):
            try:
                parser.read(template_path, encoding="utf-8-sig")
            except Exception:
                parser = configparser.RawConfigParser(interpolation=None, strict=False)
                parser.optionxform = str

        existing_path = os.path.realpath(os.path.expanduser(str(existing_config_path or "").strip()))
        if existing_path and os.path.isfile(existing_path):
            try:
                parser.read(existing_path, encoding="utf-8-sig")
            except Exception:
                pass

        return parser

    def _ensure_section(self, parser: configparser.RawConfigParser, section: str) -> None:
        if not parser.has_section(section):
            parser.add_section(section)

    def _write_config_parser(self, path: str, parser: configparser.RawConfigParser) -> str:
        os.makedirs(os.path.dirname(path), mode=0o755, exist_ok=True)
        existed = os.path.isfile(path)
        backup_path = ""
        if existed:
            backup_path = f"{path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(path, backup_path)

        fd, tmp_path = tempfile.mkstemp(prefix="lime3ds_", suffix=".ini", dir=os.path.dirname(path))
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                parser.write(handle, space_around_delimiters=False)
            os.replace(tmp_path, path)
        except Exception:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            raise
        return backup_path

    def write_configs(self, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        config_path = self._config_path(root)
        portable_root = self._portable_root(root)
        config_root = self._config_root(root)
        runtime_dirs = self._runtime_dirs(root)
        if not root or not config_path or not portable_root or not config_root or not runtime_dirs:
            raise ValueError("3DS 配置目录无效")

        for path in runtime_dirs.values():
            if str(path or "").strip():
                os.makedirs(path, mode=0o755, exist_ok=True)

        parser = self._load_config_parser(config_path)
        for section in ("Controls", "Data%20Storage", "UI"):
            self._ensure_section(parser, section)

        nand_path = runtime_dirs["nand_path"].rstrip("/") + "/"
        sdmc_path = runtime_dirs["sdmc_path"].rstrip("/") + "/"
        screenshots_path = runtime_dirs["screenshots_path"].rstrip("/") + "/"

        parser.set("Controls", "profile", "2")
        parser.set("Controls", "profile\\default", "false")

        parser.set("Data%20Storage", "nand_directory", nand_path)
        parser.set("Data%20Storage", "nand_directory\\default", "false")
        parser.set("Data%20Storage", "sdmc_directory", sdmc_path)
        parser.set("Data%20Storage", "sdmc_directory\\default", "false")
        parser.set("Data%20Storage", "use_custom_storage", "true")
        parser.set("Data%20Storage", "use_custom_storage\\default", "false")
        parser.set("Data%20Storage", "use_virtual_sd", "true")
        parser.set("Data%20Storage", "use_virtual_sd\\default", "true")

        parser.set("UI", "Paths\\language", "zh_CN")
        parser.set("UI", "Paths\\language\\default", "false")
        parser.set("UI", "Paths\\screenshotPath", screenshots_path)
        parser.set("UI", "Paths\\screenshotPath\\default", "false")
        parser.set("UI", "fullscreen", "true")
        parser.set("UI", "fullscreen\\default", "false")

        backup_path = self._write_config_parser(config_path, parser)
        return {
            "portable_root": portable_root,
            "config_root": config_root,
            "config_path": config_path,
            "config_backup_path": backup_path,
            "runtime_dirs": runtime_dirs,
        }

    def _repair_runtime_access(self, service: Any, root_dir: str, executable: str, launcher_path: str = "") -> None:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        launcher = os.path.realpath(os.path.expanduser(str(launcher_path or "").strip())) if launcher_path else ""
        config_path = self._config_path(root)
        runtime_dirs = self._runtime_dirs(root)
        if not root or not os.path.isdir(root) or not runtime_dirs:
            return

        try:
            _target_user, target_uid, target_gid, _target_home = service._runtime_repair_user_context()
        except Exception:
            target_uid = os.getuid()
            target_gid = os.getgid()

        writable_dirs = {
            os.path.realpath(path)
            for path in runtime_dirs.values()
            if str(path or "").strip() and os.path.isdir(path)
        }
        exec_paths = {path for path in (app_path, launcher) if path}

        def apply_path(path: str, *, is_dir: bool, writable: bool = False, executable_flag: bool = False) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or not os.path.exists(normalized):
                return
            try:
                if os.geteuid() == 0:
                    os.chown(normalized, int(target_uid), int(target_gid))
            except Exception:
                pass
            try:
                if is_dir:
                    os.chmod(normalized, 0o777 if writable else 0o755)
                elif executable_flag or normalized in exec_paths:
                    os.chmod(normalized, 0o755)
                else:
                    os.chmod(normalized, 0o666 if writable else 0o644)
            except Exception:
                pass

        apply_path(root, is_dir=True, writable=True)
        for dirpath, dirnames, filenames in os.walk(root):
            normalized_dirpath = os.path.realpath(dirpath)
            apply_path(normalized_dirpath, is_dir=True, writable=(normalized_dirpath in writable_dirs or normalized_dirpath == root))
            for name in list(dirnames):
                child_dir = os.path.join(dirpath, name)
                normalized_child = os.path.realpath(child_dir)
                apply_path(child_dir, is_dir=True, writable=(normalized_child in writable_dirs))
            for name in list(filenames):
                candidate = os.path.join(dirpath, name)
                apply_path(
                    candidate,
                    is_dir=False,
                    writable=(normalized_dirpath in writable_dirs),
                    executable_flag=(os.path.realpath(candidate) in exec_paths),
                )

        if config_path:
            apply_path(config_path, is_dir=False, writable=True)

    def _write_launcher(self, root_dir: str, executable: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        runtime_dirs = self._runtime_dirs(root)
        if not root or not os.path.isdir(root) or not app_path or not os.path.isfile(app_path) or not runtime_dirs:
            return ""

        launcher_path = self._launcher_path(root)
        script_text = "\n".join(
            [
                "#!/usr/bin/env bash",
                "set -u",
                f'ROOT_DIR="{root}"',
                f'APP_PATH="{app_path}"',
                f'XDG_CONFIG_HOME="{os.path.join(runtime_dirs["portable_root"], "config")}"',
                f'XDG_DATA_HOME="{os.path.join(runtime_dirs["portable_root"], "share")}"',
                f'XDG_CACHE_HOME="{runtime_dirs["cache_root"]}"',
                'STATE_ROOT="$ROOT_DIR/.freedeck-3ds/state"',
                'CIA_MAP_DIR="$STATE_ROOT/cia-map"',
                'export XDG_CONFIG_HOME',
                'export XDG_DATA_HOME',
                'export XDG_CACHE_HOME',
                'uid="$(id -u)"',
                'runtime_dir="${XDG_RUNTIME_DIR:-/run/user/$uid}"',
                'if [ -d "$runtime_dir" ]; then',
                '  export XDG_RUNTIME_DIR="$runtime_dir"',
                '  if [ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ] && [ -S "$runtime_dir/bus" ]; then',
                '    export DBUS_SESSION_BUS_ADDRESS="unix:path=$runtime_dir/bus"',
                "  fi",
                "fi",
                'export SDL_GAMECONTROLLER_ALLOW_STEAM_VIRTUAL_GAMEPAD=1',
                f'mkdir -p "$XDG_CONFIG_HOME/{THREEDS_CONFIG_APP_DIRNAME}"',
                f'mkdir -p "$XDG_DATA_HOME/{THREEDS_CONFIG_APP_DIRNAME}"',
                'mkdir -p "$XDG_CONFIG_HOME/lime3ds-emu"',
                'mkdir -p "$CIA_MAP_DIR"',
                "",
                "normalize_path() {",
                '  local candidate="${1:-}"',
                '  if [ -z "$candidate" ]; then',
                '    printf "%s\\n" ""',
                "    return 0",
                "  fi",
                '  if command -v readlink >/dev/null 2>&1; then',
                '    readlink -f -- "$candidate" 2>/dev/null || printf "%s\\n" "$candidate"',
                "    return 0",
                "  fi",
                '  printf "%s\\n" "$candidate"',
                "}",
                "",
                "hash_path() {",
                '  local candidate="${1:-}"',
                '  if [ -z "$candidate" ]; then',
                '    printf "%s\\n" ""',
                "    return 0",
                "  fi",
                '  if command -v sha256sum >/dev/null 2>&1; then',
                '    printf "%s" "$candidate" | sha256sum | awk \'{print $1}\'',
                "    return 0",
                "  fi",
                '  printf "%s\\n" "$candidate" | tr \'/ :\\\\\' \'_____\'',
                "}",
                "",
                "resolve_recent_installed_app() {",
                '  local config_path=""',
                '  local recent_line=""',
                '  local recent_value=""',
                '  local candidate=""',
                '  local previous_ifs="$IFS"',
                '  for config_path in "$XDG_CONFIG_HOME/lime3ds-emu/qt-config.ini" "$XDG_CONFIG_HOME/citra-emu/qt-config.ini"; do',
                '    [ -f "$config_path" ] || continue',
                '    recent_line="$(grep -m1 \'^Paths\\\\recentFiles=\' "$config_path" 2>/dev/null || true)"',
                '    [ -n "$recent_line" ] || continue',
                '    recent_value="${recent_line#Paths\\\\recentFiles=}"',
                '    IFS=","',
                '    for candidate in $recent_value; do',
                '      candidate="$(printf "%s" "$candidate" | sed \'s/^[[:space:]]*//; s/[[:space:]]*$//\')"',
                '      [ -n "$candidate" ] || continue',
                '      candidate="$(normalize_path "$candidate")"',
                '      if [ -f "$candidate" ] && [ "${candidate##*.}" = "app" ]; then',
                '        IFS="$previous_ifs"',
                '        printf "%s\\n" "$candidate"',
                "        return 0",
                "      fi",
                "    done",
                '    IFS="$previous_ifs"',
                "  done",
                '  IFS="$previous_ifs"',
                "  return 1",
                "}",
                "",
                'first_arg="${1:-}"',
                'first_arg_normalized="$(normalize_path "$first_arg")"',
                'first_arg_lower="$(printf "%s" "$first_arg_normalized" | tr \'[:upper:]\' \'[:lower:]\')"',
                'if [ -n "$first_arg_normalized" ] && [ -f "$first_arg_normalized" ] && [[ "$first_arg_lower" == *.cia ]]; then',
                '  map_key="$(hash_path "$first_arg_normalized")"',
                '  map_path="$CIA_MAP_DIR/$map_key.txt"',
                '  if [ -f "$map_path" ]; then',
                '    mapped_app="$(cat "$map_path" 2>/dev/null || true)"',
                '    mapped_app="$(normalize_path "$mapped_app")"',
                '    mapped_app_lower="$(printf "%s" "$mapped_app" | tr \'[:upper:]\' \'[:lower:]\')"',
                '    if [ -f "$mapped_app" ] && [[ "$mapped_app_lower" == *.app ]]; then',
                "      shift",
                '      exec "$APP_PATH" "$mapped_app" "$@"',
                "    fi",
                "  fi",
                '  "$APP_PATH" "$@"',
                '  app_status=$?',
                '  recent_app="$(resolve_recent_installed_app || true)"',
                '  recent_app_lower="$(printf "%s" "$recent_app" | tr \'[:upper:]\' \'[:lower:]\')"',
                '  if [ -n "$recent_app" ] && [ -f "$recent_app" ] && [[ "$recent_app_lower" == *.app ]]; then',
                '    printf "%s\\n" "$recent_app" > "$map_path"',
                "  fi",
                '  exit "$app_status"',
                "fi",
                "",
                'exec "$APP_PATH" "$@"',
                "",
            ]
        )
        with open(launcher_path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(script_text)
        os.chmod(launcher_path, 0o755)
        return launcher_path

    def _find_executable(self, root_dir: str, max_depth: int = 8) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return ""

        best_path = ""
        best_rank: Tuple[int, int, int] = (99, 999, 99999)
        base_depth = root.count(os.sep)
        exact_candidates = {item.lower(): index for index, item in enumerate(THREEDS_EXECUTABLE_CANDIDATES)}
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            for name in filenames:
                lower = str(name or "").strip().lower()
                if not lower or lower.endswith(".desktop"):
                    continue
                if not any(hint in lower for hint in THREEDS_EXECUTABLE_HINTS):
                    continue
                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                is_appimage = lower.endswith(".appimage")
                is_exec = os.access(candidate, os.X_OK)
                if not is_appimage and not is_exec:
                    continue
                priority = exact_candidates.get(lower, 20)
                if priority >= 20:
                    priority = 12 if is_appimage else 16
                rank = (priority, max(0, depth), len(candidate))
                if rank < best_rank:
                    best_rank = rank
                    best_path = candidate
        return best_path

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "exe_path": "",
            "launcher_path": "",
            "config_path": "",
            "config_backup_path": "",
            "messages": [],
            "emulator_dir_updated": False,
        }
        if not root or not os.path.isdir(root):
            result["messages"].append(f"{self.display_name} 初始化失败: 安装目录无效")
            return result

        exe_path = self._find_executable(root)
        if not exe_path or not os.path.isfile(exe_path):
            result["messages"].append(f"未找到 {self.display_name} 可执行文件")
            return result

        result["exe_path"] = exe_path
        try:
            current_mode = os.stat(exe_path).st_mode
            os.chmod(exe_path, current_mode | 0o111)
            result["messages"].append(f"{self.display_name} 可执行文件已准备就绪")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 执行权限设置失败: {exc}")

        try:
            config_result = self.write_configs(root)
            result["config_path"] = str(config_result.get("config_path", "") or "")
            result["config_backup_path"] = str(config_result.get("config_backup_path", "") or "")
            result["emulator_dir_updated"] = True
            result["messages"].append(f"{self.display_name} 已写入中文与掌机默认配置")
            result["messages"].append(f"{self.display_name} 已配置 Steam Deck 手柄默认映射")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 配置写入失败: {exc}")

        try:
            launcher_path = self._write_launcher(root, exe_path)
            if launcher_path:
                result["launcher_path"] = launcher_path
                result["exe_path"] = launcher_path
                result["messages"].append(f"{self.display_name} 启动脚本已生成")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 启动脚本生成失败: {exc}")

        try:
            self._repair_runtime_access(service, root, exe_path, result.get("launcher_path", ""))
            result["messages"].append(f"{self.display_name} 运行目录权限已修复")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 运行目录权限修复失败: {exc}")

        return result

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets = super().permission_repair_targets(service, root_dir=root_dir, exe_path=exe_path)
        seen = {str(path or "").strip() for path in targets}

        def push(path: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or normalized in seen or not os.path.isdir(normalized):
                return
            seen.add(normalized)
            targets.append(normalized)

        push(root_dir)
        for path in self._runtime_dirs(root_dir).values():
            push(path)
        return targets

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        diagnostics: Dict[str, Any] = {
            "checked": [],
            "source": "",
            "root_dir": "",
            "exe_path": "",
            "binary_path": "",
            "launcher_path": "",
            "config_path": "",
            "portable_root": "",
            "config_home": "",
            "data_home": "",
            "cache_home": "",
            "screenshots_path": "",
        }

        def try_dir(root_dir: str, *, source: str) -> str:
            root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
            if not root:
                return ""
            if os.path.isfile(root):
                root = os.path.dirname(root)
            diagnostics["checked"].append({"source": source, "root_dir": root})
            if not os.path.isdir(root):
                return ""

            binary_path = self._find_executable(root, max_depth=8)
            if not binary_path or not os.path.isfile(binary_path):
                return ""

            config_path = self._config_path(root)
            launcher_path = self._launcher_path(root)
            runtime_dirs = self._runtime_dirs(root)
            try:
                self.write_configs(root)
            except Exception:
                pass
            if not (os.path.isfile(launcher_path) and os.access(launcher_path, os.X_OK)):
                try:
                    created_launcher = self._write_launcher(root, binary_path)
                    if created_launcher:
                        launcher_path = created_launcher
                except Exception:
                    pass
            try:
                self._repair_runtime_access(service, root, binary_path, launcher_path)
            except Exception:
                pass

            exe_path = launcher_path if os.path.isfile(launcher_path) and os.access(launcher_path, os.X_OK) else binary_path
            diagnostics["source"] = source
            diagnostics["root_dir"] = root
            diagnostics["exe_path"] = exe_path
            diagnostics["binary_path"] = binary_path
            diagnostics["launcher_path"] = launcher_path
            diagnostics["config_path"] = config_path
            diagnostics["portable_root"] = str(runtime_dirs.get("portable_root", "") or "")
            diagnostics["config_home"] = os.path.join(str(runtime_dirs.get("portable_root", "") or ""), "config")
            diagnostics["data_home"] = os.path.join(str(runtime_dirs.get("portable_root", "") or ""), "share")
            diagnostics["cache_home"] = str(runtime_dirs.get("cache_root", "") or "")
            diagnostics["screenshots_path"] = str(runtime_dirs.get("screenshots_path", "") or "")
            return exe_path

        for source, root_dir in self._iter_managed_root_candidates(
            service,
            extra_aliases=("lime-3ds", "azahar", "citra"),
        ):
            exe = try_dir(root_dir, source=source)
            if exe:
                return exe, diagnostics

        return "", diagnostics

    def get_status(self, service: Any) -> Dict[str, Any]:
        exe_path, diagnostics = self.resolve_executable(service)
        binary_path = str(diagnostics.get("binary_path", "") or "").strip()
        launcher_path = str(diagnostics.get("launcher_path", "") or "").strip()
        has_binary = bool(binary_path and os.path.isfile(binary_path))
        has_launcher = bool(launcher_path and os.path.isfile(launcher_path) and os.access(launcher_path, os.X_OK))
        installed = bool(has_binary and has_launcher and exe_path)
        if installed:
            message = f"已检测到 {self.display_name} 模拟器"
        elif has_binary and not has_launcher:
            message = f"已检测到 {self.display_name} 可执行文件，但启动脚本缺失，请重新修复或下载"
        else:
            message = f"未检测到 {self.display_name} 模拟器，请先在设置页下载/配置"
        diagnostics["binary_present"] = has_binary
        diagnostics["launcher_present"] = has_launcher
        return {
            "installed": installed,
            "exe_path": str(exe_path or ""),
            "message": message,
            "diagnostics": diagnostics,
        }


class MelonDsEmulatorAdapter(ManagedEmulatorAdapter):
    definition = ManagedEmulatorDefinition(
        emulator_id=MELONDS_EMULATOR_ID,
        display_name=MELONDS_DISPLAY_NAME,
        package_game_id=NDS_EMULATOR_PACKAGE_GAME_ID,
        platform="nds",
        source_name="nds",
    )

    def extend_game_launch_options(
        self,
        launch_options: str,
        *,
        game_path: str = "",
        root_dir: str = "",
        exe_path: str = "",
    ) -> str:
        base = str(launch_options or "").strip()
        escaped = str(game_path or "").replace('"', '\\"')
        if not escaped:
            return base
        return f'"{escaped}" {base}'.strip()

    def _portable_root(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        return os.path.join(root, ".freedeck-melonds")

    def _config_root(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, "config", "melonDS")

    def _data_root(self, root_dir: str) -> str:
        portable_root = self._portable_root(root_dir)
        if not portable_root:
            return ""
        return os.path.join(portable_root, "share", "melonDS")

    def _config_path(self, root_dir: str) -> str:
        config_root = self._config_root(root_dir)
        if not config_root:
            return ""
        return os.path.join(config_root, MELONDS_CONFIG_FILENAME)

    def _launcher_path(self, root_dir: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root:
            return ""
        return os.path.join(root, MELONDS_LAUNCHER_FILENAME)

    def _runtime_dirs(self, root_dir: str) -> Dict[str, str]:
        data_root = self._data_root(root_dir)
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not data_root or not root:
            return {}
        return {
            "root": root,
            "data_root": data_root,
            "save_path": os.path.join(data_root, "saves"),
            "state_path": os.path.join(data_root, "states"),
            "cheat_path": os.path.join(data_root, "cheats"),
        }

    def _load_template_values(self, existing_config_path: str = "") -> Tuple[Dict[str, str], List[str]]:
        values: Dict[str, str] = {}
        order: List[str] = []

        def assign(key: str, value: str) -> None:
            normalized_key = str(key or "").strip()
            if not normalized_key:
                return
            if normalized_key not in values:
                order.append(normalized_key)
            values[normalized_key] = str(value or "").strip()

        template_path = MELONDS_TEMPLATE_CONFIG_PATH
        if template_path and os.path.isfile(template_path):
            try:
                with open(template_path, "r", encoding="utf-8-sig") as handle:
                    for raw_line in handle:
                        line = str(raw_line or "").strip()
                        if not line or line.startswith(("#", ";")) or "=" not in line:
                            continue
                        key, value = line.split("=", 1)
                        assign(key, value)
            except Exception:
                values = {}
                order = []

        for key, value in MELONDS_CONFIG_DEFAULTS.items():
            assign(key, value)

        existing_path = os.path.realpath(os.path.expanduser(str(existing_config_path or "").strip()))
        if existing_path and os.path.isfile(existing_path):
            try:
                with open(existing_path, "r", encoding="utf-8-sig") as handle:
                    for raw_line in handle:
                        line = str(raw_line or "").strip()
                        if not line or line.startswith(("#", ";")) or "=" not in line:
                            continue
                        key, value = line.split("=", 1)
                        assign(key, value)
            except Exception:
                pass

        return values, order

    def _write_key_value_config(self, path: str, values: Dict[str, str], order: List[str]) -> str:
        os.makedirs(os.path.dirname(path), mode=0o755, exist_ok=True)
        existed = os.path.isfile(path)
        backup_path = ""
        if existed:
            backup_path = f"{path}.bak.{time.strftime('%Y%m%d_%H%M%S')}"
            shutil.copy2(path, backup_path)

        lines: List[str] = []
        seen: Set[str] = set()
        for key in list(order or []) + sorted(values.keys()):
            normalized_key = str(key or "").strip()
            if not normalized_key or normalized_key in seen:
                continue
            seen.add(normalized_key)
            lines.append(f"{normalized_key}={str(values.get(normalized_key, '') or '').strip()}")

        fd, tmp_path = tempfile.mkstemp(prefix="melonds_", suffix=".ini", dir=os.path.dirname(path))
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                handle.write("\n".join(lines).rstrip("\n") + "\n")
            os.replace(tmp_path, path)
        except Exception:
            try:
                os.remove(tmp_path)
            except Exception:
                pass
            raise
        return backup_path

    def write_configs(self, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        config_path = self._config_path(root)
        runtime_dirs = self._runtime_dirs(root)
        portable_root = self._portable_root(root)
        config_root = self._config_root(root)
        if not root or not config_path or not runtime_dirs or not portable_root or not config_root:
            raise ValueError("melonDS 配置目录无效")

        os.makedirs(config_root, mode=0o755, exist_ok=True)
        for path in runtime_dirs.values():
            if str(path or "").strip():
                os.makedirs(path, mode=0o755, exist_ok=True)

        config_exists = os.path.isfile(config_path)
        values, order = self._load_template_values(config_path)
        values["SaveFilePath"] = runtime_dirs["save_path"]
        values["SavestatePath"] = runtime_dirs["state_path"]
        values["CheatFilePath"] = runtime_dirs["cheat_path"]
        values["LastROMFolder"] = root
        if not config_exists:
            values["FirmwareLanguage"] = "1"
            values["DirectBoot"] = "1"
            values["ScreenLayout"] = "3"
            values["ScreenGap"] = "0"
            values["ScreenSizing"] = "3"
            values["JoystickID"] = "0"
            values["WindowMax"] = "1"
        else:
            if not str(values.get("FirmwareLanguage", "") or "").strip():
                values["FirmwareLanguage"] = "1"
            if not str(values.get("DirectBoot", "") or "").strip():
                values["DirectBoot"] = "1"
            if not str(values.get("ScreenLayout", "") or "").strip():
                values["ScreenLayout"] = "3"
            if not str(values.get("ScreenGap", "") or "").strip():
                values["ScreenGap"] = "0"
            if not str(values.get("ScreenSizing", "") or "").strip():
                values["ScreenSizing"] = "3"
            if not str(values.get("JoystickID", "") or "").strip():
                values["JoystickID"] = "0"
            if not str(values.get("WindowMax", "") or "").strip():
                values["WindowMax"] = "1"

        backup_path = self._write_key_value_config(config_path, values, order)
        return {
            "portable_root": portable_root,
            "config_root": config_root,
            "config_path": config_path,
            "config_backup_path": backup_path,
            "runtime_dirs": runtime_dirs,
        }

    def _repair_runtime_access(self, service: Any, root_dir: str, executable: str, launcher_path: str = "") -> None:
        """确保 melonDS 便携目录对 deck 可写，避免保存存档时报权限错误。"""
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        launcher = os.path.realpath(os.path.expanduser(str(launcher_path or "").strip())) if launcher_path else ""
        portable_root = self._portable_root(root)
        config_root = self._config_root(root)
        data_root = self._data_root(root)
        config_path = self._config_path(root)
        runtime_dirs = self._runtime_dirs(root)
        if not root or not os.path.isdir(root):
            return

        try:
            _target_user, target_uid, target_gid, _target_home = service._runtime_repair_user_context()
        except Exception:
            target_uid = os.getuid()
            target_gid = os.getgid()

        writable_dirs = {
            os.path.realpath(path)
            for path in (portable_root, config_root, data_root, *list(runtime_dirs.values()))
            if str(path or "").strip()
        }
        exec_paths = {path for path in (app_path, launcher) if path}

        def apply_path(path: str, *, is_dir: bool, writable: bool = False, executable_flag: bool = False) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or not os.path.exists(normalized):
                return
            try:
                if os.geteuid() == 0:
                    os.chown(normalized, int(target_uid), int(target_gid))
            except Exception:
                pass
            try:
                if is_dir:
                    os.chmod(normalized, 0o777 if writable else 0o755)
                elif executable_flag or normalized in exec_paths:
                    os.chmod(normalized, 0o755)
                else:
                    os.chmod(normalized, 0o666 if writable else 0o644)
            except Exception:
                pass

        apply_path(root, is_dir=True, writable=True)
        for dirpath, dirnames, filenames in os.walk(root):
            normalized_dirpath = os.path.realpath(dirpath)
            apply_path(normalized_dirpath, is_dir=True, writable=(normalized_dirpath in writable_dirs or normalized_dirpath == root))
            for name in list(dirnames):
                child_dir = os.path.join(dirpath, name)
                normalized_child = os.path.realpath(child_dir)
                apply_path(child_dir, is_dir=True, writable=(normalized_child in writable_dirs))
            for name in list(filenames):
                candidate = os.path.join(dirpath, name)
                apply_path(
                    candidate,
                    is_dir=False,
                    writable=(normalized_dirpath in writable_dirs),
                    executable_flag=(os.path.realpath(candidate) in exec_paths),
                )

        apply_path(config_path, is_dir=False, writable=True)
        for path in runtime_dirs.values():
            apply_path(path, is_dir=True, writable=True)

    def _write_launcher(self, root_dir: str, executable: str) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        app_path = os.path.realpath(os.path.expanduser(str(executable or "").strip()))
        if not root or not os.path.isdir(root) or not app_path or not os.path.isfile(app_path):
            return ""

        launcher_path = self._launcher_path(root)
        portable_root = self._portable_root(root)
        config_home = os.path.join(portable_root, "config")
        data_home = os.path.join(portable_root, "share")
        script_text = "\n".join(
            [
                "#!/usr/bin/env bash",
                "set -u",
                f'ROOT_DIR="{root}"',
                f'APP_PATH="{app_path}"',
                f'XDG_CONFIG_HOME="{config_home}"',
                f'XDG_DATA_HOME="{data_home}"',
                'export XDG_CONFIG_HOME',
                'export XDG_DATA_HOME',
                'uid="$(id -u)"',
                'runtime_dir="${XDG_RUNTIME_DIR:-/run/user/$uid}"',
                'if [ -d "$runtime_dir" ]; then',
                '  export XDG_RUNTIME_DIR="$runtime_dir"',
                '  if [ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ] && [ -S "$runtime_dir/bus" ]; then',
                '    export DBUS_SESSION_BUS_ADDRESS="unix:path=$runtime_dir/bus"',
                "  fi",
                "fi",
                'export SDL_GAMECONTROLLER_ALLOW_STEAM_VIRTUAL_GAMEPAD=1',
                'mkdir -p "$XDG_CONFIG_HOME/melonDS"',
                'mkdir -p "$XDG_DATA_HOME/melonDS"',
                'exec "$APP_PATH" "$@"',
                "",
            ]
        )
        with open(launcher_path, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(script_text)
        os.chmod(launcher_path, 0o755)
        return launcher_path

    def _find_executable(self, root_dir: str, max_depth: int = 6) -> str:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        if not root or not os.path.isdir(root):
            return ""

        best_path = ""
        best_rank: Tuple[int, int, int] = (99, 999, 99999)
        base_depth = root.count(os.sep)
        for dirpath, dirnames, filenames in os.walk(root):
            depth = dirpath.count(os.sep) - base_depth
            if depth >= max_depth:
                dirnames[:] = []

            for name in filenames:
                lower = str(name or "").strip().lower()
                if not lower or "melonds" not in lower:
                    continue
                candidate = os.path.realpath(os.path.join(dirpath, name))
                if not os.path.isfile(candidate):
                    continue
                is_appimage = lower.endswith(".appimage")
                is_exec = os.access(candidate, os.X_OK)
                if not is_appimage and not is_exec:
                    continue
                priority = 3
                if lower in {"melonds.appimage", "melonds"}:
                    priority = 0
                elif lower in MELONDS_EXECUTABLE_CANDIDATES:
                    priority = 1
                elif lower.endswith(".appimage"):
                    priority = 2
                rank = (priority, max(0, depth), len(candidate))
                if rank < best_rank:
                    best_rank = rank
                    best_path = candidate
        return best_path

    def bootstrap_install(self, service: Any, root_dir: str) -> Dict[str, Any]:
        root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
        result: Dict[str, Any] = {
            "exe_path": "",
            "launcher_path": "",
            "config_path": "",
            "config_backup_path": "",
            "messages": [],
            "emulator_dir_updated": False,
        }
        if not root or not os.path.isdir(root):
            result["messages"].append(f"{self.display_name} 初始化失败: 安装目录无效")
            return result

        exe_path = self._find_executable(root)
        if not exe_path or not os.path.isfile(exe_path):
            result["messages"].append(f"未找到 {self.display_name} 可执行文件")
            return result

        result["exe_path"] = exe_path
        try:
            current_mode = os.stat(exe_path).st_mode
            os.chmod(exe_path, current_mode | 0o111)
            result["messages"].append(f"{self.display_name} 可执行文件已准备就绪")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 执行权限设置失败: {exc}")

        try:
            config_result = self.write_configs(root)
            result["config_path"] = str(config_result.get("config_path", "") or "")
            result["config_backup_path"] = str(config_result.get("config_backup_path", "") or "")
            result["emulator_dir_updated"] = True
            result["messages"].append(f"{self.display_name} 已写入中文与掌机默认配置")
            result["messages"].append(f"{self.display_name} 已配置 Steam Deck 手柄默认映射")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 配置写入失败: {exc}")

        try:
            launcher_path = self._write_launcher(root, exe_path)
            if launcher_path:
                result["launcher_path"] = launcher_path
                result["exe_path"] = launcher_path
                result["messages"].append(f"{self.display_name} 启动脚本已生成")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 启动脚本生成失败: {exc}")

        try:
            self._repair_runtime_access(service, root, exe_path, result.get("launcher_path", ""))
            result["messages"].append(f"{self.display_name} 运行目录权限已修复")
        except Exception as exc:
            result["messages"].append(f"{self.display_name} 运行目录权限修复失败: {exc}")

        return result

    def permission_repair_targets(self, service: Any, *, root_dir: str = "", exe_path: str = "") -> List[str]:
        targets = super().permission_repair_targets(service, root_dir=root_dir, exe_path=exe_path)
        seen = {str(path or "").strip() for path in targets}

        def push(path: str) -> None:
            normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
            if not normalized or normalized in seen or not os.path.isdir(normalized):
                return
            seen.add(normalized)
            targets.append(normalized)

        push(root_dir)
        push(self._portable_root(root_dir))
        push(self._config_root(root_dir))
        push(self._data_root(root_dir))
        for path in self._runtime_dirs(root_dir).values():
            push(path)
        return targets

    def resolve_executable(self, service: Any) -> Tuple[str, Dict[str, Any]]:
        diagnostics: Dict[str, Any] = {"checked": [], "source": "", "root_dir": "", "exe_path": ""}

        def try_dir(root_dir: str, *, source: str) -> str:
            root = os.path.realpath(os.path.expanduser(str(root_dir or "").strip()))
            if not root:
                return ""
            diagnostics["checked"].append({"source": source, "root_dir": root})
            if os.path.isfile(root):
                lower = os.path.basename(root).strip().lower()
                if "melonds" in lower and (lower.endswith(".appimage") or os.access(root, os.X_OK)):
                    diagnostics["source"] = source
                    diagnostics["root_dir"] = os.path.dirname(root)
                    diagnostics["exe_path"] = root
                    return root
                return ""
            if not os.path.isdir(root):
                return ""

            launcher = self._launcher_path(root)
            if launcher and os.path.isfile(launcher) and os.access(launcher, os.X_OK):
                diagnostics["source"] = source
                diagnostics["root_dir"] = root
                diagnostics["exe_path"] = launcher
                return launcher

            exe = self._find_executable(root, max_depth=8)
            if exe and os.path.isfile(exe):
                diagnostics["source"] = source
                diagnostics["root_dir"] = os.path.dirname(exe)
                diagnostics["exe_path"] = exe
                return exe
            return ""

        for source, root_dir in self._iter_managed_root_candidates(service):
            exe = try_dir(root_dir, source=source)
            if exe:
                return exe, diagnostics

        return "", diagnostics


def build_managed_emulator_registry() -> Dict[str, ManagedEmulatorAdapter]:
    eden = EdenEmulatorAdapter()
    duckstation = DuckStationEmulatorAdapter()
    pcsx2 = Pcsx2EmulatorAdapter()
    ppsspp = PpssppEmulatorAdapter()
    rpcs3 = Rpcs3EmulatorAdapter()
    mgba = MgbaEmulatorAdapter()
    threedsemu = ThreeDsEmulatorAdapter()
    nestopia = NestopiaEmulatorAdapter()
    blastem = BlastEmEmulatorAdapter()
    mame = MameEmulatorAdapter()
    melonds = MelonDsEmulatorAdapter()
    return {
        eden.emulator_id: eden,
        duckstation.emulator_id: duckstation,
        pcsx2.emulator_id: pcsx2,
        ppsspp.emulator_id: ppsspp,
        rpcs3.emulator_id: rpcs3,
        mgba.emulator_id: mgba,
        threedsemu.emulator_id: threedsemu,
        nestopia.emulator_id: nestopia,
        blastem.emulator_id: blastem,
        mame.emulator_id: mame,
        melonds.emulator_id: melonds,
    }
