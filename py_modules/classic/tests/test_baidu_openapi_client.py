from __future__ import annotations

import asyncio
import importlib


def _load_module():
    return importlib.import_module("classic.baidu_openapi_client")


def test_refresh_baidu_oauth_token_parses_expiry(monkeypatch) -> None:
    module = _load_module()
    request_calls = []

    async def _fake_request_json(method: str, url: str, *, params=None, data=None, headers=None):
        request_calls.append(
            {
                "method": method,
                "url": url,
                "params": dict(params or {}),
                "data": dict(data or {}),
            }
        )
        return {
            "access_token": "access-token-new",
            "refresh_token": "refresh-token-new",
            "expires_in": 7200,
        }

    monkeypatch.setattr(module, "_request_json", _fake_request_json)
    monkeypatch.setattr(module.time, "time", lambda: 1700000000)

    refreshed = asyncio.run(
        module.refresh_baidu_oauth_token(
            app_key="demo-app",
            secret_key="demo-secret",
            refresh_token="refresh-token-old",
        )
    )

    assert refreshed == {
        "access_token": "access-token-new",
        "refresh_token": "refresh-token-new",
        "expires_in": 7200,
        "expires_at": 1700007200,
        "scope": "",
    }
    assert request_calls == [
        {
            "method": "POST",
            "url": module.BAIDU_OPENAPI_TOKEN_URL,
            "params": {},
            "data": {
                "grant_type": "refresh_token",
                "refresh_token": "refresh-token-old",
                "client_id": "demo-app",
                "client_secret": "demo-secret",
            },
        }
    ]


def test_resolve_baidu_openapi_resource_reads_file_meta_from_parent_listing(monkeypatch) -> None:
    module = _load_module()

    async def _fake_list_dir(*, access_token: str, path: str):
        assert access_token == "access-token"
        assert path == "/Freedeck/Games"
        return [
            {
                "fs_id": "123456",
                "path": "/Freedeck/Games/BlackMythWukong.7z",
                "server_filename": "BlackMythWukong.7z",
                "size": 987654321,
                "isdir": 0,
            }
        ]

    monkeypatch.setattr(module, "_list_baidu_openapi_dir", _fake_list_dir)

    resolved, share_ctx = asyncio.run(
        module.resolve_baidu_openapi_resource(
            access_token="access-token",
            descriptor={
                "path": "/Freedeck/Games/BlackMythWukong.7z",
                "display_name": "BlackMythWukong.7z",
            },
        )
    )

    assert resolved.share_code == "baidu-openapi"
    assert resolved.share_id == "/Freedeck/Games/BlackMythWukong.7z"
    assert len(resolved.files) == 1
    assert resolved.files[0].file_id == "123456"
    assert resolved.files[0].name == "BlackMythWukong.7z"
    assert share_ctx["provider"] == "baidu_openapi"
    assert share_ctx["descriptor"]["path"] == "/Freedeck/Games/BlackMythWukong.7z"
    assert share_ctx["files"]["123456"]["path"] == "/Freedeck/Games/BlackMythWukong.7z"


def test_fetch_baidu_openapi_download_url_fetches_dlink_and_updates_share_ctx(monkeypatch) -> None:
    module = _load_module()

    async def _fake_fetch_metas(*, access_token: str, fs_ids, dlink: bool):
        assert access_token == "access-token"
        assert list(fs_ids) == ["123456"]
        assert dlink is True
        return [
            {
                "fs_id": "123456",
                "path": "/Freedeck/Games/BlackMythWukong.7z",
                "server_filename": "BlackMythWukong.7z",
                "size": 987654321,
                "isdir": 0,
                "dlink": "https://d.pcs.baidu.com/file/demo-dlink",
            }
        ]

    monkeypatch.setattr(module, "_fetch_baidu_openapi_metas_by_fsids", _fake_fetch_metas)

    share_ctx = {"files": {}}
    direct_url = asyncio.run(
        module.fetch_baidu_openapi_download_url(
            access_token="access-token",
            share_ctx=share_ctx,
            file_id="123456",
        )
    )

    assert direct_url.startswith("https://d.pcs.baidu.com/file/demo-dlink")
    assert "access_token=access-token" in direct_url
    assert "clienttype=0" in direct_url
    assert share_ctx["files"]["123456"]["dlink"] == "https://d.pcs.baidu.com/file/demo-dlink"


