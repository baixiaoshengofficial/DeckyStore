from __future__ import annotations

import asyncio
import base64
import importlib
import json
import sys
import types
import zlib
from pathlib import Path
from urllib.parse import parse_qs, urlparse


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def _encode_smartsheet_blob(payload) -> str:
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return base64.b64encode(zlib.compress(raw)).decode("ascii").rstrip("=")


def _build_sample_smartsheet_payload():
    return [
        [
            {
                "t": 3005,
                "c": {
                    "k3": {
                        "k3": {
                            "field_name": {"k30": "名称"},
                            "field_title_en": {"k30": "英文名称"},
                            "field_pwd": {"k30": "访问码"},
                            "field_serial": {"k30": "序列号"},
                            "field_link": {"k30": "天翼网盘链接"},
                            "field_version": {"k30": "分享用户/版本"},
                            "field_file": {"k30": "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）"},
                            "field_platform": {
                                "k30": "所属平台",
                                "k17": {
                                    "k3": [
                                        {"k1": "option_pc", "k2": "PC"},
                                        {"k1": "option_switch", "k2": "switch"},
                                    ]
                                },
                            },
                        }
                    }
                },
            },
            {
                "t": 3028,
                "c": {
                    "k2": {
                        "k1": {
                            "row-1": {
                                "k1": {
                                    "field_name": {"k1": [{"k2": "卡牌生存：热带岛屿"}]},
                                    "field_title_en": {"k2": "Card Survival: Tropical Island"},
                                    "field_pwd": {"k2": "6zq7"},
                                    "field_serial": {"k25": {"k1": "1"}},
                                    "field_link": {"k8": [{"k2": "https://cloud.189.cn/t/card-survival"}]},
                                    "field_version": {"k2": "分享者A/v1"},
                                    "field_file": {"k2": "CardSurvival.exe"},
                                    "field_platform": {"k17": ["option_pc"]},
                                }
                            },
                            "row-2": {
                                "k1": {
                                    "field_name": {"k2": "圣兽之王"},
                                    "field_pwd": {"k2": "eck1"},
                                    "field_link": {"k8": [{"k3": "https://cloud.189.cn/t/unicorn-overlord"}]},
                                    "field_platform": {"k17": ["option_switch"]},
                                }
                            },
                            "row-3": {
                                "k1": {
                                    "field_name": {"k2": "坏行"},
                                    "field_platform": {"k17": ["option_pc"]},
                                }
                            },
                        },
                        "k3": {
                            "k3": {
                                "k3": ["row-1", "row-2", "row-3"],
                            }
                        },
                    }
                },
            },
        ]
    ]


def test_parse_qqdocs_jsonp_payload_extracts_dict() -> None:
    module = _load_service_module()

    payload = module._parse_qqdocs_jsonp_payload('clientVarsCallback({"ok":true,"value":1});')

    assert payload == {"ok": True, "value": 1}


def test_decode_qqdocs_smartsheet_blob_round_trips() -> None:
    module = _load_service_module()
    source = _build_sample_smartsheet_payload()
    blob = _encode_smartsheet_blob(source)

    decoded = module._decode_qqdocs_smartsheet_blob(blob)

    assert decoded == source


def test_extract_qqdocs_fields_rows_and_build_entries() -> None:
    module = _load_service_module()
    payload = _build_sample_smartsheet_payload()
    field_names, select_options = module._extract_qqdocs_field_definitions(payload)

    assert field_names["field_name"] == "名称"
    assert field_names["field_platform"] == "所属平台"
    assert select_options["field_platform"] == {
        "option_pc": "PC",
        "option_switch": "switch",
    }

    rows = module._extract_qqdocs_rows(payload, field_names=field_names, select_options=select_options)

    assert rows == [
        {
            "_row_id": "row-1",
            "名称": "卡牌生存：热带岛屿",
            "英文名称": "Card Survival: Tropical Island",
            "访问码": "6zq7",
            "序列号": "1",
            "天翼网盘链接": "https://cloud.189.cn/t/card-survival",
            "分享用户/版本": "分享者A/v1",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "CardSurvival.exe",
            "所属平台": "PC",
        },
        {
            "_row_id": "row-2",
            "名称": "圣兽之王",
            "访问码": "eck1",
            "天翼网盘链接": "https://cloud.189.cn/t/unicorn-overlord",
            "所属平台": "switch",
        },
        {
            "_row_id": "row-3",
            "名称": "坏行",
            "所属平台": "PC",
        },
    ]

    service = object.__new__(module.TianyiService)
    first_entry = service._build_resource_pool_entry(rows[0], doc_id="DOC123", row_index=1)
    second_entry = service._build_resource_pool_entry(rows[1], doc_id="DOC123", row_index=2)
    invalid_entry = service._build_resource_pool_entry(rows[2], doc_id="DOC123", row_index=3)

    assert first_entry is not None
    assert first_entry.game_id == "qqdocs:DOC123:row-1"
    assert first_entry.platform == "pc"
    assert first_entry.category_parent == "pc"
    assert first_entry.title_en == "Card Survival: Tropical Island"
    assert first_entry.file_name == "CardSurvival.exe"
    assert first_entry.validity == "resource_pool_seq=1"

    assert second_entry is not None
    assert second_entry.platform == "ns"
    assert second_entry.categories == "资源池/ns"
    assert second_entry.pwd == "eck1"

    assert invalid_entry is None


