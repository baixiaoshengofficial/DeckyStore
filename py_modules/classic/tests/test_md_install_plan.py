from __future__ import annotations

import asyncio
import importlib
import sys
import types
from pathlib import Path


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def test_md_install_plan_filters_non_rom_files(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    download_dir = tmp_path / "downloads"
    install_dir = tmp_path / "install"

    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        ),
        login=types.SimpleNamespace(cookie="test-cookie"),
    )
    service.plugin = types.SimpleNamespace(downloads_dir=str(download_dir))

    matched_item = types.SimpleNamespace(
        title="索尼克",
        game_id="MD100",
        openpath="Sonic The Hedgehog.md",
        app_id=0,
        size_bytes=1024,
        install_size_bytes=2048,
        platform="md",
        category_parent="md",
        file_name="Sonic The Hedgehog.md",
        pwd="",
    )
    resolved = types.SimpleNamespace(
        share_code="share-code",
        share_id="share-id",
        pwd="",
        files=[
            types.SimpleNamespace(
                file_id="rom-1",
                name="Sonic The Hedgehog.md",
                path="Sonic The Hedgehog.md",
                folder_path="",
                size=1024,
                is_folder=False,
            ),
            types.SimpleNamespace(
                file_id="readme-1",
                name="README.txt",
                path="README.txt",
                folder_path="",
                size=32,
                is_folder=False,
            ),
        ],
    )

    monkeypatch.setattr(service, "_find_catalog_entry_by_share_url", lambda share_url, game_id="": matched_item)
    monkeypatch.setattr(service, "_find_managed_emulator_adapter_by_package_game_id", lambda game_id: None)
    monkeypatch.setattr(service, "_runtime_repair_find_steam_root", lambda: "")
    monkeypatch.setattr(service, "_resolve_preferred_windows_compat_tool", lambda steam_root="", app_id=0: {})
    monkeypatch.setattr(service, "_format_windows_compat_tool_display", lambda tool="": "")

    async def _check_login_state():
        return True, "", ""

    async def _resolve_share_cached(**kwargs):
        return resolved, {}, str(kwargs.get("share_url", "") or "")

    monkeypatch.setattr(service, "check_login_state", _check_login_state)
    monkeypatch.setattr(service, "_resolve_share_cached", _resolve_share_cached)

    plan = asyncio.run(
        service._build_install_plan(
            game_id="MD100",
            share_url="https://cloud.189.cn/t/md-example",
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        )
    )

    assert [str(item.get("name", "") or "") for item in list(plan.get("files") or [])] == ["Sonic The Hedgehog.md"]


def test_md_managed_emulator_package_uses_generic_package_match(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    download_dir = tmp_path / "downloads"
    install_dir = tmp_path / "install"

    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        ),
        login=types.SimpleNamespace(cookie="test-cookie"),
    )
    service.plugin = types.SimpleNamespace(downloads_dir=str(download_dir))
    service._managed_emulators = importlib.import_module("classic.emulator_adapters").build_managed_emulator_registry()

    resolved = types.SimpleNamespace(
        share_code="share-code",
        share_id="share-id",
        pwd="",
        files=[
            types.SimpleNamespace(
                file_id="pkg-1",
                name="blastem64-0.6.2.tar.gz",
                path="blastem64-0.6.2.tar.gz",
                folder_path="",
                size=3546947,
                is_folder=False,
            ),
        ],
    )

    monkeypatch.setattr(service, "_find_catalog_entry_by_share_url", lambda share_url, game_id="": None)
    monkeypatch.setattr(service, "_runtime_repair_find_steam_root", lambda: "")
    monkeypatch.setattr(service, "_resolve_preferred_windows_compat_tool", lambda steam_root="", app_id=0: {})
    monkeypatch.setattr(service, "_format_windows_compat_tool_display", lambda tool="": "")

    async def _check_login_state():
        return True, "deck", ""

    async def _resolve_share_cached(**kwargs):
        return resolved, {}, str(kwargs.get("share_url", "") or "")

    monkeypatch.setattr(service, "check_login_state", _check_login_state)
    monkeypatch.setattr(service, "_resolve_share_cached", _resolve_share_cached)

    plan = asyncio.run(
        service._build_install_plan(
            game_id="md_emulator",
            share_url="https://cloud.189.cn/t/md-emulator-example?pwd=ao0g",
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        )
    )

    assert [str(item.get("name", "") or "") for item in list(plan.get("files") or [])] == ["blastem64-0.6.2.tar.gz"]
