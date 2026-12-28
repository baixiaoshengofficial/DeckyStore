import asyncio
import hashlib
import json
from pathlib import Path
import re
from types import SimpleNamespace
from unittest.mock import AsyncMock
from zipfile import ZipFile

import pytest

import main
from classic import bridge
from classic.updates import Updates, install
from catalog_source import read_catalog, RefreshQueue


def run(fn):
    return asyncio.run(fn())


def test_all_frontend_calls_have_endpoints():
    for source, prefix in [("classic.tsx", "classic_"), ("api.ts", "")]:
        text = (Path(__file__).parents[1] / "src" / source).read_text()
        names = re.findall(r'callable<.*?>\(\s*"([a-z0-9_]+)"', text, re.S)
        assert names and len(names) == text.count("callable<")
        for name in names:
            assert asyncio.iscoroutinefunction(getattr(main.Plugin, prefix + name)), name
    assert not hasattr(main.Plugin, "classic__unload")


def test_two_panels_share_one_service(monkeypatch):
    instance = SimpleNamespace(_main=AsyncMock(), _unload=AsyncMock(), list_media_mounts=AsyncMock(return_value="classic"))
    monkeypatch.setattr(bridge, "Service", lambda: instance)

    async def scenario():
        plugin = main.Plugin()
        assert await asyncio.gather(*(plugin.classic_list_media_mounts() for _ in range(5))) == ["classic"] * 5
        instance._main.assert_awaited_once()
        await plugin._unload()
        instance._unload.assert_awaited_once()
    run(scenario)


def test_failed_volume_does_not_trigger_extraction():
    async def scenario():
        plugin = main.Plugin()
        rpc = SimpleNamespace(tell_status=AsyncMock(side_effect=[{"status":"complete"}, {"status":"error"}]))
        plugin._engine = SimpleNamespace(ready=True, rpc=rpc)
        plugin._downloads["one"] = {"gids":["a", "b"]}
        response = await plugin.download_poll({"task_id":"one"})
        assert response["data"]["status"] == "failed"
        assert not plugin._downloads["one"].get("extract_scheduled")
    run(scenario)


def test_all_volumes_control_and_retry_cancel():
    async def scenario():
        plugin = main.Plugin()
        rpc = SimpleNamespace(tell_status=AsyncMock(return_value={"status":"active"}),
                              pause=AsyncMock(), resume=AsyncMock(),
                              remove=AsyncMock(side_effect=[None, RuntimeError("offline"), None]))
        plugin._engine = SimpleNamespace(ready=True, rpc=rpc)
        plugin._downloads["one"] = {"gids":["a", "b"]}
        payload = {"task_id":"one"}
        await plugin.download_pause(payload)
        assert rpc.pause.await_count == 2
        rpc.tell_status.return_value = {"status":"paused"}
        await plugin.download_resume(payload)
        assert rpc.resume.await_count == 2
        assert (await plugin.download_cancel(payload))["status"] == "error"
        assert plugin._downloads["one"]["gids"] == ["b"]
        assert (await plugin.download_cancel(payload))["status"] == "success"
        assert not plugin._downloads
    run(scenario)


def test_enqueue_rollback_and_path_check(tmp_path, monkeypatch):
    async def scenario():
        plugin = main.Plugin()
        rpc = SimpleNamespace(add_uri=AsyncMock(side_effect=["a", RuntimeError("offline")]), remove=AsyncMock())
        plugin._engine = SimpleNamespace(ready=True, rpc=rpc)
        monkeypatch.setattr(plugin, "_load_settings_dict", lambda: {"split_count": 4})
        with pytest.raises(ValueError):
            await plugin._enqueue_files(tmp_path, ["x"], ["../other"])
        with pytest.raises(RuntimeError):
            await plugin._enqueue_files(tmp_path, ["x", "y"], ["part1", "part2"])
        rpc.remove.assert_awaited_once_with("a")
    run(scenario)