def test_build_resource_pool_entry_supports_baidu_openapi_descriptor_fields() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-openapi",
            "名称": "黑神话：悟空",
            "所属平台": "PC",
            "资源提供方式": "baidu_openapi",
            "百度网盘路径": "/Freedeck/Black Myth Wukong/BlackMythWukong.7z",
            "百度目录锚点": "v2026-04",
            "百度显示名称": "BlackMythWukong.7z",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "b1.exe",
        },
        doc_id="DOC123",
        row_index=4,
    )

    assert entry is not None
    assert entry.pwd == ""
    assert entry.validity == "resource_pool_seq=4;source_strategy=official_descriptor"
    parsed = urlparse(entry.down_url)
    assert parsed.scheme == "baidu-openapi"
    assert parsed.netloc == "resource"
    query = parse_qs(parsed.query)
    assert query["path"] == ["/Freedeck/Black Myth Wukong/BlackMythWukong.7z"]
    assert query["display_name"] == ["BlackMythWukong.7z"]
    assert query["anchor"] == ["v2026-04"]


def test_build_resource_pool_entry_uses_official_baidu_share_url_when_descriptor_incomplete() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-openapi-fallback",
            "名称": "往日之影",
            "所属平台": "PC",
            "资源提供方式": "百度网盘官方",
            "百度网盘链接": "https://pan.baidu.com/s/1cyberpunk2077?pwd=zx12",
            "访问码": "zx12",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "Cyberpunk2077.exe",
        },
        doc_id="DOC123",
        row_index=5,
    )

    assert entry is not None
    assert entry.down_url == "https://pan.baidu.com/s/1cyberpunk2077?pwd=zx12"
    assert entry.pwd == "zx12"
    assert entry.validity == "resource_pool_seq=5;source_strategy=official_share_url"


def test_build_resource_pool_entry_accepts_manual_cover_and_app_id_fields() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-cover",
            "名称": "战网",
            "英文名称": "BATTLE.NET",
            "所属平台": "PC",
            "天翼网盘链接": "https://cloud.189.cn/t/battlenet",
            "访问码": "r98u",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "Battle.net.AppImage",
            "Steam AppID": "123456",
            "封面链接": "https://cdn.example.com/battlenet-landscape.png",
            "竖版封面": "https://cdn.example.com/battlenet-portrait.png",
        },
        doc_id="DOC123",
        row_index=6,
    )

    assert entry is not None
    assert entry.app_id == 123456
    assert entry.cover_url == "https://cdn.example.com/battlenet-landscape.png"
    assert entry.square_cover_url == "https://cdn.example.com/battlenet-portrait.png"


def test_build_resource_pool_entry_accepts_alternative_manual_cover_field_names() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-cover-alt",
            "名称": "极乐迪斯科",
            "英文名称": "Disco Elysium",
            "所属平台": "PC",
            "天翼网盘链接": "https://cloud.189.cn/t/disco-elysium",
            "图片": "https://cdn.example.com/disco-landscape.png",
            "竖版海报": "https://cdn.example.com/disco-portrait.png",
        },
        doc_id="DOC123",
        row_index=7,
    )

    assert entry is not None
    assert entry.cover_url == "https://cdn.example.com/disco-landscape.png"
    assert entry.square_cover_url == "https://cdn.example.com/disco-portrait.png"


def test_build_resource_pool_entry_reads_archive_password_column() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-archive-password",
            "名称": "WinKawaks街机游戏合集",
            "所属平台": "PC",
            "百度网盘链接": "https://pan.baidu.com/s/1winkawaks?pwd=vi8y",
            "访问码": "vi8y",
            "压缩包密码": "wink-pass",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "WinKawaks.exe",
        },
        doc_id="DOC123",
        row_index=8,
    )

    assert entry is not None
    assert entry.archive_password == "wink-pass"


def test_build_install_plan_carries_resource_pool_archive_password(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    download_dir = tmp_path / "downloads"
    install_dir = tmp_path / "install"
    matched_item = types.SimpleNamespace(
        title="WinKawaks街机游戏合集",
        game_id="qqdocs:DOC123:row-winkawaks",
        down_url="https://cloud.189.cn/t/winkawaks",
        openpath="WinKawaks.exe",
        app_id=0,
        size_bytes=1024,
        install_size_bytes=2048,
        platform="pc",
        category_parent="pc",
        file_name="W165_709.7z",
        pwd="",
        archive_password="wink-pass",
    )
    resolved = types.SimpleNamespace(
        share_code="winkawaks-share",
        share_id="winkawaks-share-id",
        pwd="",
        files=[
            types.SimpleNamespace(
                file_id="archive-1",
                name="W165_709.7z",
                path="W165_709.7z",
                folder_path="",
                size=1024,
                is_folder=False,
            )
        ],
    )

    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        ),
        login=types.SimpleNamespace(cookie="test-cookie"),
    )
    service.plugin = types.SimpleNamespace(downloads_dir=str(download_dir))

    monkeypatch.setattr(service, "_get_catalog_entry_by_game_id", lambda game_id: matched_item)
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
            game_id="qqdocs:DOC123:row-winkawaks",
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        )
    )

    assert plan["archive_password"] == "wink-pass"
    assert plan["share_ctx"]["archive_password"] == "wink-pass"


