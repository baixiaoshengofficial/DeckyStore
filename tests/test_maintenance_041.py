import asyncio
from pathlib import Path
import threading

import pytest

import main
import game_maintenance as gm
import personal_library as drive
import installed_games as games
from task_journal import atomic_json


@pytest.fixture
def library(tmp_path,monkeypatch):
    monkeypatch.setenv("DECKY_USER_HOME",str(tmp_path))
    gid="personal_"+"1"*24
    src=tmp_path/"games"/gid
    src.mkdir(parents=True)
    (src/"game.rom").write_bytes(b"old")
    dest=tmp_path/"disk"
    dest.mkdir()
    games.save_installed_games([dict(game_id=gid,install_dir=str(src),platform="gba",steam_appid=23,title="Demo")])
    return gid,src,dest


@pytest.mark.asyncio
async def test_offline_undo_keeps_both_versions(library,tmp_path):
    gid,src,dest=library
    gm.perform(gid,"move",dest,tmp_path,src.parent)
    (src/"game.rom").write_bytes(b"new")
    offline=dest.with_name("unmounted")
    dest.rename(offline)
    rows=games.validate_games(games.load_installed_games())
    assert rows[0]["offline"]
    assert (await games.handle_uninstall_game(gid,install_root=str(src.parent)))["status"]=="error"
    gm.perform(gid,"undo","",tmp_path,src.parent)
    assert (src/"game.rom").read_bytes()==b"old" and not src.is_symlink()
    assert (offline/gid/"game.rom").read_bytes()==b"new"
    assert not games.find_by_game_id(gid)["moved_to"]


@pytest.mark.parametrize("switched",[True,False])
def test_interrupt_during_exchange(library,tmp_path,switched):
    gid,src,dest=library
    backup=src.with_name(".deckystore-previous-"+"f"*32)
    target=dest/gid
    backup.symlink_to(target)
    journal=tmp_path/"move_switch.json"
    atomic_json(journal,dict(game_id=gid,src=str(src),backup=str(backup),target=str(target)))
    if switched:
        gm.exchange(src,backup)
    gm.recover_switch(tmp_path)
    assert not journal.exists()
    assert bool(games.find_by_game_id(gid).get("moved_to"))==switched
    assert ((backup if switched else src)/"game.rom").read_bytes()==b"old"


@pytest.mark.asyncio
async def test_background_cancel(library,tmp_path,monkeypatch):
    gid,src,dest=library
    plugin=main.Plugin()
    plugin._install_base=lambda:str(src.parent)
    started=threading.Event()
    release=threading.Event()
    copy=gm.copy_verified
    def pause(*args):
        started.set()
        release.wait(5)
        copy(*args)
    monkeypatch.setattr(gm,"copy_verified",pause)
    opts=dict(game_id=gid,action="move",folder=str(dest))
    task=await plugin.game_tools(opts)
    assert task["data"]["transfer"]["running"]
    assert await asyncio.to_thread(started.wait,2)
    assert (await plugin.game_tools(opts))["status"]=="error"
    assert (await plugin.uninstall_game({"game_id":gid}))["status"]=="error"
    await plugin.game_tools(dict(opts,action="cancel"))
    release.set()
    await plugin._transfer_task
    status=(await plugin.game_tools({"action":"status"}))["data"]["transfer"]
    assert not status["running"] and not status["success"]
    assert not src.is_symlink() and (src/"game.rom").read_bytes()==b"old"
    assert not list(dest.iterdir())


@pytest.mark.asyncio
async def test_background_progress(library):
    gid,src,dest=library
    plugin=main.Plugin()
    plugin._install_base=lambda:str(src.parent)
    await plugin.game_tools(dict(game_id=gid,action="move",folder=str(dest)))
    await plugin._transfer_task
    state=plugin._transfer.snapshot()
    assert state["done"]==state["total"]==6 and state["success"]
    assert not state["cancellable"] and src.is_symlink()


@pytest.mark.asyncio
async def test_offline_records_survive_repairs(library,tmp_path,monkeypatch):
    gid,src,dest=library
    games.save_installed_games(games.load_installed_games()+[
        dict(game_id="unmounted",install_dir=str(tmp_path/"missing"),platform="pc")])
    def repair(rows):
        games.save_installed_games(rows)
        return rows
    monkeypatch.setattr(games,"_repair_missing_appids",repair)
    result=await games.handle_list_installed_games(None,None)
    assert len(result["data"]["games"])==1
    assert games.find_by_game_id("unmounted")


@pytest.mark.asyncio
async def test_cloud_workers_are_bounded_and_ordered(monkeypatch):
    active=peak=0
    clients=set()
    async def listing(auth,parent,page,client):
        nonlocal active,peak
        clients.add(client)
        if parent=="-11":
            return [(str(n),str(n),True,0) for n in range(8)]
        active+=1
        peak=max(active,peak)
        await asyncio.sleep(.001*(8-int(parent)))
        active-=1
        return [(parent,parent+".zip",False,1)]
    monkeypatch.setattr(drive,"tianyi_page",listing)
    items=await drive.scan("天翼",None,"/")
    assert peak==3 and len(clients)==1 and next(iter(clients)).closed
    assert [g["title"] for g in items.values()]==list(map(str,range(8)))


@pytest.mark.asyncio
async def test_cloud_worker_error_cancels_siblings(monkeypatch):
    ended=[]
    async def read(provider,auth,parent,client):
        if parent=="/":
            return [(str(n),str(n),True,0) for n in range(3)]
        try:
            await asyncio.sleep(0)
            if parent=="1":
                raise ValueError("offline")
            await asyncio.sleep(10)
        finally:
            ended.append(parent)
    monkeypatch.setattr(drive,"read_dir",read)
    with pytest.raises(ValueError,match="offline"):
        await asyncio.wait_for(drive.scan("百度",None,"/"),1)
    assert sorted(ended)==["0","1","2"]
