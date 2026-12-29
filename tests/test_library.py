import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

import main
import live_steam
import personal_library as drive
from classic import steam_shortcuts, baidu_openapi_client


@pytest.mark.asyncio
async def test_search_across_pages_and_sources():
    plugin = main.Plugin()
    plugin._catalog_items = [dict(game_id=str(i), platform="ns", title="Game "+chr(0x4e00+i),
                                  categories="动作冒险", file_name=f"demo-{i}.zip") for i in range(125)]
    plugin._personal["百度"] = ("key", {"user":dict(game_id="user", title="Demo", remote_id="secret", platform="pc")})
    catalog = SimpleNamespace(entries=[dict(game_id="old", title="DEMO", platform="gba")])
    classic = SimpleNamespace(catalog=catalog, gba_catalog=catalog, ps1_catalog=catalog)
    plugin._classic.service = AsyncMock(return_value=SimpleNamespace(_get_tianyi_service=lambda: classic))
    results = []
    for page in [1,2,3]:
        r = await plugin.list_catalog(dict(source="all", query="ＤｅＭＯ", page_size=50, page=page))
        assert r["status"] == "success"
        assert r["data"]["has_more"] == (page < 3)
        results += r["data"]["items"]
    assert len({g["game_id"] for g in results}) == 127
    assert {g["origin"] for g in results} == {"官方","我的云盘","多网盘"}
    assert "secret" not in repr(results)
    r = await plugin.list_catalog(dict(platform="switch", genre="动作冒险", query="demo-123"))
    assert r["data"]["items"][0]["platform"] == "switch"
    assert r["data"]["items"][0]["genre"] == "动作冒险"


@pytest.mark.asyncio
async def test_pool_cache_and_failure():
    plugin = main.Plugin()
    service = SimpleNamespace(_load_resource_pool_catalog=AsyncMock(return_value={
        "entries":[dict(game_id="pool1",title="Demo",platform="psp")], "stale":True}))
    plugin._classic.service = AsyncMock(return_value=SimpleNamespace(_get_tianyi_service=lambda:service))
    result = await plugin.list_catalog(dict(source="资源池", query="demo"))
    assert result["data"]["items"][0]["origin"] == "资源池" and result["data"]["warning"]
    service._load_resource_pool_catalog.side_effect = TimeoutError()
    assert (await plugin.list_catalog(dict(source="资源池")))["status"] == "error"


@pytest.mark.asyncio
async def test_scan_paged_nested_and_install(monkeypatch, tmp_path):
    plugin = main.Plugin()
    async def files(*,access_token,path,start):
        if path=="/":
            return [{"server_filename":"Games","isdir":1,"path":"/Games"}]
        if path=="/Games" and not start:
            return [dict(server_filename="notes.txt",fs_id=i,isdir=0) for i in range(1000)]
        if path=="/Games":
            return [dict(server_filename="PS2",isdir=1,path="/Games/PS2")]
        assert path=="/Games/PS2"
        return [dict(server_filename=name,fs_id=i,isdir=0,size=32) for i,name in enumerate(
            ["Demo.iso","../bad.zip","readme.txt","Demo.part2.rar","test.gba"],1)]
    monkeypatch.setattr(baidu_openapi_client, "_list_baidu_openapi_dir",files)
    monkeypatch.setattr(baidu_openapi_client, "fetch_baidu_openapi_download_url", AsyncMock(return_value="https://example.org/secret"))
    monkeypatch.setattr(drive, "credentials", AsyncMock(return_value="session"))
    result = await plugin.scan_personal(dict(provider="百度",path="/Games"))
    assert result["data"]["count"] == 2
    games = (await plugin.list_catalog(dict(source="我的云盘")))["data"]["items"]
    assert [g["platform"] for g in games] == ["ps2","gba"]
    plugin._get_dl_dir = lambda:str(tmp_path)
    plugin._engine = SimpleNamespace(ready=True,rpc=SimpleNamespace(add_uri=AsyncMock(return_value="gid")))
    req = {"game_id":games[0]["game_id"]}
    result = await plugin.install_personal(req)
    assert result["data"]["file_name"] == "Demo.iso" and "secret" not in repr(result)
    assert plugin._engine.rpc.add_uri.await_args.kwargs["baidu"]
    assert (await plugin.install_personal(req))["status"] == "error"
    monkeypatch.setattr(drive, "credentials", AsyncMock(return_value="changed"))
    assert (await plugin.install_personal(req))["status"] == "error"
    assert not plugin._personal


@pytest.mark.asyncio
async def test_tianyi_folder_and_pagination(monkeypatch):
    async def listing(auth, folder, page, client):
        if folder=="-11":
            return [("42","Games",True,0)]
        assert folder=="42"
        if page==1:
            return [(str(i),f"Game{i}.zip",False,1) for i in range(200)]
        return [("201","Game.nsp",False,1234)]
    monkeypatch.setattr(drive,"tianyi_page",listing)
    index=await drive.scan("天翼","ignored","/Games")
    assert len(index)==201
    assert {g["platform"] for g in index.values()}=={"pc","switch"}


@pytest.mark.asyncio
async def test_hot_import_ack(monkeypatch,tmp_path):
    monkeypatch.setattr(steam_shortcuts.config,"DECKY_SEND_DIR",str(tmp_path))
    monkeypatch.setattr(live_steam,"_records",None)
    exe=tmp_path/"game.exe"
    exe.touch()
    async def emit(name,spec):
        assert name=="deckystore_shortcut" and spec["options"]=="--test"
        assert live_steam.acknowledge(dict(request=spec["request"],appid=0x80000001))
        assert not live_steam.acknowledge(dict(request=spec["request"],appid=0x80000001))
    monkeypatch.setattr(live_steam.decky,"emit",emit,raising=False)
    monkeypatch.setattr(steam_shortcuts,"resolve_tianyi_shortcut_sync",lambda **kw:dict(steam_root=str(tmp_path),user_id="12"))
    monkeypatch.setattr(steam_shortcuts,"_apply_grid_assets",AsyncMock(return_value={"changed":True}))
    r=await steam_shortcuts.add_or_update_tianyi_shortcut(game_id="abc",display_name="Game",exe_path=str(exe),launch_options="--test")
    assert r["ok"] and not r["needs_restart"] and not live_steam._pending
    assert steam_shortcuts._extract_tianyi_token_from_shortcut(dict(appid=r["appid"],Exe=f'"{exe}"'))=="abc"
    assert not list(tmp_path.rglob("shortcuts.vdf"))


@pytest.mark.asyncio
async def test_failed_import_is_not_installed():
    plugin = main.Plugin()
    plugin._downloads["demo"] = {"import_status":"need_shortcut"}
    await plugin.import_applied({"task_id":"demo","error":"not ready"})
    assert plugin._downloads["demo"]["import_status"]=="failed"


@pytest.mark.asyncio
async def test_personal_rom_moves_to_configured_install_root(tmp_path):
    plugin = main.Plugin()
    plugin._install_base=lambda: str(tmp_path/"library")
    plugin._auto_import_after_extract=AsyncMock()
    download=tmp_path/"downloads"
    download.mkdir()
    (download/"Demo.gba").write_bytes(b"fixture")
    task=dict(game_id="personal_123",file_names=["Demo.gba"],personal_dir=str(download),platform="gba")
    await plugin._auto_extract("task",task)
    await asyncio.sleep(0)
    assert (tmp_path/"library"/"personal_123"/"Demo.gba").read_bytes()==b"fixture"
    assert task["file_path"]==task["rom_path"]
    plugin._auto_import_after_extract.assert_awaited_once()