def test_resolve_install_target_dir_uses_resource_pool_sequence_instead_of_openpath(
    monkeypatch, tmp_path: Path
) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    task = types.SimpleNamespace(
        game_id="qqdocs:DOC123:row-2",
        game_title="圣兽之王",
        file_name="Unicorn Overlord.xci",
        openpath="Switch分享/Unicorn Overlord.xci",
    )

    monkeypatch.setattr(
        service,
        "_resolve_resource_pool_installed_metadata",
        lambda **kwargs: {"resource_pool_seq": 2},
    )

    target_dir = service._resolve_install_target_dir(task, str(tmp_path))

    assert target_dir == str(tmp_path / "002")


def test_resolve_install_target_dir_falls_back_to_openpath_for_non_resource_pool(tmp_path: Path) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    task = types.SimpleNamespace(
        game_id="GAME001",
        game_title="Test Game",
        file_name="game.7z",
        openpath="Game Folder/Game.exe",
    )

    target_dir = service._resolve_install_target_dir(task, str(tmp_path))

    assert target_dir == str(tmp_path / "Game Folder")


def test_list_resource_pool_catalog_paginates_and_filters(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    service.store = types.SimpleNamespace(settings=types.SimpleNamespace(page_size=2))

    rows = [
        {
            "_row_id": "row-1",
            "名称": "卡牌生存：热带岛屿",
            "英文名称": "Card Survival: Tropical Island",
            "访问码": "6zq7",
            "序列号": "1",
            "天翼网盘链接": "https://cloud.189.cn/t/card-survival",
            "分享用户/版本": "分享者A/v1",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "CardSurvival.exe",
            "所属平台": "PC",
        },
        {
            "_row_id": "row-2",
            "名称": "圣兽之王",
            "访问码": "eck1",
            "序列号": "2",
            "天翼网盘链接": "https://cloud.189.cn/t/unicorn-overlord",
            "所属平台": "switch",
        },
        {
            "_row_id": "row-3",
            "名称": "第三个游戏",
            "访问码": "xyz1",
            "序列号": "3",
            "天翼网盘链接": "https://cloud.189.cn/t/game-3",
            "所属平台": "PC",
        },
    ]
    entries = [
        service._build_resource_pool_entry(row, doc_id="DOC123", row_index=index)
        for index, row in enumerate(rows, start=1)
    ]
    entries = [entry for entry in entries if entry is not None]

    async def _fake_load_resource_pool_catalog(*, force_refresh: bool = False):
        return {
            "entries": list(entries),
            "diagnostics": {"valid_rows": len(entries)},
            "source_url": "https://docs.qq.com/smartsheet/DZU5OTWZLbERiaHpD",
            "stale": False,
        }

    monkeypatch.setattr(service, "_load_resource_pool_catalog", _fake_load_resource_pool_catalog)

    page_two = asyncio.run(service.list_resource_pool_catalog(query="", page=2, page_size=2, sort_mode="default"))
    filtered = asyncio.run(service.list_resource_pool_catalog(query="圣兽", page=1, page_size=20, sort_mode="relevance"))

    assert page_two["total"] == 3
    assert page_two["page"] == 2
    assert [item["title"] for item in page_two["items"]] == ["第三个游戏"]
    assert page_two["diagnostics"]["valid_rows"] == 3

    assert filtered["total"] == 1
    assert [item["title"] for item in filtered["items"]] == ["圣兽之王"]


def test_list_resource_pool_catalog_forwards_force_refresh(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    service.store = types.SimpleNamespace(settings=types.SimpleNamespace(page_size=20))

    captured = {}

    async def _fake_load_resource_pool_catalog(*, force_refresh: bool = False):
        captured["force_refresh"] = bool(force_refresh)
        return {
            "entries": [],
            "diagnostics": {},
            "source_url": "https://docs.qq.com/smartsheet/DZU5OTWZLbERiaHpD",
            "stale": False,
        }

    monkeypatch.setattr(service, "_load_resource_pool_catalog", _fake_load_resource_pool_catalog)

    payload = asyncio.run(
        service.list_resource_pool_catalog(
            query="",
            page=1,
            page_size=20,
            sort_mode="default",
            force_refresh=True,
        )
    )

    assert captured["force_refresh"] is True
    assert payload["total"] == 0


def test_resolve_resource_pool_cover_prefers_english_title_for_sgdb(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-1",
            "名称": "卡牌生存：热带岛屿",
            "英文名称": "Card Survival: Tropical Island",
            "天翼网盘链接": "https://cloud.189.cn/t/card-survival",
            "所属平台": "switch",
        },
        doc_id="DOC123",
        row_index=1,
    )
    assert entry is not None

    service.catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.ps1_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.gba_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            steamgriddb_enabled=False,
            steamgriddb_api_key="demo-key",
        )
    )
    service._catalog_cover_lock = asyncio.Lock()
    service._catalog_cover_cache = {}

    monkeypatch.setattr(service, "_get_catalog_entry_by_game_id", lambda game_id: entry if game_id == entry.game_id else None)
    monkeypatch.setattr(service, "_steamgriddb_available", lambda: True)
    monkeypatch.setattr(service, "_mark_steamgriddb_unavailable", lambda http_status=0: None)
    monkeypatch.setattr(module, "resolve_steamgriddb_api_key", lambda value: "test-key")

    captured_terms = {}

    async def _resolve_steamgriddb_portrait_by_terms(*, api_key: str, terms):
        captured_terms["api_key"] = api_key
        captured_terms["terms"] = list(terms)
        return {
            "ok": True,
            "portrait": "https://cdn.example.com/card-survival-cover.png",
            "matched_title": "Card Survival: Tropical Island",
            "match_score": 220,
            "http_status": 200,
        }

    monkeypatch.setattr(service, "_resolve_steamgriddb_portrait_by_terms", _resolve_steamgriddb_portrait_by_terms)

    result = asyncio.run(
        service.resolve_catalog_cover(
            game_id=entry.game_id,
            title=entry.title,
            categories="",
        )
    )

    assert captured_terms["api_key"] == "test-key"
    assert captured_terms["terms"][0] == "Card Survival: Tropical Island"
    assert result["square_cover_url"] == "https://cdn.example.com/card-survival-cover.png"
    assert result["source"] == "steamgriddb"


