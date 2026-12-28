from __future__ import annotations

import asyncio
import importlib
import sys
import types
from pathlib import Path


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def test_3ds_install_plan_matches_ch_prefixed_share_file() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    download_dir = Path("/tmp/freedeck-3ds-downloads")
    install_dir = Path("/tmp/freedeck-3ds-install")

    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        ),
        login=types.SimpleNamespace(cookie="test-cookie"),
    )
    service.plugin = types.SimpleNamespace(downloads_dir=str(download_dir))

    matched_item = types.SimpleNamespace(
        title="新光神话 帕尔缇娜之镜",
        game_id="3ds_3dsch301",
        down_url="https://cloud.189.cn/t/FVzqAjzMBZza",
        openpath="CH301.7z",
        app_id=0,
        size_bytes=1814623682,
        install_size_bytes=1814623682,
        platform="3ds",
        category_parent="3ds",
        file_name="CH301.7z",
        pwd="pfq7",
    )
    resolved = types.SimpleNamespace(
        share_code="share-code",
        share_id="share-id",
        pwd="pfq7",
        files=[
            types.SimpleNamespace(
                file_id="rom-1",
                name="CH301.7z",
                path="CH301.7z",
                folder_path="",
                size=1814623682,
                is_folder=False,
            ),
            types.SimpleNamespace(
                file_id="rom-2",
                name="CH300.7z",
                path="CH300.7z",
                folder_path="",
                size=337211555,
                is_folder=False,
            ),
        ],
    )

    service._get_catalog_entry_by_game_id = lambda game_id: matched_item
    service._find_managed_emulator_adapter_by_package_game_id = lambda game_id: None
    service._runtime_repair_find_steam_root = lambda: ""
    service._resolve_preferred_windows_compat_tool = lambda steam_root="", app_id=0: {}
    service._format_windows_compat_tool_display = lambda tool="": ""

    async def _check_login_state():
        return True, "", ""

    async def _resolve_share_cached(**kwargs):
        return resolved, {}, str(kwargs.get("share_url", "") or "")

    service.check_login_state = _check_login_state
    service._resolve_share_cached = _resolve_share_cached

    plan = asyncio.run(
        service._build_install_plan(
            game_id="3ds_3dsch301",
            share_url="https://cloud.189.cn/t/FVzqAjzMBZza?pwd=pfq7",
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        )
    )

    assert [str(item.get("name", "") or "") for item in list(plan.get("files") or [])] == ["CH301.7z"]
    assert int(plan.get("required_download_bytes") or 0) == 1814623682
    assert int(plan.get("required_install_bytes") or 0) == 1814623682
