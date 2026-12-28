from __future__ import annotations

import importlib
import sys
import types
from pathlib import Path
from unittest.mock import patch

from classic.emulator_adapters import build_managed_emulator_registry
from classic.tianyi_store import TianyiInstalledGame


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def _build_service():
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    service._managed_emulators = build_managed_emulator_registry()
    service._playtime_sessions = {}
    service.store = types.SimpleNamespace(
        installed_games=[],
        upsert_installed_game=lambda record: None,
    )
    return module, service


def test_resolve_md_cloud_save_context_uses_blastem_portable_save_dir(tmp_path: Path) -> None:
    _module, service = _build_service()

    install_root = tmp_path / "game"
    emulator_root = tmp_path / "emulator"
    rom_path = install_root / "Sonic The Hedgehog.md"
    emulator_path = emulator_root / "blastem"
    expected_save_dir = emulator_root / ".freedeck-blastem" / ".local" / "share" / "blastem" / "Sonic The Hedgehog"

    install_root.mkdir(parents=True)
    emulator_root.mkdir(parents=True)
    rom_path.write_bytes(b"SEGA")
    emulator_path.write_text("", encoding="utf-8")
    expected_save_dir.mkdir(parents=True)
    (expected_save_dir / "save.srm").write_bytes(b"save-data")

    record = TianyiInstalledGame(
        game_id="MD100",
        game_title="Sonic The Hedgehog",
        install_path=str(install_root),
        source_path=str(rom_path),
        platform="md",
        emulator_id="blastem",
        rom_path=str(rom_path),
        emulator_path=str(emulator_path),
    )

    context = service._resolve_md_cloud_save_context(record=record, shortcut_result={"ok": False, "message": ""})

    assert context["ok"] is True
    assert context["reason"] == ""
    assert context["source_strategy"] == "blastem_portable"
    assert context["source_paths"] == [str(expected_save_dir)]
    assert dict(context.get("metadata") or {}).get("rom_path") == str(rom_path)
    assert dict(context.get("metadata") or {}).get("emulator_path") == str(emulator_path)


def test_md_cloud_restore_target_candidates_point_back_to_same_blastem_slot(tmp_path: Path) -> None:
    module, service = _build_service()

    install_root = tmp_path / "game"
    emulator_root = tmp_path / "emulator"
    rom_path = install_root / "Sonic The Hedgehog.md"
    emulator_path = emulator_root / "blastem"
    expected_target = emulator_root / ".freedeck-blastem" / ".local" / "share" / "blastem" / "Sonic The Hedgehog"

    install_root.mkdir(parents=True)
    emulator_root.mkdir(parents=True)
    rom_path.write_bytes(b"SEGA")
    emulator_path.write_text("", encoding="utf-8")

    record = TianyiInstalledGame(
        game_id="MD100",
        game_title="Sonic The Hedgehog",
        install_path=str(install_root),
        source_path=str(rom_path),
        platform="md",
        emulator_id="blastem",
        rom_path=str(rom_path),
        emulator_path=str(emulator_path),
    )
    service.store.installed_games = [record]

    entries = [
        {
            "entry_id": "save-slot",
            "entry_name": "save-slot",
        }
    ]

    with patch.object(module, "resolve_tianyi_shortcut_sync", return_value={"ok": False, "message": "missing"}):
        result = service._resolve_native_emulator_restore_target_candidates(
            game_id="MD100",
            game_key="",
            game_title="Sonic The Hedgehog",
            entries=entries,
            platform="md",
        )

    expected_target_text = str(expected_target)
    assert result["candidates"] == [expected_target_text]
    assert result["selected_target_root"] == expected_target_text
    assert dict(result.get("entry_target_dirs") or {}).get("save-slot") == expected_target_text

