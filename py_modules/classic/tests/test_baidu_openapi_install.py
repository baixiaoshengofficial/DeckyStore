from __future__ import annotations

import asyncio
import importlib
import sys
import types
from pathlib import Path


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def test_baidu_openapi_install_plan_uses_official_descriptor(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    download_dir = tmp_path / "downloads"
    install_dir = tmp_path / "install"
    share_url = (
        "baidu-openapi://resource?"
        "path=%2FFreedeck%2FGames%2FBlackMythWukong.7z&display_name=BlackMythWukong.7z"
    )

    matched_item = types.SimpleNamespace(
        title="黑神话：悟空",
        game_id="qqdocs:DOC123:row-openapi",
        down_url=share_url,
        openpath="b1.exe",
        app_id=0,
        size_bytes=987654321,
        install_size_bytes=1234567890,
        platform="pc",
        category_parent="pc",
        file_name="BlackMythWukong.7z",
        pwd="",
    )
    resolved = types.SimpleNamespace(
        share_code="baidu-openapi",
        share_id="/Freedeck/Games/BlackMythWukong.7z",
        pwd="",
        files=[
            types.SimpleNamespace(
                file_id="123456",
                name="BlackMythWukong.7z",
                path="/Freedeck/Games/BlackMythWukong.7z",
                folder_path="/Freedeck/Games",
                size=987654321,
                is_folder=False,
            )
        ],
    )
    share_ctx = {
        "provider": "baidu_openapi",
        "descriptor": {
            "path": "/Freedeck/Games/BlackMythWukong.7z",
            "display_name": "BlackMythWukong.7z",
        },
        "files": {
            "123456": {
                "file_id": "123456",
                "path": "/Freedeck/Games/BlackMythWukong.7z",
                "name": "BlackMythWukong.7z",
                "size": 987654321,
                "is_folder": False,
            }
        },
    }

    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        )
    )
    service.plugin = types.SimpleNamespace(downloads_dir=str(download_dir))

    monkeypatch.setattr(service, "_find_catalog_entry_by_share_url", lambda share_url, game_id="": matched_item)
    monkeypatch.setattr(service, "_find_managed_emulator_adapter_by_package_game_id", lambda game_id: None)
    monkeypatch.setattr(service, "_runtime_repair_find_steam_root", lambda: "")
    monkeypatch.setattr(service, "_resolve_preferred_windows_compat_tool", lambda steam_root="", app_id=0: {})
    monkeypatch.setattr(service, "_format_windows_compat_tool_display", lambda tool="": "")

    async def _fake_access_token(*, force_refresh: bool = False):
        assert force_refresh is False
        return "access-token"

    async def _fake_resolve_share_cached(**kwargs):
        assert kwargs["provider"] == "baidu_openapi"
        assert kwargs["share_url"] == share_url
        assert kwargs["baidu_openapi_access_token"] == "access-token"
        return resolved, dict(share_ctx), share_url

    monkeypatch.setattr(service, "_ensure_baidu_openapi_access_token", _fake_access_token)
    monkeypatch.setattr(service, "_resolve_share_cached", _fake_resolve_share_cached)

    plan = asyncio.run(
        service._build_install_plan(
            game_id="qqdocs:DOC123:row-openapi",
            share_url=share_url,
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        )
    )

    assert plan["provider"] == "baidu_openapi"
    assert plan["share_url"] == share_url
    assert plan["provider_notice"].startswith("当前资源来源：百度网盘官方授权")
    assert [item["name"] for item in plan["files"]] == ["BlackMythWukong.7z"]


def test_baidu_openapi_install_plan_accepts_public_share_url(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    download_dir = tmp_path / "downloads"
    install_dir = tmp_path / "install"
    share_url = "https://pan.baidu.com/s/1demoShare?pwd=6666"

    matched_item = types.SimpleNamespace(
        title="赛博朋克 2077",
        game_id="qqdocs:DOC123:row-openapi-share",
        down_url=share_url,
        openpath="Cyberpunk2077.exe",
        app_id=0,
        size_bytes=987654321,
        install_size_bytes=1234567890,
        platform="pc",
        category_parent="pc",
        file_name="Cyberpunk2077.7z",
        pwd="6666",
    )
    resolved = types.SimpleNamespace(
        share_code="demoShare",
        share_id="6255541619",
        pwd="6666",
        files=[
            types.SimpleNamespace(
                file_id="123456",
                name="Cyberpunk2077.7z",
                path="",
                folder_path="",
                size=987654321,
                is_folder=False,
            )
        ],
    )
    share_ctx = {
        "provider": "baidu_openapi",
        "share_source": "public_share_url",
        "share_url": share_url,
        "canonical_url": "https://pan.baidu.com/share/init?surl=demoShare&pwd=6666",
        "share_id": "6255541619",
        "uk": "2175769893",
        "sekey": "demo-sekey",
        "files": {
            "123456": {
                "file_id": "123456",
                "name": "Cyberpunk2077.7z",
                "size": 987654321,
                "is_folder": False,
            }
        },
    }

    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        )
    )
    service.plugin = types.SimpleNamespace(downloads_dir=str(download_dir))

    monkeypatch.setattr(service, "_find_catalog_entry_by_share_url", lambda share_url, game_id="": matched_item)
    monkeypatch.setattr(service, "_find_managed_emulator_adapter_by_package_game_id", lambda game_id: None)
    monkeypatch.setattr(service, "_runtime_repair_find_steam_root", lambda: "")
    monkeypatch.setattr(service, "_resolve_preferred_windows_compat_tool", lambda steam_root="", app_id=0: {})
    monkeypatch.setattr(service, "_format_windows_compat_tool_display", lambda tool="": "")

    async def _fake_access_token(*, force_refresh: bool = False):
        assert force_refresh is False
        return "access-token"

    async def _fake_resolve_share_cached(**kwargs):
        assert kwargs["provider"] == "baidu_openapi"
        assert kwargs["share_url"] == share_url
        assert kwargs["baidu_openapi_access_token"] == "access-token"
        return resolved, dict(share_ctx), "https://pan.baidu.com/share/init?surl=demoShare&pwd=6666"

    monkeypatch.setattr(service, "_ensure_baidu_openapi_access_token", _fake_access_token)
    monkeypatch.setattr(service, "_resolve_share_cached", _fake_resolve_share_cached)

    plan = asyncio.run(
        service._build_install_plan(
            game_id="qqdocs:DOC123:row-openapi-share",
            share_url=share_url,
            download_dir=str(download_dir),
            install_dir=str(install_dir),
        )
    )

    assert plan["provider"] == "baidu_openapi"
    assert plan["share_url"] == "https://pan.baidu.com/share/init?surl=demoShare&pwd=6666"
    assert "转存" in plan["provider_notice"]
    assert [item["name"] for item in plan["files"]] == ["Cyberpunk2077.7z"]