def test_resolve_baidu_openapi_share_url_wraps_public_share_as_official(monkeypatch) -> None:
    module = _load_module()

    async def _fake_resolve_baidu_share(share_url: str, cookie: str):
        assert share_url == "https://pan.baidu.com/s/1demoShare?pwd=6666"
        assert cookie == ""
        resolved = module.ResolvedShare(
            share_code="demoShare",
            share_id="6255541619",
            pwd="6666",
            files=[
                module.ResolvedFile(
                    file_id="123456",
                    name="DemoGame.7z",
                    size=13579,
                    is_folder=False,
                    path="/DemoGame.7z",
                    folder_path="/",
                )
            ],
        )
        return resolved, {
            "share_url": "https://pan.baidu.com/share/init?surl=demoShare&pwd=6666",
            "canonical_url": "https://pan.baidu.com/share/init?surl=demoShare&pwd=6666",
            "share_id": 6255541619,
            "uk": 2175769893,
            "surl": "demoShare",
            "pwd": "6666",
            "randsk": "demo-randsk",
            "sekey": "demo-sekey",
        }

    monkeypatch.setattr(module, "resolve_baidu_share", _fake_resolve_baidu_share)

    resolved, share_ctx = asyncio.run(
        module.resolve_baidu_openapi_share_url(share_url="https://pan.baidu.com/s/1demoShare?pwd=6666")
    )

    assert resolved.share_id == "6255541619"
    assert share_ctx["provider"] == "baidu_openapi"
    assert share_ctx["share_source"] == "public_share_url"
    assert share_ctx["share_id"] == "6255541619"
    assert share_ctx["uk"] == "2175769893"
    assert share_ctx["sekey"] == "demo-sekey"
    assert share_ctx["files"]["123456"]["name"] == "DemoGame.7z"


def test_fetch_baidu_openapi_download_url_transfers_public_share_with_official_token(monkeypatch) -> None:
    module = _load_module()
    # Folder discovery is a separate API, outside this transfer mock.
    async def existing_dir(**kwargs):
        return True
    monkeypatch.setattr(module, "_openapi_dir_exists", existing_dir)
    request_calls = []
    meta_calls = []

    async def _fake_request_json(method: str, url: str, *, params=None, data=None, headers=None):
        request_calls.append(
            {
                "method": method,
                "url": url,
                "params": dict(params or {}),
                "data": dict(data or {}),
                "headers": dict(headers or {}),
            }
        )
        return {
            "errno": 0,
            "info": {
                "fsid": "987654",
                "path": "/freedeckDown/openapi-share/6255541619/123456/DemoGame.7z",
                "name": "DemoGame.7z",
            },
        }

    async def _fake_fetch_metas(*, access_token: str, fs_ids, dlink: bool):
        meta_calls.append({"access_token": access_token, "fs_ids": list(fs_ids), "dlink": dlink})
        assert access_token == "access-token"
        assert list(fs_ids) == ["987654"]
        if dlink:
            return [
                {
                    "fs_id": "987654",
                    "path": "/freedeckDown/openapi-share/6255541619/123456/DemoGame.7z",
                    "server_filename": "DemoGame.7z",
                    "size": 13579,
                    "isdir": 0,
                    "dlink": "https://d.pcs.baidu.com/file/demo-share-dlink",
                }
            ]
        return [
            {
                "fs_id": "987654",
                "path": "/freedeckDown/openapi-share/6255541619/123456/DemoGame.7z",
                "server_filename": "DemoGame.7z",
                "size": 13579,
                "isdir": 0,
            }
        ]

    monkeypatch.setattr(module, "_request_json", _fake_request_json)
    monkeypatch.setattr(module, "_fetch_baidu_openapi_metas_by_fsids", _fake_fetch_metas)

    share_ctx = {
        "provider": "baidu_openapi",
        "share_source": "public_share_url",
        "share_id": "6255541619",
        "uk": "2175769893",
        "sekey": "demo-sekey",
        "files": {
            "123456": {
                "file_id": "123456",
                "name": "DemoGame.7z",
                "size": 13579,
                "is_folder": False,
            }
        },
    }

    direct_url = asyncio.run(
        module.fetch_baidu_openapi_download_url(
            access_token="access-token",
            share_ctx=share_ctx,
            file_id="123456",
        )
    )

    assert direct_url.startswith("https://d.pcs.baidu.com/file/demo-share-dlink")
    assert "access_token=access-token" in direct_url
    assert request_calls == [
        {
            "method": "POST",
            "url": module.BAIDU_OPENAPI_XPAN_SHARE_URL,
            "params": {"method": "transfer", "access_token": "access-token"},
            "data": {
                "shareid": "6255541619",
                "from": "2175769893",
                "fsidlist": "[123456]",
                "path": share_ctx["files"]["123456"]["transfer_dir"],
                "async": 0,
                "ondup": "newcopy",
                "sekey": "demo-sekey",
            },
            "headers": {"User-Agent": "pan.baidu.com", "Referer": "pan.baidu.com"},
        }
    ]
    assert meta_calls == [
        {"access_token": "access-token", "fs_ids": ["987654"], "dlink": False},
        {"access_token": "access-token", "fs_ids": ["987654"], "dlink": True},
    ]
    assert share_ctx["files"]["123456"]["transfer_fs_id"] == "987654"
    assert share_ctx["files"]["123456"]["dlink"] == "https://d.pcs.baidu.com/file/demo-share-dlink"