def test_resolve_resource_pool_pc_cover_uses_sgdb_even_when_setting_disabled(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-pc-1",
            "名称": "极乐迪斯科",
            "英文名称": "Disco Elysium",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "Disco Elysium.exe",
            "天翼网盘链接": "https://cloud.189.cn/t/disco-elysium",
            "所属平台": "PC",
        },
        doc_id="DOC123",
        row_index=1,
    )
    assert entry is not None

    service.catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.ps1_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.gba_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            steamgriddb_enabled=False,
            steamgriddb_api_key="demo-key",
        )
    )
    service._catalog_cover_lock = asyncio.Lock()
    service._catalog_cover_cache = {}

    monkeypatch.setattr(service, "_get_catalog_entry_by_game_id", lambda game_id: entry if game_id == entry.game_id else None)
    monkeypatch.setattr(service, "_steamgriddb_available", lambda: True)
    monkeypatch.setattr(service, "_mark_steamgriddb_unavailable", lambda http_status=0: None)
    monkeypatch.setattr(module, "resolve_steamgriddb_api_key", lambda value: "test-key")

    captured_terms = {}

    async def _resolve_steamgriddb_portrait_by_terms(*, api_key: str, terms):
        captured_terms["api_key"] = api_key
        captured_terms["terms"] = list(terms)
        return {
            "ok": True,
            "portrait": "https://cdn.example.com/disco-elysium-cover.png",
            "matched_title": "Disco Elysium",
            "match_score": 210,
            "http_status": 200,
        }

    monkeypatch.setattr(service, "_resolve_steamgriddb_portrait_by_terms", _resolve_steamgriddb_portrait_by_terms)

    result = asyncio.run(
        service.resolve_catalog_cover(
            game_id=entry.game_id,
            title=entry.title,
            categories="",
        )
    )

    assert captured_terms["api_key"] == "test-key"
    assert "Disco Elysium" in captured_terms["terms"]
    assert result["square_cover_url"] == "https://cdn.example.com/disco-elysium-cover.png"
    assert result["source"] == "steamgriddb"


def test_resolve_resource_pool_pc_cover_prefers_sgdb_before_store_search(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-pc-2",
            "名称": "极乐迪斯科",
            "英文名称": "Disco Elysium",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "Disco Elysium.exe",
            "天翼网盘链接": "https://cloud.189.cn/t/disco-elysium",
            "所属平台": "PC",
        },
        doc_id="DOC123",
        row_index=1,
    )
    assert entry is not None

    service.catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.ps1_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.gba_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            steamgriddb_enabled=False,
            steamgriddb_api_key="demo-key",
        )
    )
    service._catalog_cover_lock = asyncio.Lock()
    service._catalog_cover_cache = {}

    monkeypatch.setattr(service, "_get_catalog_entry_by_game_id", lambda game_id: entry if game_id == entry.game_id else None)
    monkeypatch.setattr(service, "_steamgriddb_available", lambda: True)
    monkeypatch.setattr(service, "_mark_steamgriddb_unavailable", lambda http_status=0: None)
    monkeypatch.setattr(module, "resolve_steamgriddb_api_key", lambda value: "test-key")
    monkeypatch.setattr(
        service,
        "_build_qr_ssl_context",
        lambda: (_ for _ in ()).throw(AssertionError("Steam store search should not run after SGDB resource pool hit")),
    )

    async def _resolve_steamgriddb_portrait_by_terms(*, api_key: str, terms):
        assert api_key == "test-key"
        assert list(terms)[0] == "Disco Elysium"
        return {
            "ok": True,
            "portrait": "https://cdn.example.com/disco-elysium-cover.png",
            "matched_title": "Disco Elysium",
            "match_score": 220,
            "http_status": 200,
        }

    monkeypatch.setattr(service, "_resolve_steamgriddb_portrait_by_terms", _resolve_steamgriddb_portrait_by_terms)

    result = asyncio.run(
        service.resolve_catalog_cover(
            game_id=entry.game_id,
            title=entry.title,
            categories="",
        )
    )

    assert result["square_cover_url"] == "https://cdn.example.com/disco-elysium-cover.png"
    assert result["cover_url"] == "https://cdn.example.com/disco-elysium-cover.png"
    assert result["source"] == "steamgriddb"


