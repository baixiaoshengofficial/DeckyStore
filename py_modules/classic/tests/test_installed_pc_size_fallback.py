from __future__ import annotations

import importlib
import sys
import types
from pathlib import Path

from classic.game_catalog import GameCatalogEntry
from classic.tianyi_store import TianyiInstalledGame


def _build_service():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    module = importlib.import_module("classic.tianyi_service")
    service = object.__new__(module.TianyiService)
    service._snapshot_record_playtime = lambda record: {"seconds": 0}
    service._resolve_record_cloud_save_last_uploaded_at = lambda record: 0
    service._resolve_shortcut_index_row_for_game_id = lambda **kwargs: {}
    return module, service


def test_installed_pc_view_falls_back_to_catalog_size_when_record_size_missing() -> None:
    module, service = _build_service()
    record = TianyiInstalledGame(
        game_id="PC100",
        game_title="Test PC Game",
        install_path="/tmp/test-pc-game",
        source_path="/tmp/test-pc-game/setup.exe",
        platform="pc",
        size_bytes=0,
    )
    catalog_entry = GameCatalogEntry(
        game_id="PC100",
        title="Test PC Game",
        platform="pc",
        category_parent="",
        categories="PC",
        down_url="",
        pwd="",
        openpath="",
        size_bytes=123456789,
        size_text="117.74 MB",
        install_size_bytes=0,
        install_size_text="",
        app_id=0,
    )
    service._get_catalog_entry_by_game_id = lambda game_id: catalog_entry if game_id == "PC100" else None
    service._infer_installed_record_platform = lambda current: "pc"

    view = service._installed_record_to_view(record, shortcut_index={})

    assert view["size_bytes"] == 123456789
    assert view["size_text"] == module._format_size_bytes(123456789)
    assert view["install_size_bytes"] == 123456789
    assert view["install_size_text"] == module._format_size_bytes(123456789)


def test_installed_switch_view_does_not_apply_pc_catalog_size_fallback() -> None:
    module, service = _build_service()
    record = TianyiInstalledGame(
        game_id="NS100",
        game_title="Test Switch Game",
        install_path="/tmp/test-switch-game",
        source_path="/tmp/test-switch-game/game.nsp",
        platform="switch",
        size_bytes=0,
    )
    catalog_entry = GameCatalogEntry(
        game_id="NS100",
        title="Test Switch Game",
        platform="switch",
        category_parent="527",
        categories="Switch",
        down_url="",
        pwd="",
        openpath="",
        size_bytes=987654321,
        size_text="941.90 MB",
        install_size_bytes=0,
        install_size_text="",
        app_id=0,
    )
    service._get_catalog_entry_by_game_id = lambda game_id: catalog_entry if game_id == "NS100" else None
    service._infer_installed_record_platform = lambda current: "switch"

    view = service._installed_record_to_view(record, shortcut_index={})

    assert view["size_bytes"] == 0
    assert view["size_text"] == ""
    assert view["install_size_bytes"] == 0
    assert view["install_size_text"] == ""


def test_installed_pc_view_falls_back_to_catalog_title_match_when_game_id_misses() -> None:
    module, service = _build_service()
    record = TianyiInstalledGame(
        game_id="LEGACY-UNKNOWN-ID",
        game_title="Bloodborne",
        install_path="/tmp/test-pc-game-bloodborne",
        source_path="/tmp/test-pc-game-bloodborne/setup.exe",
        platform="pc",
        size_bytes=0,
    )
    catalog_entry = GameCatalogEntry(
        game_id="PC200",
        title="血源诅咒 / Bloodborne",
        platform="pc",
        category_parent="",
        categories="PC",
        down_url="",
        pwd="",
        openpath="",
        size_bytes=456789123,
        size_text="435.63 MB",
        install_size_bytes=0,
        install_size_text="",
        app_id=0,
    )
    service._get_catalog_entry_by_game_id = lambda game_id: None
    service._infer_installed_record_platform = lambda current: "pc"
    service.catalog = types.SimpleNamespace(entries=[catalog_entry])

    view = service._installed_record_to_view(record, shortcut_index={})

    assert view["size_bytes"] == 456789123
    assert view["size_text"] == module._format_size_bytes(456789123)
    assert view["install_size_bytes"] == 456789123
    assert view["install_size_text"] == module._format_size_bytes(456789123)
