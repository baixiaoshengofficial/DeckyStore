from __future__ import annotations

import asyncio
import importlib
import sys
import tempfile
import types
from pathlib import Path

from classic.tianyi_store import TianyiTaskRecord


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def test_3ds_auto_register_uses_lime3ds_rom_launch() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    adapter = importlib.import_module("classic.emulator_adapters").ThreeDsEmulatorAdapter()

    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            lsfg_enabled=False,
            steamgriddb_api_key="",
        )
    )
    service._find_managed_emulator_adapter_by_package_game_id = lambda game_id: None
    service._get_switch_emulator_adapter = lambda: None
    service._get_ps1_emulator_adapter = lambda: None
    service._get_ps2_emulator_adapter = lambda: None
    service._get_ps3_emulator_adapter = lambda: None
    service._get_psp_emulator_adapter = lambda: None
    service._get_3ds_emulator_adapter = lambda: adapter
    service._get_gba_emulator_adapter = lambda: None
    service._get_md_emulator_adapter = lambda: None
    service._get_nds_emulator_adapter = lambda: None
    service._get_fc_emulator_adapter = lambda: None
    service._maybe_wrap_shortcut_with_emulator_crt = lambda **kwargs: {}
    service._get_catalog_entry_by_game_id = lambda game_id: None
    service._steamgriddb_available = lambda: False

    async def _resolve_catalog_cover(**kwargs):
        return {}

    async def _resolve_shortcut_artwork_url(url: str, ensure_ready: bool = False):
        return url

    async def _build_emulator_cover_proxy_url(**kwargs):
        return ""

    service.resolve_catalog_cover = _resolve_catalog_cover
    service._resolve_shortcut_artwork_url = _resolve_shortcut_artwork_url
    service._build_emulator_cover_proxy_url = _build_emulator_cover_proxy_url

    captured: dict[str, object] = {}

    async def _fake_add_or_update_tianyi_shortcut(**kwargs):
        captured.update(kwargs)
        return {
            "ok": True,
            "appid_unsigned": 123456,
            "exe_path": kwargs.get("exe_path", ""),
            "launch_options": kwargs.get("launch_options", ""),
        }

    original_add_shortcut = module.add_or_update_tianyi_shortcut
    module.add_or_update_tianyi_shortcut = _fake_add_or_update_tianyi_shortcut

    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            rom_path = root / "The Legend of Zelda - Ocarina of Time 3D.3ds"
            rom_path.write_bytes(b"dummy rom")
            launcher_path = root / "freedeck-3ds-launcher.sh"
            launcher_path.write_text("#!/usr/bin/env bash\n", encoding="utf-8")

            service._resolve_3ds_emulator_exe_path = lambda: (str(launcher_path), {"exe_path": str(launcher_path)})
            service._resolve_3ds_game_path_for_task = lambda *, task, root_dir: str(rom_path)

            task = TianyiTaskRecord(
                task_id="task-3ds",
                gid="",
                game_id="3ds_3dsch129",
                game_title="塞尔达传说 时之笛 3D",
                share_code="",
                share_id="",
                file_id="",
                file_name=rom_path.name,
                file_size=rom_path.stat().st_size,
                download_dir=str(root),
                local_path=str(rom_path),
                status="done",
                progress=100.0,
                speed=0,
                openpath=f"/games/{rom_path.name}",
                installed_path=str(root),
            )

            result = asyncio.run(
                service._auto_register_task_to_steam(
                    task=task,
                    target_dir=str(root),
                    platform_hint="3ds",
                )
            )
    finally:
        module.add_or_update_tianyi_shortcut = original_add_shortcut

    assert result["ok"] is True
    assert captured["exe_path"] == str(launcher_path)
    assert str(captured["launch_options"]).startswith(f'"{rom_path}" freedeck:tianyi:')
    assert result["3ds_metadata"]["platform"] == "3ds"
    assert result["3ds_metadata"]["emulator_id"] == module.THREEDS_EMULATOR_ID
    assert result["3ds_metadata"]["rom_path"] == str(rom_path)
