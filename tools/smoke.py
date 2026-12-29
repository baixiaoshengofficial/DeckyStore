"""Run from an unpacked build with a disposable HOME and a non-root account."""
import asyncio
import logging
import os
from pathlib import Path
import sys
import types
import zipfile

from aiohttp import web


async def transfer(plugin, home):
    data = b"DeckyStore fixture" * 32768
    source = home / "fixture.zip"
    with zipfile.ZipFile(source, "w") as archive:
        archive.writestr("folder/game.txt", data)
        archive.writestr("notes.txt", "test")

    async def serve(request):
        return web.FileResponse(source)

    server = web.Application()
    server.router.add_get("/fixture.zip", serve)
    runner = web.AppRunner(server)
    await runner.setup()
    try:
        await web.TCPSite(runner, "127.0.0.1", 0).start()
        url = f"http://127.0.0.1:{runner.addresses[0][1]}/fixture.zip"
        target = home / "download.zip"
        # Pause a real job before it starts, reload the daemon, recover from both files.
        from task_journal import TaskJournal, reconcile
        from download_engine import DownloadEngine
        engine=plugin._engine
        gid=await engine.rpc.call("aria2.addUri",[[url],{"pause":"true","out":target.name,"dir":str(home)}])
        task=dict(task_id="reload",gids=[gid],file_path=str(target),file_names=[target.name],status="paused")
        journal=TaskJournal(home)
        journal.save({"reload":task})
        await engine.rpc.call("aria2.saveSession")
        await asyncio.to_thread(engine.stop)
        await engine.start()
        recovered=journal.load()["reload"]
        await reconcile(recovered,engine.rpc)
        assert (await engine.rpc.tell_status(gid))["status"]=="paused"
        await engine.rpc.resume(gid)
        print("aria2 session recovery passed")
        for _ in range(100):
            item = await plugin._engine.rpc.tell_status(gid)
            assert item["status"] != "error", item.get("errorMessage")
            if item["status"] == "complete":
                break
            await asyncio.sleep(.1)
        assert target.read_bytes() == source.read_bytes()
        listing = await plugin.extract_list({"archive_path": str(target)})
        assert len(listing["data"]["entries"]) == 2, listing
        result = await plugin.extract_start({"archive_path":str(target), "output_dir":str(home / "game")})
        assert result["status"] == "success", result
        for _ in range(100):
            result = await plugin.extract_poll({"task_id":result["data"]["task_id"]})
            assert result["data"].get("state") != "failed", result
            if result["data"].get("state") == "complete":
                break
            await asyncio.sleep(.1)
        assert result["data"]["state"] == "complete"
        assert (home / "game/folder/game.txt").read_bytes() == data
        # Exercise the actual install path without launching a game or contacting Steam.
        from unittest.mock import AsyncMock
        plugin._auto_import_after_extract=AsyncMock()
        task.update(status="complete",game_id="fixture",platform="pc",install_root=str(home/"test-root"))
        plugin._downloads["reload"]=task
        await plugin._auto_extract("reload",task)
        await asyncio.sleep(.01)
        assert task.get("extract_status")=="complete",task
        output=Path(task["extract_output"])
        assert (output/"folder/game.txt").read_bytes()==data
        original=output/"notes.txt"
        original.write_text("KEEP")
        try:
            await plugin._auto_extract("reload",task)
            raise AssertionError("existing folder was accepted")
        except ValueError:
            assert original.read_text()=="KEEP"
        task.update(game_id="bad",file_names=["bad.zip"],file_path=str(home/"bad.zip"))
        (home/"bad.zip").write_bytes(b"corrupt")
        await plugin._auto_extract("reload",task)
        assert task["extract_status"]=="failed" and list(output.parent.iterdir())==[output]
        plugin._downloads.clear()
        print("Staged install, collision protection and corrupt archive cleanup passed")
        print("Loopback aria2 download and Rust/7zz extraction passed")
    finally:
        await runner.cleanup()


async def run():
    from main import Plugin
    plugin = Plugin()
    from deckystore_native import Library
    assert isinstance(plugin._library, Library)
    try:
        await plugin._main()
        await plugin._engine_job
        assert plugin._ok and plugin._http_ok and plugin._engine.ready
        await plugin._engine.rpc.configure(2,5)
        options = await plugin._engine.rpc.call("aria2.getGlobalOption")
        assert int(options["max-concurrent-downloads"])==2 and int(options["max-overall-download-limit"])==5*1024**2
        await plugin._engine.rpc.configure(3,0)
        print("Live aria2 scheduling passed")
        for name, args in [
            ("get_shelf_games", [{}]), ("get_platform_games", [{"platform":"pc"}]),
            ("classic_list_tianyi_catalog", [{"page_size":12}]),
            ("classic_get_tianyi_catalog_version", []),
            ("classic_check_plugin_release_update", []),
            ("classic_get_tianyi_panel_state", [{}]),
            ("classic_get_tianyi_library_url", []),
        ]:
            result = await getattr(plugin, name)(*args)
            assert result["status"] == "success", (name, result.get("message"))
            total = (result.get("data") or {}).get("total")
            if name in {"get_shelf_games","get_platform_games","classic_list_tianyi_catalog"}:
                assert total > 0
            print(name, "passed", total or "")
        page_ids = set()
        for number in (1, 2, 3):
            result = await plugin.list_catalog(dict(source="all", page=number, page_size=50, platform="pc"))
            assert result["status"] == "success", result.get("message")
            items = result["data"]["items"]
            assert len(items) == 50 and all(x["platform"] == "pc" and x["origin"] for x in items)
            keys = {(x["game_id"], x["file_name"]) for x in items}
            assert not page_ids.intersection(keys)
            page_ids.update(keys)
        print("Three library pages and category metadata passed")
        small = await plugin.list_catalog(dict(source="官方", max_bytes=1024**3, page_size=100))
        assert small["status"] == "success" and small["data"]["total"] > 0
        assert all(0 < item["size_bytes"] <= 1024**3 and item["size_text"]
                   for item in small["data"]["items"])
        print("Size filter passed", small["data"]["total"])
        await transfer(plugin, Path.home())
    finally:
        await plugin._unload()


if __name__ == "__main__":
    home = Path.home()
    if os.getuid() == 0 or not home.is_dir() or any(home.iterdir()):
        raise SystemExit("Use a non-root account and an empty disposable HOME")
    os.environ.update(DECKY_USER_HOME=str(home), DECKYSTORE_CATALOG_URL="", DECKYSTORE_UPDATE_URL="")
    root = Path.cwd()
    sys.path[:0] = [str(root), str(root / "py_modules")]
    sys.modules["decky"] = types.SimpleNamespace(
        DECKY_PLUGIN_DIR=str(root), DECKY_PLUGIN_SETTINGS_DIR=str(home / "settings"),
        logger=logging.getLogger("DeckyStore.test"),
    )
    from classic import runtime_user
    runtime_user._RUNTIME_USER_CACHE = dict(uid=os.getuid(), gid=os.getgid(), name="deck", home=str(home))

    def local_only(event, args):
        if event == "socket.connect" and isinstance(args[1], tuple) and args[1][0] not in ("127.0.0.1", "::1"):
            raise OSError("Only loopback allowed in smoke test")
        if event == "socket.getaddrinfo" and args[0] not in ("localhost", "127.0.0.1", "::1", None):
            raise OSError("DNS disabled in smoke test")

    sys.addaudithook(local_only)
    asyncio.run(run())