def test_build_resource_pool_cover_search_terms_expands_known_aliases() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    heroes_terms = service._build_resource_pool_cover_search_terms(
        title="英雄无敌3高清中文版",
        title_en="Heroes3",
        file_name="Heroes3 HD.exe",
        openpath="Heroes3 HD.exe",
        categories="资源池/pc",
    )
    assert "Heroes of Might and Magic 3" in heroes_terms

    pokemon_terms = service._build_resource_pool_cover_search_terms(
        title="宝可梦传说 Z-A",
        title_en="PokémonLegendsZ-A",
        file_name="",
        openpath="",
        categories="资源池/ns",
    )
    assert "Pokemon Legends Z A" in pokemon_terms

    ai_limit_terms = service._build_resource_pool_cover_search_terms(
        title="无限机兵",
        title_en="ai limit",
        file_name="AI-LIMIT.exe",
        openpath="AI-LIMIT.exe",
        categories="资源池/pc",
    )
    assert "AI LIMIT" in ai_limit_terms

    dragon_terms = service._build_resource_pool_cover_search_terms(
        title="龙之皇冠",
        title_en="Dragon'sCrown",
        file_name="",
        openpath="",
        categories="资源池/ps3",
    )
    assert "Dragon's Crown" in dragon_terms


def test_build_resource_pool_cover_search_terms_strips_suffix_only_when_base_is_specific() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    empire_terms = service._build_resource_pool_cover_search_terms(
        title="地球帝国4",
        title_en="Empire Earth IV",
        file_name="EE2X.exe",
        openpath="EE2X.exe",
        categories="资源池/pc",
    )
    assert "Empire Earth" in empire_terms

    heroes_terms = service._build_resource_pool_cover_search_terms(
        title="英雄无敌3高清中文版",
        title_en="Heroes3",
        file_name="Heroes3 HD.exe",
        openpath="Heroes3 HD.exe",
        categories="资源池/pc",
    )
    assert "Heroes" not in heroes_terms


def test_resource_pool_sgdb_candidate_confidence_accepts_token_reordered_title() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    assert service._is_resource_pool_steamgriddb_candidate_confident(
        term="Atelier Lilie",
        name="Lilie no Atelier: Salburg no Renkinjutsushi 3",
        match_score=59,
    )


def test_resource_pool_sgdb_candidate_confidence_accepts_suffix_stripped_base_title() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    assert service._is_resource_pool_steamgriddb_candidate_confident(
        term="Empire Earth IV",
        name="Empire Earth",
        match_score=58,
    )


def test_resource_pool_sgdb_candidate_confidence_rejects_conflicting_numeric_variant() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    assert not service._is_resource_pool_steamgriddb_candidate_confident(
        term="First Queen IV",
        name="FirstQueen1 NEXT",
        match_score=52,
    )


def test_resource_pool_install_plan_uses_parsed_share_contents_without_filename_validation(
    monkeypatch,
    tmp_path: Path,
) -> None:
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
        title="圣兽之王",
        game_id="qqdocs:DOC123:row-2",
        down_url="https://cloud.189.cn/t/unicorn-overlord",
        openpath="Unicorn Overlord.xci",
        app_id=0,
        size_bytes=0,
        install_size_bytes=0,
        platform="ns",
        category_parent="ns",
        categories="资源池/ns",
        file_name="Unicorn Overlord.xci",
        pwd="eck1",
    )
    resolved = types.SimpleNamespace(
        share_code="share-code",
        share_id="share-id",
        pwd="eck1",
        files=[
            types.SimpleNamespace(
                file_id="folder-1",
                name="Switch分享",
                path="Switch分享",
                folder_path="",
                size=0,
                is_folder=True,
            ),
            types.SimpleNamespace(
                file_id="readme-1",
                name="README.txt",
                path="README.txt",
                folder_path="",
                size=64,
                is_folder=False,
            ),
        ],
    )
    expanded_folder_files = [
        types.SimpleNamespace(
            file_id="rom-1",
            name="圣兽之王.v1.0.0.xci",
            path="Switch分享/圣兽之王.v1.0.0.xci",
            folder_path="Switch分享",
            size=123456,
            is_folder=False,
        )
    ]

    monkeypatch.setattr(service, "_get_catalog_entry_by_game_id", lambda game_id: matched_item)
    monkeypatch.setattr(service, "_find_managed_emulator_adapter_by_package_game_id", lambda game_id: None)
    monkeypatch.setattr(service, "_runtime_repair_find_steam_root", lambda: "")
    monkeypatch.setattr(service, "_resolve_preferred_windows_compat_tool", lambda steam_root="", app_id=0: {})
    monkeypatch.setattr(service, "_format_windows_compat_tool_display", lambda tool="": "")

    async def _check_login_state():
        return True, "", ""

    async def _resolve_share_cached(**kwargs):
        return resolved, {}, str(kwargs.get("share_url", "") or "")

    async def _resolve_tianyi_selected_folder_files(**kwargs):
        return list(expanded_folder_files)

    monkeypatch.setattr(service, "check_login_state", _check_login_state)
    monkeypatch.setattr(service, "_resolve_share_cached", _resolve_share_cached)
    monkeypatch.setattr(service, "_resolve_tianyi_selected_folder_files", _resolve_tianyi_selected_folder_files)

    plan = asyncio.run(
        service._build_install_plan(
            game_id="qqdocs:DOC123:row-2",
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        )
    )

    assert [str(item.get("name", "") or "") for item in list(plan.get("files") or [])] == [
        "README.txt",
        "圣兽之王.v1.0.0.xci",
    ]