def test_create_tasks_from_plan_baidu_openapi_uses_official_download_url(monkeypatch, tmp_path: Path) -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    class _FakeAria2:
        def __init__(self) -> None:
            self.calls = []

        async def ensure_running(self):
            self.calls.append(("ensure_running", {}))
            return {}

        async def add_uri(self, **kwargs):
            self.calls.append(("add_uri", dict(kwargs)))
            return "gid-openapi-1"

    fake_aria2 = _FakeAria2()
    service.aria2 = fake_aria2
    service.store = types.SimpleNamespace(
        settings=types.SimpleNamespace(
            aria2_fast_mode=False,
            force_ipv4=True,
        )
    )

    monkeypatch.setattr(
        service,
        "_build_download_profile",
        lambda **kwargs: {
            "split": 8,
            "max_connection_per_server": 8,
            "min_split_size": "10M",
            "disk_cache": "16M",
        },
    )
    monkeypatch.setattr(service, "_sync_download_tasks_to_archive_db", lambda tasks: None)

    async def _fake_access_token(*, force_refresh: bool = False):
        assert force_refresh is False
        return "access-token"

    async def _fake_fetch_openapi_download_url(*, access_token: str, share_ctx, file_id: str):
        assert access_token == "access-token"
        assert file_id == "123456"
        assert share_ctx["descriptor"]["path"] == "/Freedeck/Games/BlackMythWukong.7z"
        return "https://d.pcs.baidu.com/file/demo-openapi?access_token=access-token"

    monkeypatch.setattr(service, "_ensure_baidu_openapi_access_token", _fake_access_token)
    monkeypatch.setattr(module, "fetch_baidu_openapi_download_url", _fake_fetch_openapi_download_url)

    plan = {
        "provider": "baidu_openapi",
        "share_url": "baidu-openapi://resource?path=%2FFreedeck%2FGames%2FBlackMythWukong.7z",
        "share_id": "/Freedeck/Games/BlackMythWukong.7z",
        "share_code": "baidu-openapi",
        "game_id": "qqdocs:DOC123:row-openapi",
        "game_title": "黑神话：悟空",
        "platform": "pc",
        "openpath": "b1.exe",
        "download_dir": str(tmp_path / "downloads"),
        "share_ctx": {
            "provider": "baidu_openapi",
            "client_rev": "2026-04-03.1",
            "descriptor": {
                "path": "/Freedeck/Games/BlackMythWukong.7z",
                "display_name": "BlackMythWukong.7z",
            },
            "files": {
                "123456": {
                    "file_id": "123456",
                    "path": "/Freedeck/Games/BlackMythWukong.7z",
                    "name": "BlackMythWukong.7z",
                    "size": 987654321,
                    "is_folder": False,
                }
            },
        },
        "files": [
            {
                "file_id": "123456",
                "name": "BlackMythWukong.7z",
                "path": "/Freedeck/Games/BlackMythWukong.7z",
                "folder_path": "/Freedeck/Games",
                "size": 987654321,
                "is_folder": False,
            }
        ],
    }

    tasks = asyncio.run(service._create_tasks_from_plan(plan=plan, split=8))

    assert len(tasks) == 1
    task = tasks[0]
    assert task.provider == "baidu_openapi"
    assert task.gid == "gid-openapi-1"
    assert task.share_url.startswith("baidu-openapi://resource?")
    assert task.share_ctx["descriptor"]["path"] == "/Freedeck/Games/BlackMythWukong.7z"
    assert task.share_ctx["files"]["123456"]["name"] == "BlackMythWukong.7z"

    assert fake_aria2.calls[0][0] == "ensure_running"
    assert fake_aria2.calls[1][0] == "add_uri"
    add_uri_kwargs = fake_aria2.calls[1][1]
    assert add_uri_kwargs["direct_url"] == "https://d.pcs.baidu.com/file/demo-openapi?access_token=access-token"
    assert add_uri_kwargs["cookie"] == ""
    assert add_uri_kwargs["referer"] == "https://pan.baidu.com/disk/home"
    assert add_uri_kwargs["user_agent"] == "pan.baidu.com"
