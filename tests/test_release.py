from pathlib import Path
from unittest.mock import AsyncMock
from types import SimpleNamespace
import hashlib
import ssl
import asyncio

import pytest

import main
import cloud_save
import installed_games
import personal_library
from cloud._utils import steamos_ssl_context
from save_safety import restore_files, save_target
from task_journal import TaskJournal, reconcile
from install_storage import destination, publish, stage


def test_certificate_verification_enabled():
    for factory in (steamos_ssl_context,cloud_save._ssl_context):
        ctx=factory()
        assert ctx.verify_mode==ssl.CERT_REQUIRED and ctx.check_hostname


def test_journal_excludes_tokens_and_finished_tasks(tmp_path):
    journal=TaskJournal(tmp_path)
    journal.save({"one":dict(task_id="one",gids=["a"],archive_password="SECRET",url="SECRET",
                             extract_status="running",status="complete",error="SECRET"),
                  "two":dict(task_id="two",import_status="complete")})
    assert "SECRET" not in journal.path.read_text() and not journal.path.stat().st_mode & 0o077
    restored=journal.load()
    assert set(restored)=={"one"} and restored["one"]["extract_status"]=="failed"


@pytest.mark.asyncio
async def test_recovery_rejects_mismatched_download(tmp_path):
    rpc=SimpleNamespace(tell_status=AsyncMock(return_value={"status":"active","files":[{"path":str(tmp_path/"other")}]}))
    with pytest.raises(ValueError):
        await reconcile(dict(status="downloading",file_path=str(tmp_path/"x"),gids=["a"],file_names=["x"]),rpc)


def test_stage_preserves_existing_directory(tmp_path):
    a=destination(tmp_path,"a","demo",False)
    b=destination(tmp_path,"b","demo",False)
    assert a != b
    folder=stage(a)
    a.mkdir()
    (a/"keep").write_text("original")
    with pytest.raises(ValueError):
        publish(folder,a)
    assert (a/"keep").read_text()=="original"


@pytest.mark.asyncio
async def test_failed_validation_preserves_original_files(tmp_path):
    live=tmp_path/"live"
    live.mkdir()
    ops=[]
    for name in ("one","two"):
        path=live/name
        path.write_text("before")
        ops.append((path,name,hashlib.md5(b"after").hexdigest()))
    async def download(name,path):
        Path(path).write_text("after" if name=="one" else "wrong")
    with pytest.raises(ValueError):
        await restore_files(ops,download,cloud_save._md5_file,tmp_path)
    assert [file.read_text() for file in live.iterdir()]==["before","before"]
    await restore_files(ops[:1],download,cloud_save._md5_file,tmp_path)
    assert (live/"one").read_text()=="after"
    assert next((tmp_path/"save_backups").rglob("0-one")).read_text()=="before"


def test_reject_outside_save_target(tmp_path):
    root=tmp_path/"save"
    root.mkdir()
    (root/"link").symlink_to(tmp_path)
    for name in ("../game","/tmp/game","link/other","..\\test"):
        with pytest.raises(ValueError):
            save_target([str(root)],name)


@pytest.mark.asyncio
async def test_conflict_blocks_sync_until_resolved(tmp_path,monkeypatch):
    monkeypatch.setenv("DECKY_USER_HOME",str(tmp_path))
    plugin=main.Plugin()
    plugin._ok=True
    plugin._session_mgr=plugin._tianyi=None
    monkeypatch.setattr(plugin,"_auto_sync_enabled",lambda:True)
    installed_games.add_installed_game(dict(game_id="demo",steam_appid=999,install_dir=str(tmp_path)))
    cloud_save.LocalIndex().mark_confirm("demo","conflict")
    assert (await plugin.cloud_save_sync_on_exit({"appid":999}))["data"]["status"]=="need_confirm"
    assert (await plugin.cloud_save_sync_on_launch({"appid":999}))["data"]["status"]=="need_confirm"
    monkeypatch.setattr(cloud_save.CloudSyncEngine,"download_game",AsyncMock(return_value={"status":"error"}))
    assert (await plugin.cloud_save_resolve_conflict(dict(game_id="demo",choice="use_cloud")))["status"]=="error"
    assert cloud_save.LocalIndex().get_confirm("demo")
    assert (await plugin.cloud_save_resolve_conflict(dict(game_id="demo",choice="keep_local")))["status"]=="success"
    assert not cloud_save.LocalIndex().get_confirm("demo") and cloud_save.LocalIndex().is_pending("demo")