def test_fetch_baidu_openapi_download_url_reuses_cached_transfer_fs_id(monkeypatch) -> None:
    module = _load_module()
    # Folder discovery is a separate API, outside this transfer mock.
    async def existing_dir(**kwargs):
        return True
    monkeypatch.setattr(module, "_openapi_dir_exists", existing_dir)
    request_calls = []
    meta_calls = []

    async def _fake_request_json(method: str, url: str, *, params=None, data=None, headers=None):
        request_calls.append(
            {
                "method": method,
                "url": url,
                "params": dict(params or {}),
                "data": dict(data or {}),
                "headers": dict(headers or {}),
            }
        )
        return {}

    async def _fake_fetch_metas(*, access_token: str, fs_ids, dlink: bool):
        meta_calls.append({"access_token": access_token, "fs_ids": list(fs_ids), "dlink": dlink})
        assert access_token == "access-token"
        assert list(fs_ids) == ["987654"]
        assert dlink is True
        return [
            {
                "fs_id": "987654",
                "path": "/FreedeckTmp/DemoGame.7z",
                "server_filename": "DemoGame.7z",
                "size": 13579,
                "isdir": 0,
                "dlink": "https://d.pcs.baidu.com/file/demo-reuse-dlink",
            }
        ]

    monkeypatch.setattr(module, "_request_json", _fake_request_json)
    monkeypatch.setattr(module, "_fetch_baidu_openapi_metas_by_fsids", _fake_fetch_metas)

    share_ctx = {
        "provider": "baidu_openapi",
        "share_source": "public_share_url",
        "share_id": "6255541619",
        "uk": "2175769893",
        "files": {
            "123456": {
                "file_id": "123456",
                "name": "DemoGame.7z",
                "size": 13579,
                "is_folder": False,
                "transfer_fs_id": "987654",
                "transfer_dir": "/FreedeckTmp",
                "transfer_path": "/FreedeckTmp/DemoGame.7z",
            }
        },
    }

    direct_url = asyncio.run(
        module.fetch_baidu_openapi_download_url(
            access_token="access-token",
            share_ctx=share_ctx,
            file_id="123456",
        )
    )

    assert direct_url.startswith("https://d.pcs.baidu.com/file/demo-reuse-dlink")
    assert "access_token=access-token" in direct_url
    assert request_calls == []
    assert meta_calls == [{"access_token": "access-token", "fs_ids": ["987654"], "dlink": True}]
    assert share_ctx["files"]["123456"]["dlink"] == "https://d.pcs.baidu.com/file/demo-reuse-dlink"