def test_resolve_resource_pool_cover_persists_static_cover_url(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-cover-persist",
            "名称": "极乐迪斯科",
            "英文名称": "Disco Elysium",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "Disco Elysium.exe",
            "天翼网盘链接": "https://cloud.189.cn/t/disco-elysium",
            "所属平台": "PC",
        },
        doc_id="DOC123",
        row_index=1,
    )
    assert entry is not None

    service.catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.ps1_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.gba_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.store = types.SimpleNamespace(
        state_file=str(tmp_path / "state.json"),
        settings=types.SimpleNamespace(
            steamgriddb_enabled=False,
            steamgriddb_api_key="demo-key",
        ),
    )
    service._catalog_cover_lock = asyncio.Lock()
    service._catalog_cover_cache = {}
    service._resource_pool_cache_lock = asyncio.Lock()
    service._resource_pool_cache = {
        "fetched_at": 0,
        "entries": [entry],
        "diagnostics": {},
        "source_url": module.RESOURCE_POOL_QQDOC_URL,
    }

    monkeypatch.setattr(service, "_get_catalog_entry_by_game_id", lambda game_id: entry if game_id == entry.game_id else None)
    monkeypatch.setattr(service, "_steamgriddb_available", lambda: True)
    monkeypatch.setattr(service, "_mark_steamgriddb_unavailable", lambda http_status=0: None)
    monkeypatch.setattr(module, "resolve_steamgriddb_api_key", lambda value: "test-key")

    async def _resolve_steamgriddb_portrait_by_terms(*, api_key: str, terms):
        return {
            "ok": True,
            "portrait": "https://cdn.example.com/disco-elysium-cover.png",
            "matched_title": "Disco Elysium",
            "match_score": 220,
            "http_status": 200,
        }

    monkeypatch.setattr(service, "_resolve_steamgriddb_portrait_by_terms", _resolve_steamgriddb_portrait_by_terms)

    result = asyncio.run(
        service.resolve_catalog_cover(
            game_id=entry.game_id,
            title=entry.title,
            categories="",
        )
    )

    assert result["square_cover_url"] == "https://cdn.example.com/disco-elysium-cover.png"
    assert entry.square_cover_url == "https://cdn.example.com/disco-elysium-cover.png"
    assert entry.cover_url == "https://cdn.example.com/disco-elysium-cover.png"

    saved = module._load_json_file(service._resource_pool_cover_cache_path())
    saved_entry = saved["entries"][entry.game_id.lower()]
    assert saved_entry["square_cover_url"] == "https://cdn.example.com/disco-elysium-cover.png"
    assert saved_entry["source"] == "steamgriddb"


def test_resolve_resource_pool_cover_accepts_steamgriddb_autocomplete_reordered_title(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-atelier-lilie",
            "名称": "莉莉的炼金工房 ～萨尔布鲁克的炼金术士3～",
            "英文名称": "Atelier Lilie",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "Atelier Lilie.exe",
            "天翼网盘链接": "https://cloud.189.cn/t/atelier-lilie",
            "所属平台": "PS1",
        },
        doc_id="DOC123",
        row_index=1,
    )
    assert entry is not None

    service.catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.ps1_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.gba_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            steamgriddb_enabled=False,
            steamgriddb_api_key="demo-key",
        )
    )
    service._catalog_cover_lock = asyncio.Lock()
    service._catalog_cover_cache = {}

    monkeypatch.setattr(service, "_get_catalog_entry_by_game_id", lambda game_id: entry if game_id == entry.game_id else None)
    monkeypatch.setattr(service, "_steamgriddb_available", lambda: True)
    monkeypatch.setattr(service, "_mark_steamgriddb_unavailable", lambda http_status=0: None)
    monkeypatch.setattr(module, "resolve_steamgriddb_api_key", lambda value: "test-key")
    monkeypatch.setattr(
        service,
        "_build_qr_ssl_context",
        lambda: (_ for _ in ()).throw(AssertionError("Steam store search should not run after SGDB resource pool hit")),
    )

    async def _resolve_steamgriddb_portrait_by_terms(*, api_key: str, terms):
        assert api_key == "test-key"
        assert "Atelier Lilie" in list(terms)
        return {
            "ok": True,
            "portrait": "https://cdn.example.com/atelier-lilie-cover.png",
            "matched_title": "Lilie no Atelier: Salburg no Renkinjutsushi 3",
            "match_score": 59,
            "http_status": 200,
        }

    monkeypatch.setattr(service, "_resolve_steamgriddb_portrait_by_terms", _resolve_steamgriddb_portrait_by_terms)

    result = asyncio.run(
        service.resolve_catalog_cover(
            game_id=entry.game_id,
            title=entry.title,
            categories="",
        )
    )

    assert result["square_cover_url"] == "https://cdn.example.com/atelier-lilie-cover.png"
    assert result["cover_url"] == "https://cdn.example.com/atelier-lilie-cover.png"
    assert result["source"] == "steamgriddb"


def test_build_catalog_cover_terms_reorders_trailing_article() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    terms = service._build_catalog_cover_terms(title="Legend of Heroes, The", categories="")

    assert "The Legend of Heroes" in terms


