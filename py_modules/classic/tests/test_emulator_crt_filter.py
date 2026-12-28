from __future__ import annotations

import asyncio
import importlib
import os
import sys
import types
from pathlib import Path


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def _build_service(module):
    service = object.__new__(module.TianyiService)
    service._managed_emulators = module.build_managed_emulator_registry()
    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(lsfg_enabled=False, emulator_crt_enabled=True),
        state_file="/tmp/freedeck-test-state.json",
    )
    return service


def test_crt_shader_install_copies_bundled_asset(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = _build_service(module)

    plugin_dir = tmp_path / "plugin"
    shader_source = plugin_dir / "defaults" / "gamescope" / "reshade" / "Shaders" / module.EMULATOR_CRT_SHADER_FILENAME
    shader_source.parent.mkdir(parents=True)
    shader_source.write_text("crt-shader-body\n", encoding="utf-8")

    share_dir = tmp_path / "share"
    monkeypatch.setattr(module.decky, "DECKY_PLUGIN_DIR", str(plugin_dir), raising=False)
    monkeypatch.setattr(module.config, "SHARE_DIR", str(share_dir))

    result = service._ensure_emulator_crt_shader_installed()
    target_path = share_dir / "gamescope" / "reshade" / "Shaders" / module.EMULATOR_CRT_SHADER_FILENAME

    assert result["ok"] is True
    assert result["copied"] is True
    assert target_path.read_text(encoding="utf-8") == "crt-shader-body\n"


def test_write_crt_wrapper_and_resolve_target(tmp_path: Path) -> None:
    module = _load_service_module()
    service = _build_service(module)

    root_dir = tmp_path / "game"
    root_dir.mkdir()
    emulator_path = root_dir / "blastem"
    emulator_path.write_text("#!/usr/bin/env bash\nexit 0\n", encoding="utf-8")
    emulator_path.chmod(0o755)

    wrapper_path = service._write_emulator_crt_shortcut_wrapper(
        root_dir=str(root_dir),
        emulator_path=str(emulator_path),
        shader_name=module.EMULATOR_CRT_SHADER_FILENAME,
    )

    assert wrapper_path
    assert os.access(wrapper_path, os.X_OK)
    assert service._resolve_emulator_crt_wrapper_target_path(wrapper_path) == str(emulator_path.resolve())


def test_resolve_emulator_crt_platform_for_all_supported_emulators() -> None:
    module = _load_service_module()
    service = _build_service(module)

    assert service._resolve_emulator_crt_platform_for_shortcut(is_switch_entry=True) == "switch"
    assert service._resolve_emulator_crt_platform_for_shortcut(is_ps1_entry=True) == "ps1"
    assert service._resolve_emulator_crt_platform_for_shortcut(is_ps2_entry=True) == "ps2"
    assert service._resolve_emulator_crt_platform_for_shortcut(is_ps3_entry=True) == "ps3"
    assert service._resolve_emulator_crt_platform_for_shortcut(is_psp_entry=True) == "psp"
    assert service._resolve_emulator_crt_platform_for_shortcut(is_3ds_entry=True) == "3ds"
    assert service._resolve_emulator_crt_platform_for_shortcut(is_gba_entry=True) == "gba"
    assert service._resolve_emulator_crt_platform_for_shortcut(is_nds_entry=True) == "nds"
    assert service._resolve_emulator_crt_platform_for_shortcut(is_md_entry=True) == "md"
    assert service._resolve_emulator_crt_platform_for_shortcut(is_fc_entry=True) == "fc"
    assert service._should_enable_emulator_crt_for_platform("switch") is True
    assert service._should_enable_emulator_crt_for_platform("ps2") is True
    assert service._should_enable_emulator_crt_for_platform("ps3") is True
    assert service._should_enable_emulator_crt_for_platform("psp") is True
    assert service._should_enable_emulator_crt_for_platform("3ds") is True
    assert service._should_enable_emulator_crt_for_platform("nds") is True


def test_build_md_record_metadata_resolves_crt_wrapper_target(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = _build_service(module)

    root_dir = tmp_path / "game"
    root_dir.mkdir()
    emulator_path = root_dir / "blastem"
    emulator_path.write_text("#!/usr/bin/env bash\nexit 0\n", encoding="utf-8")
    emulator_path.chmod(0o755)
    rom_path = root_dir / "Sonic.md"
    rom_path.write_text("rom", encoding="utf-8")

    wrapper_path = service._write_emulator_crt_shortcut_wrapper(
        root_dir=str(root_dir),
        emulator_path=str(emulator_path),
        shader_name=module.EMULATOR_CRT_SHADER_FILENAME,
    )

    monkeypatch.setattr(
        service,
        "_get_md_emulator_adapter",
        lambda: types.SimpleNamespace(emulator_id=module.BLASTEM_EMULATOR_ID),
    )
    monkeypatch.setattr(service, "_resolve_md_emulator_exe_path", lambda: (str(emulator_path), {}))

    metadata = service._build_md_record_metadata(
        root_dir=str(root_dir),
        shortcut_result={
            "exe_path": wrapper_path,
            "launch_options": f'"{rom_path}" freedeck:tianyi:MD100',
        },
    )

    assert metadata["emulator_path"] == str(emulator_path.resolve())
    assert metadata["rom_path"] == str(rom_path.resolve())


def test_auto_register_md_shortcut_uses_crt_wrapper(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = _build_service(module)

    plugin_dir = tmp_path / "plugin"
    shader_source = plugin_dir / "defaults" / "gamescope" / "reshade" / "Shaders" / module.EMULATOR_CRT_SHADER_FILENAME
    shader_source.parent.mkdir(parents=True)
    shader_source.write_text("crt-shader-body\n", encoding="utf-8")

    share_dir = tmp_path / "share"
    monkeypatch.setattr(module.decky, "DECKY_PLUGIN_DIR", str(plugin_dir), raising=False)
    monkeypatch.setattr(module.config, "SHARE_DIR", str(share_dir))

    root_dir = tmp_path / "md-game"
    root_dir.mkdir()
    emulator_path = root_dir / "blastem"
    emulator_path.write_text("#!/usr/bin/env bash\nexit 0\n", encoding="utf-8")
    emulator_path.chmod(0o755)
    rom_path = root_dir / "Sonic.md"
    rom_path.write_text("rom", encoding="utf-8")

    task = types.SimpleNamespace(
        game_id="MD100",
        task_id="task-md-100",
        game_title="索尼克",
        file_name="Sonic.md",
        openpath="Sonic.md",
        installed_path=str(root_dir),
    )

    monkeypatch.setattr(service, "_is_switch_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_ps1_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_ps2_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_ps3_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_psp_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_gba_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_md_catalog_game", lambda game_id: game_id == "MD100")
    monkeypatch.setattr(service, "_is_nds_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_fc_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_get_switch_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_ps1_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_ps2_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_ps3_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_psp_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_gba_emulator_adapter", lambda: None)
    monkeypatch.setattr(
        service,
        "_get_md_emulator_adapter",
        lambda: types.SimpleNamespace(
            emulator_id=module.BLASTEM_EMULATOR_ID,
            extend_game_launch_options=lambda launch_options, game_path, root_dir, exe_path: f'"{game_path}" {launch_options}',
        ),
    )
    monkeypatch.setattr(service, "_get_nds_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_fc_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_find_managed_emulator_adapter_by_package_game_id", lambda game_id: None)
    monkeypatch.setattr(service, "_resolve_md_emulator_exe_path", lambda: (str(emulator_path), {}))
    monkeypatch.setattr(service, "_find_first_md_rom_candidate", lambda root_dir, max_depth=8: str(rom_path))
    monkeypatch.setattr(service, "_ensure_md_launch_rom_path", lambda task, root_dir, rom_path: rom_path)
    monkeypatch.setattr(service, "_build_catalog_cover_terms", lambda title, categories="": [])
    monkeypatch.setattr(service, "_steamgriddb_available", lambda: False)
    monkeypatch.setattr(service, "_get_catalog_entry_by_game_id", lambda game_id: None)

    async def _resolve_catalog_cover(**kwargs):
        return {}

    async def _build_proxy_cover(**kwargs):
        return ""

    async def _resolve_artwork_url(url, ensure_ready=True):
        return url

    captured: dict[str, object] = {}

    async def _add_or_update_tianyi_shortcut(**kwargs):
        captured.update(kwargs)
        return {"ok": True, "appid_unsigned": 0}

    monkeypatch.setattr(service, "resolve_catalog_cover", _resolve_catalog_cover)
    monkeypatch.setattr(service, "_build_emulator_cover_proxy_url", _build_proxy_cover)
    monkeypatch.setattr(service, "_resolve_shortcut_artwork_url", _resolve_artwork_url)
    monkeypatch.setattr(module, "add_or_update_tianyi_shortcut", _add_or_update_tianyi_shortcut)

    result = asyncio.run(
        service._auto_register_task_to_steam(
            task=task,
            target_dir=str(root_dir),
        )
    )

    assert result["ok"] is True
    assert result["crt_filter"]["enabled"] is True
    assert str(captured["exe_path"]).endswith(module.EMULATOR_CRT_WRAPPER_FILENAME)
    assert module.EMULATOR_CRT_SHADER_FILENAME in str(result["crt_filter"]["shader_path"])


def test_auto_register_md_shortcut_skips_crt_when_setting_disabled(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = _build_service(module)
    service.store.settings.emulator_crt_enabled = False

    root_dir = tmp_path / "md-game"
    root_dir.mkdir()
    emulator_path = root_dir / "blastem"
    emulator_path.write_text("#!/usr/bin/env bash\nexit 0\n", encoding="utf-8")
    emulator_path.chmod(0o755)
    rom_path = root_dir / "Sonic.md"
    rom_path.write_text("rom", encoding="utf-8")

    task = types.SimpleNamespace(
        game_id="MD100",
        task_id="task-md-100",
        game_title="索尼克",
        file_name="Sonic.md",
        openpath="Sonic.md",
        installed_path=str(root_dir),
    )

    monkeypatch.setattr(service, "_is_switch_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_ps1_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_ps2_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_ps3_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_psp_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_gba_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_md_catalog_game", lambda game_id: game_id == "MD100")
    monkeypatch.setattr(service, "_is_nds_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_is_fc_catalog_game", lambda game_id: False)
    monkeypatch.setattr(service, "_get_switch_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_ps1_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_ps2_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_ps3_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_psp_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_gba_emulator_adapter", lambda: None)
    monkeypatch.setattr(
        service,
        "_get_md_emulator_adapter",
        lambda: types.SimpleNamespace(
            emulator_id=module.BLASTEM_EMULATOR_ID,
            extend_game_launch_options=lambda launch_options, game_path, root_dir, exe_path: f'"{game_path}" {launch_options}',
        ),
    )
    monkeypatch.setattr(service, "_get_nds_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_get_fc_emulator_adapter", lambda: None)
    monkeypatch.setattr(service, "_find_managed_emulator_adapter_by_package_game_id", lambda game_id: None)
    monkeypatch.setattr(service, "_resolve_md_emulator_exe_path", lambda: (str(emulator_path), {}))
    monkeypatch.setattr(service, "_find_first_md_rom_candidate", lambda root_dir, max_depth=8: str(rom_path))
    monkeypatch.setattr(service, "_ensure_md_launch_rom_path", lambda task, root_dir, rom_path: rom_path)
    monkeypatch.setattr(service, "_build_catalog_cover_terms", lambda title, categories="": [])
    monkeypatch.setattr(service, "_steamgriddb_available", lambda: False)
    monkeypatch.setattr(service, "_get_catalog_entry_by_game_id", lambda game_id: None)

    async def _resolve_catalog_cover(**kwargs):
        return {}

    async def _build_proxy_cover(**kwargs):
        return ""

    async def _resolve_artwork_url(url, ensure_ready=True):
        return url

    captured: dict[str, object] = {}

    async def _add_or_update_tianyi_shortcut(**kwargs):
        captured.update(kwargs)
        return {"ok": True, "appid_unsigned": 0}

    monkeypatch.setattr(service, "resolve_catalog_cover", _resolve_catalog_cover)
    monkeypatch.setattr(service, "_build_emulator_cover_proxy_url", _build_proxy_cover)
    monkeypatch.setattr(service, "_resolve_shortcut_artwork_url", _resolve_artwork_url)
    monkeypatch.setattr(module, "add_or_update_tianyi_shortcut", _add_or_update_tianyi_shortcut)

    result = asyncio.run(
        service._auto_register_task_to_steam(
            task=task,
            target_dir=str(root_dir),
        )
    )

    assert result["ok"] is True
    assert result["crt_filter"]["enabled"] is False
    assert str(captured["exe_path"]) == str(emulator_path.resolve())
    assert "关闭" in str(result["crt_filter"]["message"] or "") or "未启用" in str(result["crt_filter"]["message"] or "")


def test_inspect_steam_import_resolves_crt_wrapper_target(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = _build_service(module)

    install_dir = tmp_path / "md-game"
    install_dir.mkdir()
    rom_path = install_dir / "Sonic.md"
    rom_path.write_text("rom", encoding="utf-8")

    missing_emulator_path = install_dir / "blastem"
    missing_emulator_path.write_text("#!/usr/bin/env bash\nexit 0\n", encoding="utf-8")
    missing_emulator_path.chmod(0o755)
    wrapper_path = service._write_emulator_crt_shortcut_wrapper(
        root_dir=str(install_dir),
        emulator_path=str(missing_emulator_path),
        shader_name=module.EMULATOR_CRT_SHADER_FILENAME,
    )
    missing_emulator_path.unlink()

    record = types.SimpleNamespace(
        game_id="MD100",
        game_title="索尼克",
        install_path=str(install_dir),
        steam_app_id=12345,
    )

    monkeypatch.setattr(service, "_infer_installed_record_platform", lambda _: "md")
    monkeypatch.setattr(service, "_shortcut_has_grid_artwork", lambda _: True)
    monkeypatch.setattr(
        module,
        "resolve_tianyi_shortcut_sync",
        lambda game_id: {
            "ok": True,
            "exe_path": wrapper_path,
            "launch_options": f'"{rom_path}" freedeck:tianyi:MD100',
        },
    )

    inspected = service._inspect_installed_record_steam_import(record)

    assert inspected["missing"] is True
    assert inspected["reason"] == "Steam 快捷方式目标文件不存在"
    assert inspected["shortcut_exe_path"] == str(missing_emulator_path.resolve())
    assert inspected["shortcut_raw_exe_path"] == str(Path(wrapper_path).resolve())