def test_csv_recovery_and_refresh_deduplication(tmp_path):
    cache = tmp_path / "cache.json"
    cache.write_text("{")
    bundled = tmp_path / "games.csv"
    bundled.write_text("title,platform,down_url\nDemo,PC,https://example.org\n")
    assert read_catalog(cache, bundled)[0]["platform"] == "pc"

    async def scenario():
        queue = RefreshQueue()
        fetch = AsyncMock(return_value=[{"title":"demo"}])
        job = queue.request("pc", fetch)
        assert queue.request("pc", fetch) is job
        await job
        assert queue.request("pc", fetch) is None
        fetch.assert_awaited_once()
        await queue.close()
    run(scenario)


@pytest.mark.parametrize("problem", ["wrong-name", "hash", "escape", None])
def test_updater_validation_and_rollback_copy(tmp_path, problem):
    root = tmp_path / "DeckyStore"
    root.mkdir()
    (root / "main.py").write_text("previous")
    bundle = tmp_path / "bundle.zip"
    with ZipFile(bundle, "w") as archive:
        archive.writestr("DeckyStore/plugin.json", json.dumps({"name": "Freedeck" if problem == "wrong-name" else "DeckyStore"}))
        archive.writestr("DeckyStore/package.json", '{"version":"1.0.0"}')
        for file in ("main.py", "dist/index.js", "py_modules/classic/bridge.py"):
            archive.writestr("DeckyStore/" + file, "new")
        if problem == "escape":
            archive.writestr("DeckyStore/../escape", "bad")
    release = {"version":"1.0.0","sha256":"wrong" if problem == "hash" else hashlib.sha256(bundle.read_bytes()).hexdigest()}
    if problem:
        with pytest.raises(ValueError):
            install(root, bundle, release)
        assert (root / "main.py").read_text() == "previous"
    else:
        install(root, bundle, release)
        assert (root / "main.py").read_text() == "new"
        assert (tmp_path / ".deckystore-previous/main.py").read_text() == "previous"


def test_uninstall_preserves_shared_or_out_of_scope_paths(tmp_path, monkeypatch):
    from installed_games import handle_uninstall_game, save_installed_games, load_installed_games
    monkeypatch.setenv("DECKY_USER_HOME", str(tmp_path))
    root = tmp_path / "Games"
    folder = root / "Demo"
    folder.mkdir(parents=True)
    records = [{"game_id":"A","install_dir":str(folder)}, {"game_id":"B","install_dir":str(folder)}]
    save_installed_games(records)
    assert asyncio.run(handle_uninstall_game("A", install_root=str(root)))["status"] == "error"
    assert folder.exists() and load_installed_games() == records
    save_installed_games(records[:1])
    assert asyncio.run(handle_uninstall_game("A", install_root=str(folder)))["status"] == "error"
    assert asyncio.run(handle_uninstall_game("A", install_root=str(root)))["status"] == "success"
    assert not folder.exists()


def test_combined_library_deduplicates_without_copying_sessions(tmp_path):
    from library_index import merged_games
    first = tmp_path / "Demo"
    first.mkdir()
    second = tmp_path / "Other"
    second.mkdir()
    old = tmp_path / "state.json"
    old.write_text(json.dumps({"login":{"cookie":"private"}, "installed_games":[
        {"game_id":"1", "game_title":"Demo", "install_path":str(first)},
        {"game_id":"2", "game_title":"Other", "install_path":str(second), "steam_app_id":123},
    ]}))
    games = merged_games([{"game_id":"1","install_dir":str(first)}], old)
    assert [g["game_id"] for g in games] == ["1", "classic:2"]
    assert games[1]["steam_appid"] == 123 and "private" not in repr(games)


def test_user_configured_baidu_keys():
    from classic.tianyi_service import TianyiService
    service = object.__new__(TianyiService)
    service.store = SimpleNamespace(baidu_openapi=SimpleNamespace(app_key="test-key", secret_key="test-secret"))
    assert service._resolve_baidu_openapi_credentials() == ("test-key", "test-secret")