def test_fetch_baidu_openapi_download_url_falls_back_to_root_transfer_dir(monkeypatch) -> None:
    module = _load_module()
    # Folder discovery is a separate API, outside this transfer mock.
    async def existing_dir(**kwargs):
        return True
    monkeypatch.setattr(module, "_openapi_dir_exists", existing_dir)
    request_calls = []
    meta_calls = []

    async def _fake_request_json(method: str, url: str, *, params=None, data=None, headers=None):
        request_calls.append(
            {
                "method": method,
                "url": url,
                "params": dict(params or {}),
                "data": dict(data or {}),
                "headers": dict(headers or {}),
            }
        )
        target_path = str((data or {}).get("path", "") or "").strip()
        if target_path != "/FreedeckTmp":
            return {
                "errno": 12,
                "errmsg": "path not exists",
            }
        return {
            "errno": 0,
            "info": {
                "fsid": "987654",
                "path": "/FreedeckTmp/DemoGame.7z",
                "name": "DemoGame.7z",
            },
        }

    async def _fake_fetch_metas(*, access_token: str, fs_ids, dlink: bool):
        meta_calls.append({"access_token": access_token, "fs_ids": list(fs_ids), "dlink": dlink})
        assert access_token == "access-token"
        assert list(fs_ids) == ["987654"]
        if dlink:
            return [
                {
                    "fs_id": "987654",
                    "path": "/FreedeckTmp/DemoGame.7z",
                    "server_filename": "DemoGame.7z",
                    "size": 13579,
                    "isdir": 0,
                    "dlink": "https://d.pcs.baidu.com/file/demo-root-dlink",
                }
            ]
        return [
            {
                "fs_id": "987654",
                "path": "/FreedeckTmp/DemoGame.7z",
                "server_filename": "DemoGame.7z",
                "size": 13579,
                "isdir": 0,
            }
        ]

    monkeypatch.setattr(module, "_request_json", _fake_request_json)
    monkeypatch.setattr(module, "_fetch_baidu_openapi_metas_by_fsids", _fake_fetch_metas)

    share_ctx = {
        "provider": "baidu_openapi",
        "share_source": "public_share_url",
        "share_id": "6255541619",
        "uk": "2175769893",
        "sekey": "demo-sekey",
        "files": {
            "123456": {
                "file_id": "123456",
                "name": "DemoGame.7z",
                "size": 13579,
                "is_folder": False,
            }
        },
    }

    direct_url = asyncio.run(
        module.fetch_baidu_openapi_download_url(
            access_token="access-token",
            share_ctx=share_ctx,
            file_id="123456",
        )
    )

    assert direct_url.startswith("https://d.pcs.baidu.com/file/demo-root-dlink")
    assert "access_token=access-token" in direct_url
    assert len(request_calls) >= 2
    assert request_calls[0]["data"]["path"].startswith("/freedeckDown/openapi-share/")
    assert request_calls[-1]["data"]["path"] == "/FreedeckTmp"
    assert meta_calls == [
        {"access_token": "access-token", "fs_ids": ["987654"], "dlink": False},
        {"access_token": "access-token", "fs_ids": ["987654"], "dlink": True},
    ]
    assert share_ctx["files"]["123456"]["transfer_dir"] == "/FreedeckTmp"
    assert share_ctx["files"]["123456"]["transfer_fs_id"] == "987654"