def test_resolve_steamgriddb_artwork_by_terms_falls_back_to_next_candidate(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    async def _fake_search(*, api_key: str, term: str):
        assert api_key == "test-key"
        assert term == "Test Game"
        return {
            "ok": True,
            "games": [
                {"id": 101, "name": "Test Game"},
                {"id": 202, "name": "Test Game Remastered"},
            ],
            "http_status": 200,
        }

    async def _fake_resolve(*, api_key: str, game_id: int):
        assert api_key == "test-key"
        if game_id == 101:
            return {
                "ok": False,
                "message": "未从 SteamGridDB 获取到素材",
                "http_status": 200,
                "landscape": "",
                "portrait": "",
                "hero": "",
                "logo": "",
                "icon": "",
            }
        if game_id == 202:
            return {
                "ok": True,
                "http_status": 200,
                "landscape": "https://cdn.example.com/test-game-remastered-landscape.png",
                "portrait": "https://cdn.example.com/test-game-remastered-portrait.png",
                "hero": "",
                "logo": "",
                "icon": "",
            }
        raise AssertionError(f"unexpected game_id {game_id}")

    monkeypatch.setattr(module, "search_steamgriddb_autocomplete", _fake_search)
    monkeypatch.setattr(module, "resolve_steamgriddb_artwork_by_game_id", _fake_resolve)

    result = asyncio.run(service._resolve_steamgriddb_artwork_by_terms(api_key="test-key", terms=["Test Game"]))

    assert result["ok"] is True
    assert result["game_id"] == 202
    assert result["matched_title"] == "Test Game Remastered"
    assert result["landscape"] == "https://cdn.example.com/test-game-remastered-landscape.png"
    assert result["portrait"] == "https://cdn.example.com/test-game-remastered-portrait.png"


def test_saved_resource_pool_cover_overlay_applies_to_rebuilt_entry(tmp_path: Path) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    service.store = types.SimpleNamespace(state_file=str(tmp_path / "state.json"))

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-cover-overlay",
            "名称": "月姬格斗",
            "英文名称": "Melty Blood: Type Lumina",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "MeltyBlood.exe",
            "天翼网盘链接": "https://cloud.189.cn/t/melty-blood",
            "所属平台": "PC",
        },
        doc_id="DOC123",
        row_index=1,
    )
    assert entry is not None

    asyncio.run(
        service._persist_resource_pool_cover_result(
            game_id=entry.game_id,
            title=entry.title,
            title_en=entry.title_en,
            file_name=entry.file_name,
            openpath=entry.openpath,
            version=entry.version,
            cover_payload={
                "square_cover_url": "https://cdn.example.com/melty-blood-cover.png",
                "source": "steamgriddb",
            },
        )
    )

    rebuilt_entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-cover-overlay",
            "名称": "月姬格斗",
            "英文名称": "Melty Blood: Type Lumina",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "MeltyBlood.exe",
            "天翼网盘链接": "https://cloud.189.cn/t/melty-blood",
            "所属平台": "PC",
        },
        doc_id="DOC123",
        row_index=1,
    )
    assert rebuilt_entry is not None
    assert rebuilt_entry.square_cover_url == ""

    hydrated_entries = asyncio.run(service._apply_saved_resource_pool_cover_overlays([rebuilt_entry]))

    assert hydrated_entries[0].square_cover_url == "https://cdn.example.com/melty-blood-cover.png"
    assert hydrated_entries[0].cover_url == "https://cdn.example.com/melty-blood-cover.png"


def test_saved_resource_pool_cover_overlay_skips_stale_entry_after_title_change(tmp_path: Path) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    service.store = types.SimpleNamespace(state_file=str(tmp_path / "state.json"))

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-cover-overlay-stale",
            "名称": "极乐迪斯科",
            "英文名称": "Disco Elysium",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "Disco Elysium.exe",
            "天翼网盘链接": "https://cloud.189.cn/t/disco-elysium",
            "所属平台": "PC",
        },
        doc_id="DOC123",
        row_index=1,
    )
    assert entry is not None

    asyncio.run(
        service._persist_resource_pool_cover_result(
            game_id=entry.game_id,
            title=entry.title,
            title_en=entry.title_en,
            file_name=entry.file_name,
            openpath=entry.openpath,
            version=entry.version,
            cover_payload={
                "square_cover_url": "https://cdn.example.com/disco-elysium-cover.png",
                "source": "steamgriddb",
            },
        )
    )

    rebuilt_entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-cover-overlay-stale",
            "名称": "极乐迪斯科 导演剪辑版",
            "英文名称": "Disco Elysium - The Final Cut",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "Disco Elysium Final Cut.exe",
            "天翼网盘链接": "https://cloud.189.cn/t/disco-elysium",
            "所属平台": "PC",
        },
        doc_id="DOC123",
        row_index=1,
    )
    assert rebuilt_entry is not None

    hydrated_entries = asyncio.run(service._apply_saved_resource_pool_cover_overlays([rebuilt_entry]))

    assert hydrated_entries[0].square_cover_url == ""
    assert hydrated_entries[0].cover_url == ""


