import asyncio
from unittest.mock import AsyncMock

import pytest

import main
import personal_library as drive
from search_library import display_size, download_bytes, public_text, search


@pytest.mark.parametrize("data,expected", [
    ({"filesize_z":"2147483648"}, 2**31),
    ({"size_text":"1.5 GiB"}, 3 * 2**29),
    ({"size_bytes":"0", "size_text":"800M"}, 800 * 2**20),
    ({"size_text":"文件夹"}, 0),
    ({"multi_disc":True,"variants":[{"size_bytes":10},{"size_bytes":12}]},22),
    ({"multi_disc":True,"variants":[{"size_bytes":10},{}]},0),
])
def test_download_size(data,expected):
    assert download_bytes(data)==expected
    if expected:
        assert display_size(data) and not display_size(data).isdecimal()


@pytest.mark.asyncio
async def test_filter_before_pagination_and_snapshot_isolation():
    plugin=main.Plugin()
    plugin._catalog_items = [dict(game_id=str(i),title=chr(0x4e00+i),filesize_z=str(n))
                             for i,n in enumerate([20,3,6,0,9])]
    opts=dict(max_bytes=8,page_size=1)
    first=(await plugin.list_catalog(opts))["data"]
    assert first["total"]==2 and first["items"][0]["size_text"]=="3 B"
    assert (await plugin.list_catalog(dict(opts,max_bytes=30)))["data"]["total"]==4
    second=(await plugin.list_catalog(dict(opts,page=2)))["data"]
    assert second["items"][0]["size_bytes"]==6 and not second["has_more"]


def test_search_punctuation_category_boundaries_and_private_cache():
    row=dict(title="Demo_Ａ-B",title_en="Next",categories=["动作冒险","射击"],platform="pc")
    def find(query,origin="官方"):
        return search([(origin,row)], query,"all","all",lambda items:items)
    assert find("demoab 射击")
    assert not find("abnext")
    before=public_text.cache_info()
    assert find("demoab","我的云盘")
    assert before==public_text.cache_info()


@pytest.mark.asyncio
async def test_background_scans_are_independent(monkeypatch):
    plugin=main.Plugin()
    gate=asyncio.Event()
    async def scan(provider,auth,path,progress,previous=None):
        await gate.wait()
        return {provider:dict(title=provider,game_id=provider,server=provider)}
    monkeypatch.setattr(drive,"credentials",AsyncMock(return_value="auth"))
    monkeypatch.setattr(drive,"scan",scan)
    plugin._personal["百度"]=(drive.session_key("auth"),{"old":{}})
    for provider in ("百度","天翼"):
        request=dict(provider=provider,background=True)
        assert (await plugin.scan_personal(request))["data"]["running"]
        assert (await plugin.scan_personal(request))["status"]=="error"
    jobs=list(plugin._scans.values())
    gate.set()
    await asyncio.gather(*jobs)
    assert not plugin._scans
    status=(await plugin.scan_progress({"provider":"百度"}))["data"]
    assert status["success"] and status["added"]==status["removed"]==1
    assert "auth" not in repr(status)
    for provider in ("百度","天翼"):
        result=(await plugin.list_catalog({"source":"我的云盘","provider":provider}))["data"]
        assert [x["server"] for x in result["items"]]==[provider]
    assert (await plugin.list_catalog({"source":"我的云盘"}))["data"]["total"]==2


@pytest.mark.asyncio
async def test_cancel_before_scan_starts(monkeypatch):
    plugin=main.Plugin()
    monkeypatch.setattr(drive,"credentials",AsyncMock(return_value="ignore"))
    request=dict(provider="百度",background=True)
    await plugin.scan_personal(request)
    job=plugin._scans["百度"]
    await plugin.scan_progress(dict(request,cancel=True))
    await asyncio.gather(job, return_exceptions=True)
    status=(await plugin.scan_progress(request))["data"]
    assert not status["running"] and not status["success"]
    assert not plugin._scans


@pytest.mark.asyncio
async def test_two_views_keep_independent_pages_and_restart_after_eviction():
    plugin=main.Plugin()
    args=dict(freeze=True,page_size=1)
    plugin._catalog_items=[dict(title=g,game_id=g) for g in ("A","B")]
    first=(await plugin.list_catalog(args))["data"]
    plugin._catalog_items=[dict(title=g,game_id=g) for g in ("C","D")]
    second=(await plugin.list_catalog(args))["data"]
    assert first["snapshot"]!=second["snapshot"]
    req=dict(args,page=2,snapshot=first["snapshot"])
    assert (await plugin.list_catalog(req))["data"]["items"][0]["title"]=="B"
    plugin._pages.clear()
    fresh=(await plugin.list_catalog(req))["data"]
    assert fresh["page"]==1 and fresh["items"][0]["title"]=="C"
    assert fresh["snapshot"]!=first["snapshot"]