def test_fetch_baidu_openapi_download_url_falls_back_to_web_transfer_when_official_transfer_fails(monkeypatch) -> None:
    module = _load_module()
    # Folder discovery is a separate API, outside this transfer mock.
    async def existing_dir(**kwargs):
        return True
    monkeypatch.setattr(module, "_openapi_dir_exists", existing_dir)
    request_calls = []
    legacy_calls = []

    async def _fake_request_json(method: str, url: str, *, params=None, data=None, headers=None):
        request_calls.append(
            {
                "method": method,
                "url": url,
                "params": dict(params or {}),
                "data": dict(data or {}),
            }
        )
        return {
            "errno": 2,
            "errmsg": "open api share transfer disabled",
        }

    async def _fake_legacy_fetch(cookie: str, ctx: dict, file_id: str) -> str:
        legacy_calls.append({"cookie": cookie, "file_id": file_id})
        assert cookie == "BDUSS=demo-cookie"
        assert file_id == "123456"
        ctx["_transfer_cache"] = {"123456": 987654}
        ctx["_transfer_cache_meta"] = {
            "123456": {
                "to_fs_id": 987654,
                "to_path": "/FreedeckTmp/DemoGame.7z",
            }
        }
        return "https://issuecdn.baidupcs.com/file/demo-web-fallback"

    monkeypatch.setattr(module, "_request_json", _fake_request_json)
    monkeypatch.setattr(module, "fetch_baidu_download_url", _fake_legacy_fetch)

    share_ctx = {
        "provider": "baidu_openapi",
        "share_source": "public_share_url",
        "share_url": "https://pan.baidu.com/s/1demoShare?pwd=6666",
        "share_id": "6255541619",
        "uk": "2175769893",
        "sekey": "demo-sekey",
        "files": {
            "123456": {
                "file_id": "123456",
                "name": "DemoGame.7z",
                "size": 13579,
                "is_folder": False,
            }
        },
    }

    direct_url = asyncio.run(
        module.fetch_baidu_openapi_download_url(
            access_token="access-token",
            share_ctx=share_ctx,
            file_id="123456",
            web_cookie="BDUSS=demo-cookie",
        )
    )

    assert direct_url == "https://issuecdn.baidupcs.com/file/demo-web-fallback"
    assert len(request_calls) >= 1
    assert legacy_calls == [{"cookie": "BDUSS=demo-cookie", "file_id": "123456"}]
    assert share_ctx["files"]["123456"]["transfer_fs_id"] == "987654"
    assert share_ctx["files"]["123456"]["transfer_path"] == "/FreedeckTmp/DemoGame.7z"
    assert share_ctx["files"]["123456"]["transfer_dir"] == "/FreedeckTmp"


def test_fetch_baidu_openapi_download_url_reports_stale_web_cookie_on_legacy_fallback(monkeypatch) -> None:
    module = _load_module()
    # Folder discovery is a separate API, outside this transfer mock.
    async def existing_dir(**kwargs):
        return True
    monkeypatch.setattr(module, "_openapi_dir_exists", existing_dir)

    async def _fake_request_json(method: str, url: str, *, params=None, data=None, headers=None):
        return {
            "errno": 2,
            "errmsg": "open api share transfer disabled",
        }

    async def _fake_legacy_fetch(cookie: str, ctx: dict, file_id: str) -> str:
        raise module.BaiduApiError(
            "获取百度网盘参数失败：unknown（errno=-6）",
            diagnostics={
                "stage": "gettemplatevariable",
                "payload": {"errno": -6},
            },
        )

    monkeypatch.setattr(module, "_request_json", _fake_request_json)
    monkeypatch.setattr(module, "fetch_baidu_download_url", _fake_legacy_fetch)

    share_ctx = {
        "provider": "baidu_openapi",
        "share_source": "public_share_url",
        "share_url": "https://pan.baidu.com/s/1demoShare?pwd=6666",
        "share_id": "6255541619",
        "uk": "2175769893",
        "sekey": "demo-sekey",
        "files": {
            "123456": {
                "file_id": "123456",
                "name": "DemoGame.7z",
                "size": 13579,
                "is_folder": False,
            }
        },
    }

    try:
        asyncio.run(
            module.fetch_baidu_openapi_download_url(
                access_token="access-token",
                share_ctx=share_ctx,
                file_id="123456",
                web_cookie="BDUSS=demo-cookie",
            )
        )
    except module.BaiduOpenApiError as exc:
        assert str(exc) == "百度网页登录态已失效，请重新登录百度网盘网页版"
        assert exc.diagnostics["phase"] == "legacy_web_fallback"
    else:
        raise AssertionError("expected BaiduOpenApiError")
