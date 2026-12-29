import asyncio
import hashlib
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

import main
import game_maintenance as gm
import installed_games as games
import source_index as sources
from classic.updates import github_release, REPO, rollback, install
from download_engine import Aria2Rpc
from save_safety import history, restore_files, restore_history
from tianyi_http import CoverCache, TianyiHttpRoutes, image_type, trim_covers


def test_cache_budget_and_formats(tmp_path):
    small=CoverCache(max_bytes=8)
    small.set("a",b"1234","jpeg")
    small.set("a",b"12","jpeg")
    small.set("b",b"123456","jpeg")
    assert small.stats()==dict(items=2,bytes=8)
    small.set("c",b"123456789","png")
    assert small.get("c") is None
    assert image_type(b"\xff\xd8\xffx")=="image/jpeg"
    assert not image_type(b"<html>")
    folder=tmp_path/"aa"
    folder.mkdir()
    (folder/("a"*32)).write_bytes(b"abcdef")
    (folder/"keep").touch()
    assert trim_covers(tmp_path,0)==0 and (folder/"keep").exists()


@pytest.mark.asyncio
async def test_one_fetch_even_if_first_waiter_cancelled():
    routes=TianyiHttpRoutes(None)
    gate=asyncio.Event()
    async def fetch(url):
        await gate.wait()
        return b"data","image/png"
    routes._fetch_cover=AsyncMock(side_effect=fetch)
    request=SimpleNamespace(query={"url":"https://example.org/a"})
    first,second=[asyncio.create_task(routes._handle_cover_proxy(request)) for _ in range(2)]
    await asyncio.sleep(0)
    first.cancel()
    gate.set()
    await asyncio.gather(first,return_exceptions=True)
    assert (await second).body==b"data"
    routes._fetch_cover.assert_awaited_once()


def test_index_is_private_and_scoped(tmp_path):
    key=b"session"
    first={"A":dict(title="A",url="private link",cookie="secret"),"B":dict(title="B")}
    sources.sync_index(tmp_path,"百度",key,"/Games",first)
    assert sources.sync_index(tmp_path,"百度",key,"/Games")=={"A":{"title":"A"},"B":{"title":"B"}}
    db=sources.index_path(tmp_path,"百度")
    assert db.stat().st_mode & 0o777 == 0o600 and b"private link" not in db.read_bytes()
    with pytest.raises(ValueError):
        sources.sync_index(tmp_path,"百度",b"other","/Games")
    sources.sync_index(tmp_path,"百度",key,"/Games",{"B":{"title":"New"}})
    assert sources.sync_index(tmp_path,"百度",key,"/Games")=={"B":{"title":"New"}}


@pytest.mark.asyncio
async def test_local_scan_install_and_cleanup_guard(tmp_path):
    plugin=main.Plugin()
    source=tmp_path/"gba"
    source.mkdir()
    (source/"demo.gba").write_bytes(b"test")
    (source/"link.gba").symlink_to(source/"demo.gba")
    result=await plugin.scan_personal(dict(provider="本地/NAS",path=str(source)))
    assert result["data"]["count"]==1
    item=next(iter(plugin._personal["本地/NAS"][1].values()))
    plugin._install_base=lambda:str(tmp_path/"out")
    plugin._auto_import_after_extract=AsyncMock()
    result=await plugin.install_personal({"game_id":item["game_id"]})
    assert result["status"]=="success"
    await asyncio.gather(*plugin._install_jobs)
    assert (tmp_path/"out"/item["game_id"]/"demo.gba").read_bytes()==b"test"
    task=plugin._downloads[result["data"]["task_id"]]
    zipfile=source/"keep.zip"
    zipfile.touch()
    task.update(import_status="complete",file_path=str(zipfile))
    assert (await plugin.delete_archive(str(zipfile)))["status"]=="error"
    assert zipfile.exists()


def test_dav_direct_children_only():
    rows=sources.dav_list("https://example.org/Games/",b"""<multistatus xmlns="DAV:">
      <response><href>/Games/</href></response>
      <response><href>/Games/A%20B.zip</href><prop><getcontentlength>25</getcontentlength></prop></response>
      <response><href>https://other.invalid/Games/B.zip</href></response>
      <response><href>/Games/%2e%2e/foo.zip</href></response>
      </multistatus>""")
    assert rows==[("https://example.org/Games/A%20B.zip","A B.zip",False,25)]


@pytest.mark.asyncio
async def test_queue_limits_and_order():
    rpc=Aria2Rpc("","")
    rpc.call=AsyncMock()
    rpc.tell_status=AsyncMock(side_effect=[{"status":"waiting"},{"status":"active"},{"status":"waiting"}])
    await rpc.configure(2,5)
    assert rpc.call.await_args.args[1][0]["max-overall-download-limit"]=="5242880"
    assert await rpc.promote(["a","b","c"])==2
    assert [c.args[1][0] for c in rpc.call.await_args_list if c.args[0]=="aria2.changePosition"]==["c","a"]


@pytest.fixture
def library(tmp_path,monkeypatch):
    monkeypatch.setenv("DECKY_USER_HOME",str(tmp_path))
    gid="personal_"+"1"*24
    folder=tmp_path/"games"/gid
    folder.mkdir(parents=True)
    (folder/"demo.exe").write_bytes(b"old")
    games.save_installed_games([dict(game_id=gid,install_dir=str(folder),version="1.0")])
    return gid,folder