@pytest.mark.asyncio
async def test_cache_keeps_pages_stable_and_prioritizes_title():
    plugin=main.Plugin()
    plugin._catalog_items=[dict(game_id="1",title="Other",categories="枪战射击",file_name="demo.zip"),
                           dict(game_id="2",title="Demo",categories="枪战射击")]
    args=dict(query="demo",genre="射击游戏",page_size=1)
    first=await plugin.list_catalog(args)
    assert first["data"]["items"][0]["game_id"]=="2"
    plugin._catalog_items=[]
    assert (await plugin.list_catalog(dict(args,page=2)))["data"]["items"][0]["game_id"]=="1"
    assert (await plugin.list_catalog(args))["data"]["total"]==0


@pytest.mark.asyncio
async def test_cancelled_scan_preserves_previous_index(monkeypatch):
    plugin=main.Plugin()
    key=personal_library.session_key("a")
    plugin._personal["百度"]=(key,{"old":{}})
    monkeypatch.setattr(personal_library,"credentials",AsyncMock(return_value="a"))
    started=asyncio.Event()
    async def scan(*args):
        started.set()
        await asyncio.sleep(10)
    monkeypatch.setattr(personal_library,"scan",scan)
    request={"provider":"百度"}
    job=asyncio.create_task(plugin.scan_personal(request))
    await started.wait()
    await plugin.scan_progress(dict(request,cancel=True))
    assert (await job)["status"]=="error"
    assert plugin._personal["百度"][1]=={"old":{}}


@pytest.mark.asyncio
async def test_delete_is_limited_to_completed_install(tmp_path):
    plugin=main.Plugin()
    file=tmp_path/"notes.zip"
    file.write_bytes(b"keep")
    assert (await plugin.delete_archive({"file_path":str(file)}))["status"]=="error"
    assert file.read_bytes()==b"keep"


@pytest.mark.asyncio
async def test_live_import_recorded_after_client_ack(tmp_path,monkeypatch):
    monkeypatch.setenv("DECKY_USER_HOME",str(tmp_path))
    plugin=main.Plugin()
    plugin._journal=TaskJournal(tmp_path)
    plugin._downloads["live"]=dict(task_id="live",game_id="demo",game_title="Demo",platform="pc",
        file_name="Demo.zip",steam_exe=str(tmp_path/"game.exe"),status="complete",
        extract_output=str(tmp_path),extract_status="complete",import_status="need_shortcut")
    monkeypatch.setattr(main,"_find_steam_userdata_dir",lambda:str(tmp_path))
    monkeypatch.setattr(main,"_set_shortcut_compat_tool",lambda *a:dict(ok=True))
    monkeypatch.setattr(plugin,"_load_settings_dict",lambda:{})
    monkeypatch.setattr(plugin,"_fetch_and_apply_covers_async",AsyncMock())
    monkeypatch.setattr(plugin,"_post_install_cloud_restore",AsyncMock())
    assert (await plugin.import_applied({"task_id":"live"}))["status"]=="error"
    assert (await plugin.steam_finish_import(dict(task_id="live",appid=10)))["status"]=="error"
    assert (await plugin.steam_finish_import(dict(task_id="live",appid=0x80000111)))["status"]=="success"
    assert not installed_games.load_installed_games()
    assert (await plugin.import_applied({"task_id":"live"}))["status"]=="success"
    await asyncio.sleep(0)
    assert installed_games.find_by_game_id("demo")["steam_appid"]==0x80000111
    assert not plugin._journal.load()


@pytest.mark.asyncio
async def test_save_automatic_toggle_and_duplicate_events(tmp_path,monkeypatch):
    plugin=main.Plugin()
    monkeypatch.setattr(plugin,"_load_settings_dict",lambda:{})
    callback=AsyncMock(return_value=main._ok({"status":"ok"}))
    assert (await plugin._sync_event({"appid":1},"exit",callback))["data"]["status"]=="disabled"
    monkeypatch.setattr(plugin,"_auto_sync_enabled",lambda:True)
    await plugin._sync_event({"appid":1},"exit",callback)
    assert (await plugin._sync_event({"appid":1},"exit",callback))["data"]["status"]=="duplicate"
    callback.assert_awaited_once()