def test_resolve_resource_pool_cover_ignores_stale_memory_cache_when_title_changed(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    entry = service._build_resource_pool_entry(
        {
            "_row_id": "row-cover-memory-stale",
            "名称": "极乐迪斯科 导演剪辑版",
            "英文名称": "Disco Elysium - The Final Cut",
            "可执行文件名（pc下的主exe文件/模拟器资源的rom名称）": "Disco Elysium Final Cut.exe",
            "天翼网盘链接": "https://cloud.189.cn/t/disco-elysium-final-cut",
            "所属平台": "PC",
        },
        doc_id="DOC123",
        row_index=1,
    )
    assert entry is not None

    service.catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.ps1_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.gba_catalog = types.SimpleNamespace(get_by_game_id=lambda game_id: None)
    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            steamgriddb_enabled=False,
            steamgriddb_api_key="",
        ),
        state_file="",
    )
    service._catalog_cover_lock = asyncio.Lock()
    service._catalog_cover_cache = {
        "resource_pool:v3:qqdocs:doc123:row-cover-memory-stale": {
            "cover_url": "https://cdn.example.com/old-cover.png",
            "square_cover_url": "https://cdn.example.com/old-cover.png",
            "source": "steamgriddb",
            "matched_title": "Disco Elysium",
            "app_id": 0,
            "expires_at": 4102444800,
            "resource_pool_cover_signature": service._build_resource_pool_cover_signature(
                title="极乐迪斯科",
                title_en="Disco Elysium",
                file_name="Disco Elysium.exe",
                openpath="Disco Elysium.exe",
                version="",
                app_id=0,
            ),
        }
    }
    service._resource_pool_cover_cache = {"updated_at": 0, "entries": {}}
    service._resource_pool_cover_cache_lock = asyncio.Lock()
    service._resource_pool_cover_cache_loaded = True
    service._resource_pool_cache_lock = asyncio.Lock()
    service._resource_pool_cache = {
        "fetched_at": 0,
        "entries": [entry],
        "diagnostics": {},
        "source_url": module.RESOURCE_POOL_QQDOC_URL,
    }

    monkeypatch.setattr(service, "_get_catalog_entry_by_game_id", lambda game_id: entry if game_id == entry.game_id else None)
    monkeypatch.setattr(service, "_steamgriddb_available", lambda: False)
    monkeypatch.setattr(service, "_resolve_resource_pool_cover_from_local_index", lambda **kwargs: {
        "cover_url": "https://cdn.example.com/new-cover.png",
        "square_cover_url": "https://cdn.example.com/new-cover.png",
        "matched_title": "Disco Elysium - The Final Cut",
        "source": "catalog_cover_index_exact",
        "app_id": 0,
    })

    result = asyncio.run(
        service.resolve_catalog_cover(
            game_id=entry.game_id,
            title=entry.title,
            categories=entry.categories,
        )
    )

    assert result["cover_url"] == "https://cdn.example.com/new-cover.png"
    assert result["square_cover_url"] == "https://cdn.example.com/new-cover.png"
    assert result["source"] == "catalog_cover_index_exact"


def test_check_qqdocs_login_state_reports_logged_in(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    async def _get_doc_meta():
        return {
            "source_url": module.RESOURCE_POOL_QQDOC_URL,
            "global_pad_id": "pad-123",
            "table_id": "table-456",
            "view_id": "",
        }

    async def _resolve_cookie(**kwargs):
        assert kwargs["global_pad_id"] == "pad-123"
        assert kwargs["table_id"] == "table-456"
        assert kwargs["force_refresh"] is True
        return {
            "ok": True,
            "cookie": "foo=bar",
            "reason": "",
            "source": "cookie_db",
            "diagnostics": {"source_attempts": ["cookie_db"], "source_diagnostics": {"cookie_db": {"cookie_found": True}}},
        }

    monkeypatch.setattr(service, "_get_resource_pool_doc_meta", _get_doc_meta)
    monkeypatch.setattr(service, "_resolve_qqdocs_cookie_for_resource_pool", _resolve_cookie)

    result = asyncio.run(service.check_qqdocs_login_state(force_refresh=True))

    assert result["logged_in"] is True
    assert result["source"] == "cookie_db"
    assert "已检测到腾讯文档网页登录态" in result["message"]


def test_check_qqdocs_login_state_reports_tls_failure(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    async def _get_doc_meta():
        return {
            "source_url": module.RESOURCE_POOL_QQDOC_URL,
            "global_pad_id": "pad-123",
            "table_id": "table-456",
            "view_id": "",
        }

    async def _resolve_cookie(**kwargs):
        return {
            "ok": False,
            "cookie": "",
            "reason": "qqdocs_not_logged_in",
            "source": "",
            "diagnostics": {
                "source_attempts": ["cookie_db"],
                "source_diagnostics": {
                    "cookie_db": {
                        "cookie_found": True,
                        "verify_reason": "qqdocs_tls_verify_failed",
                    }
                },
            },
        }

    monkeypatch.setattr(service, "_get_resource_pool_doc_meta", _get_doc_meta)
    monkeypatch.setattr(service, "_resolve_qqdocs_cookie_for_resource_pool", _resolve_cookie)

    result = asyncio.run(service.check_qqdocs_login_state(force_refresh=True))

    assert result["logged_in"] is False
    assert result["reason"] == "qqdocs_tls_verify_failed"
    assert "TLS" in result["message"]


def test_check_qqdocs_login_state_reports_meta_missing(monkeypatch) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    async def _get_doc_meta():
        return {
            "source_url": module.RESOURCE_POOL_QQDOC_URL,
            "global_pad_id": "",
            "table_id": "",
            "view_id": "",
        }

    monkeypatch.setattr(service, "_get_resource_pool_doc_meta", _get_doc_meta)

    result = asyncio.run(service.check_qqdocs_login_state(force_refresh=True))

    assert result["logged_in"] is False
    assert result["reason"] == "resource_pool_doc_meta_missing"
    assert "元数据未就绪" in result["message"]