@pytest.mark.asyncio
async def test_migration_cleanup_and_uninstall(library,tmp_path):
    gid,folder=library
    target=tmp_path/"next"
    target.mkdir()
    gm.perform(gid,"move",target,tmp_path,folder.parent)
    assert folder.is_symlink() and (folder/"demo.exe").read_bytes()==b"old"
    backup=Path(games.find_by_game_id(gid)["previous_dir"])
    (backup/"unique").touch()
    with pytest.raises(ValueError):
        gm.perform(gid,"clean","",tmp_path,folder.parent)
    assert (backup/"unique").exists()
    (backup/"unique").unlink()
    gm.perform(gid,"clean","",tmp_path,folder.parent)
    assert not backup.exists()
    assert (await games.handle_uninstall_game(gid,install_root=str(folder.parent)))["status"]=="success"
    assert not folder.is_symlink() and not (target/gid).exists()


def test_patch_hash_and_version(library,tmp_path):
    gid,folder=library
    dest=tmp_path/"patch"
    dest.mkdir()
    update=dest/"demo.exe"
    update.write_bytes(b"new")
    manifest=dict(game_id=gid,files={"demo.exe":{"before":gm.digest(folder/"demo.exe"),"after":gm.digest(update)}})
    manifest.update({"from":"1.0","to":"1.2"})
    (dest/"deckystore-patch.json").write_text(json.dumps(manifest))
    update.write_bytes(b"wrong")
    with pytest.raises(ValueError):
        gm.perform(gid,"patch",dest,tmp_path,folder.parent)
    assert (folder/"demo.exe").read_bytes()==b"old"
    update.write_bytes(b"new")
    gm.perform(gid,"patch",dest,tmp_path,folder.parent)
    assert (folder/"demo.exe").read_bytes()==b"new"
    assert games.find_by_game_id(gid)["version"]=="1.2"
    assert next((tmp_path/"patch_backups").glob("*/demo.exe")).read_bytes()==b"old"


@pytest.mark.asyncio
async def test_restore_point(tmp_path):
    from cloud_save import _md5_file
    live=tmp_path/"save"
    live.write_text("before")
    async def download(_,dst):
        Path(dst).write_text("after")
    await restore_files([(live,"src",hashlib.md5(b"after").hexdigest())],download,_md5_file,tmp_path,"demo")
    item=history(tmp_path,"demo")[0]
    with pytest.raises(ValueError):
        await restore_history(tmp_path,"different",item["id"])
    await restore_history(tmp_path,"demo",item["id"])
    assert live.read_text()=="before" and len(history(tmp_path,"demo"))==2


def test_github_feed():
    name="DeckyStore-0.4.0.zip"
    url=f"https://github.com/{REPO}/releases/download/deckystore-v0.4.0/{name}"
    row=dict(tag_name="deckystore-v0.4.0",assets=[dict(name=name,browser_download_url=url,digest="sha256:"+"a"*64)])
    assert github_release([row])["url"]==url
    row["assets"][0]["browser_download_url"]="https://example.com/other"
    with pytest.raises(ValueError):
        github_release([row])


def test_migration_record_failure_rolls_back(library,tmp_path,monkeypatch):
    gid,folder=library
    target=tmp_path/"disk"
    target.mkdir()
    def fail(*args,**kwargs):
        raise OSError("permission")
    monkeypatch.setattr(gm,"update_record",fail)
    with pytest.raises(OSError):
        gm.perform(gid,"move",target,tmp_path,folder.parent)
    assert folder.is_dir() and not folder.is_symlink()
    assert (folder/"demo.exe").read_bytes()==b"old"


def test_patch_builder_round_trip(library,tmp_path):
    from tools.make_patch import build
    gid,folder=library
    new=tmp_path/"new"
    new.mkdir()
    for path in (folder,new):
        (path/"keep").write_text("unchanged")
    (new/"demo.exe").write_text("update")
    dest=tmp_path/"incremental"
    assert build(folder,new,dest,gid,"1.0","2.0")==1
    assert not (dest/"keep").exists()
    gm.perform(gid,"patch",dest,tmp_path,folder.parent)
    assert (folder/"demo.exe").read_text()=="update"


@pytest.mark.asyncio
async def test_reuse_known_file(monkeypatch):
    import personal_library as drive
    monkeypatch.setattr(drive,"read_dir",AsyncMock(return_value=[("key","Test.gba",False,1)]))
    rows=await drive.scan("百度","session","/")
    progress={}
    updated=await drive.scan("百度","session","/",progress,rows)
    assert updated==rows and progress["reused"]==1


@pytest.mark.asyncio
async def test_renew_changed_entry_preserves_old_task(tmp_path):
    plugin=main.Plugin()
    plugin._engine=SimpleNamespace(ready=True,rpc=AsyncMock())
    plugin._catalog_items=[dict(game_id="1",file_name="old.zip",size_bytes=101,down_url="url")]
    plugin._downloads["a"]=dict(game_id="1",gids=["a"],file_name="old.zip",file_names=["old.zip"],
                                file_size=100,status="failed",file_path=str(tmp_path/"old.zip"))
    assert (await plugin.renew_download({"task_id":"a"}))["status"]=="error"
    plugin._engine.rpc.remove.assert_not_awaited()
    assert "a" in plugin._downloads
