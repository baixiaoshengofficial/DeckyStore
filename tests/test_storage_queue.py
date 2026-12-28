import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

import main
import install_storage as storage
from task_journal import TaskJournal


def test_missing_card_never_created(monkeypatch):
    monkeypatch.setattr(storage.Path, "is_mount", lambda p: False)
    assert "SD 卡" in storage.describe("/run/media/deck/TestCard/games")["error"]


def test_probe_does_not_create_folders(tmp_path):
    target = tmp_path / "new" / "games"
    assert storage.probe(target)["device"] == tmp_path.stat().st_dev
    assert not target.parent.exists()
    target.parent.touch()
    assert "占用" in storage.describe(target)["error"]


@pytest.mark.parametrize("device,download,install,label", [
    (1, 100, 100, "共用盘"), (2, 60, 100, "下载盘"), (2, 100, 40, "安装盘"), (2, 100, 100, "")
])
def test_space_estimates(monkeypatch, tmp_path, device, download, install, label):
    root = tmp_path / "games"
    monkeypatch.setattr(storage, "probe", lambda path:
                        dict(device=device, free=install) if path == root else dict(device=1, free=download))
    def run():
        storage.preflight(tmp_path, root, [40, 30], ["a", "b"], 50)
    if label:
        with pytest.raises(ValueError, match=label):
            run()
    else:
        run()


@pytest.mark.asyncio
async def test_double_click_and_overlapping_names(tmp_path):
    plugin = main.Plugin()
    plugin._install_base = lambda: str(tmp_path)
    plugin._catalog_items = [dict(game_id="one", platform="gba")]
    plugin._enqueue_files = AsyncMock(return_value=["a"])
    async def start(game):
        gids, root, estimate = await plugin._queue_game(game, tmp_path, ["url"], ["a.gba"], [100])
        plugin._downloads[game] = dict(game_id=game, file_path=str(tmp_path / "a.gba"), gids=gids)
        return estimate
    results = await asyncio.gather(start("one"), start("one"), return_exceptions=True)
    assert results[0] == 100
    assert isinstance(results[1], ValueError)
    with pytest.raises(ValueError, match="同名"):
        await start("two")
    plugin._enqueue_files.assert_awaited_once()


@pytest.mark.asyncio
async def test_cancel_during_outage(tmp_path):
    plugin = main.Plugin()
    plugin._journal = TaskJournal(tmp_path)
    rpc = SimpleNamespace(remove=AsyncMock(side_effect=[None, RuntimeError("offline"), None]),
                          save_session=AsyncMock())
    plugin._engine = SimpleNamespace(ready=True, rpc=rpc)
    plugin._downloads["one"] = dict(task_id="one", gids=["a","b"], status="downloading")
    payload = {"task_id":"one"}
    assert (await plugin.download_cancel(payload))["status"] == "error"
    plugin._downloads = plugin._journal.load()
    assert (await plugin.download_poll(payload))["data"]["status"] == "failed"
    assert (await plugin.download_resume(payload))["status"] == "error"
    assert (await plugin.download_cancel(payload))["status"] == "success"
    assert rpc.save_session.await_count == 2
    assert plugin._journal.load() == {}


@pytest.mark.asyncio
async def test_diagnostics_survive_bad_download_path(tmp_path):
    plugin = main.Plugin()
    blocked = tmp_path / "blocked"
    blocked.touch()
    plugin._download_base = lambda: str(blocked / "cache")
    plugin._install_base = lambda: str(tmp_path)
    data = (await plugin.ping())["data"]
    assert data["install"]["total"] > 0
    assert "占用" in data["download"]["error"]


@pytest.mark.asyncio
async def test_poll_cannot_install_after_cancel(tmp_path):
    plugin = main.Plugin()
    started = asyncio.Event()
    release = asyncio.Event()
    async def remove(gid):
        started.set()
        await release.wait()
    rpc = SimpleNamespace(remove=remove, tell_status=AsyncMock())
    plugin._engine = SimpleNamespace(ready=True, rpc=rpc)
    plugin._downloads["one"] = dict(gids=["a"], status="downloading")
    cancel = asyncio.create_task(plugin.download_cancel(task_id="one"))
    await started.wait()
    poll = asyncio.create_task(plugin.download_poll(task_id="one"))
    await asyncio.sleep(0)
    release.set()
    await cancel
    assert (await poll)["status"] == "error"
    rpc.tell_status.assert_not_awaited()
