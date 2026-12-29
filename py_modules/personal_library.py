"""Read-only, user-selected cloud folder. The search index contains no credentials or links."""
from collections import deque
import asyncio
import hashlib
import os
from pathlib import PurePosixPath
import re
import uuid

import aiohttp
from install_pipeline import ROM_EXTENSIONS, normalize_platform, classify_game


def identify(path):
    parts = PurePosixPath(path).parts
    name = parts[-1]
    if name.startswith(".") or not PurePosixPath(name).stem.strip(". ") or re.search(r"\.part\d+\.rar$", name, re.I):
        return None
    ext = PurePosixPath(name).suffix.lower()
    platform = next((normalize_platform(x) for x in reversed(parts[:-1])
                     if normalize_platform(x) in {*ROM_EXTENSIONS, "pc"}), "")
    if ext in {".cue", ".m3u"}:
        return None  # A playlist alone is not playable.
    if ext in {".7z", ".zip", ".rar"}:
        platform = platform or "pc"
    elif ext not in ROM_EXTENSIONS.get(platform, set()):
        matches = [p for p, formats in ROM_EXTENSIONS.items() if ext in formats]
        if len(matches) != 1 or ext in {".gz", ".md"}:
            return None
        platform = matches[0]
    return platform, PurePosixPath(name).stem


async def tianyi_page(cred, parent, page, client):
    from cloud_save import _xml_findall, _xml_child_text
    import html
    async with client.get("https://cloud.189.cn/api/open/file/listFiles.action",
                          params=dict(folderId=parent, pageNum=page, pageSize=200, fileType=0),
                          headers={"Cookie": cred.cookie, "Accept": "application/json"},
                          allow_redirects=False) as response:
        if response.status != 200:
            raise ValueError("天翼目录不可用，请检查登录")
        text = await response.text()
        if text.lstrip().startswith("{"):
            payload = await response.json(content_type=None)
            data = payload.get("fileListAO")
            if not isinstance(data, dict):
                raise ValueError("天翼未返回目录，请重新登录")
            return [(str(f["id"]), f.get("name") or f.get("fileName"), folder, int(f.get("size") or 0))
                    for key, folder in (("folderList", True), ("fileList", False))
                    for f in data.get(key) or []]
        if "<fileListAO" not in text:
            raise ValueError("天翼登录已过期或无权读取目录")
        return [(_xml_child_text(b, "id"), html.unescape(_xml_child_text(b, "name") or
                 _xml_child_text(b, "fileName")), kind == "folder", int(_xml_child_text(b, "size") or 0))
                for kind in ("folder", "file") for b in _xml_findall(text, kind)]


async def read_dir(provider, auth, parent, client=None):
    entries = []
    limit = 200 if provider == "天翼" else 1000
    for page in range(1, 102):
        if provider == "天翼":
            rows = await tianyi_page(auth, parent, page, client)
        else:
            from classic.baidu_openapi_client import _list_baidu_openapi_dir
            files = await _list_baidu_openapi_dir(access_token=auth, path=parent, start=(page-1)*limit)
            rows = [(str(f["path"] if f["isdir"] else f["fs_id"]), f["server_filename"],
                     bool(f["isdir"]), int(f.get("size") or 0)) for f in files]
        if rows and entries and rows[0][0] == entries[-limit][0]:
            raise ValueError("网盘返回重复分页，请缩小扫描范围")
        entries.extend(rows)
        if len(rows) < limit:
            return entries
    raise ValueError("目录过大，请选择子目录")


async def scan(provider, auth, path, progress=None, previous=None):
    if provider=="天翼":
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=14),
                                         cookie_jar=aiohttp.DummyCookieJar()) as client:
            return await _scan(provider,auth,path,progress,previous,client)
    return await _scan(provider,auth,path,progress,previous,None)


async def _scan(provider,auth,path,progress,previous,client):
    root = "-11" if provider == "天翼" else "/"
    parts = [p for p in path.strip().split("/") if p]
    for part in parts:
        rows = await read_dir(provider, auth, root, client)
        root = next((key for key, name, folder, _ in rows if folder and name == part), None)
        if not root:
            raise ValueError("找不到目录，请检查云盘路径和访问权限")
    pending = deque([(root, "/" + "/".join(parts))])
    seen, index = set(), {}
    while pending:
        batch = []
        while pending and len(batch)<3:
            parent, base = pending.popleft()
            if parent in seen:
                continue
            if len(seen)>=500:
                raise ValueError("超过 500 个目录，请选择更具体的游戏目录")
            seen.add(parent)
            batch.append((parent,base))
        jobs=[asyncio.create_task(read_dir(provider,auth,parent,client)) for parent,_ in batch]
        try:
            pages=await asyncio.gather(*jobs)
        except BaseException:
            for job in jobs:
                job.cancel()
            await asyncio.gather(*jobs,return_exceptions=True)
            raise
        # Apply in traversal order so a slow folder never changes the order of games.
        for (parent,base),rows in zip(batch,pages):
            for key, name, folder, size in rows:
                if not name or not key or "/" in name or "\\" in name or name in (".", "..") or any(ord(c)<32 for c in name):
                    continue
                full = str(PurePosixPath(base) / name)
                if folder:
                    pending.append((key, full))
                    continue
                gid = "personal_" + hashlib.sha256(f"{provider}/{key}/{full}".encode()).hexdigest()[:24]
                old = previous.get(gid) if previous else None
                if old and old.get("size_bytes")==size and old.get("parent")==parent:
                    index[gid] = old
                    if progress is not None:
                        progress["reused"]=progress.get("reused",0)+1
                    continue
                match = identify(full)
                if not match:
                    continue
                platform, title = match
                index[gid] = dict(game_id=gid, title=title, file_name=name, platform=platform, size_bytes=size,
                                  origin="我的云盘", server=provider, category_parent=base, remote_id=key, parent=parent)
        if progress is not None:
            progress.update(folders=len(seen),count=len(index),remaining=len(pending))
    return index


def session_key(auth):
    return hashlib.sha256(str(getattr(auth, "cookie", auth)).encode()).digest()


async def credentials(plugin, provider):
    if provider in ("本地/NAS","WebDAV"):
        return provider
    if provider == "百度":
        service = (await plugin._classic.service())._get_tianyi_service()
        return await service._ensure_baidu_openapi_access_token()
    if provider == "天翼":
        return await plugin._session_mgr.ensure_valid(plugin._tianyi)
    raise ValueError("未知网盘")


async def install(plugin, item, auth, previous=None):
    if item["server"]=="本地/NAS":
        from source_index import install_local
        return install_local(plugin,item)
    if not plugin._engine or not plugin._engine.ready:
        raise ValueError("下载引擎尚未就绪")
    gid, name, size = item["game_id"], item["file_name"], item["size_bytes"]
    if any(t.get("game_id") == gid and t.get("status") != "failed" and
           t.get("import_status") != "failed" for t in plugin._downloads.values()):
        raise ValueError("已在任务列表中")
    if os.path.lexists(os.path.join(plugin._install_base(), gid)):
        raise ValueError("游戏目录已存在，请先核对已安装列表")
    if item["server"]=="WebDAV":
        url=item["remote_id"]
    elif item["server"] == "百度":
        from classic.baidu_openapi_client import fetch_baidu_openapi_download_url
        url = await fetch_baidu_openapi_download_url(access_token=auth, share_ctx={}, file_id=item["remote_id"])
    else:
        from cloud_save import _xml_text, _unescape_url
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as client:
            async with client.get("https://cloud.189.cn/api/open/file/getFileDownloadUrl.action",
                                  params={"fileId": item["remote_id"]}, headers={"Cookie": auth.cookie},
                                  allow_redirects=False) as response:
                response.raise_for_status()
                text = await response.text()
                if text.lstrip().startswith("{"):
                    url = (await response.json(content_type=None)).get("fileDownloadUrl", "")
                else:
                    url = _unescape_url(_xml_text(text, "fileDownloadUrl"))
    if url.startswith("//"):
        url = "https:" + url
    if not url.startswith("https://"):
        raise ValueError("未取得下载链接")
    directory = os.path.join(plugin._get_dl_dir(), gid)
    target = os.path.join(directory,name)
    continuing = (previous and previous.get("file_path")==target and os.path.isfile(target+".aria2")
                  and not os.path.islink(target+".aria2"))
    if os.path.islink(directory) or (os.path.lexists(target) and not continuing):
        raise ValueError("下载文件已存在，请先核对本地文件")
    os.makedirs(directory, exist_ok=True)
    gids, root, estimate = await plugin._queue_game(
        gid, directory, [url], [name], [size], platform=item["platform"], baidu=item["server"] == "百度")
    tid = uuid.uuid4().hex[:12]
    task = dict(task_id=tid, gids=gids, gid=gids[0], game_id=gid, game_title=item["title"],
                file_names=[name], file_name=name, file_size=size, file_sizes=[size], total=size,
                file_path=os.path.join(directory, name), personal_dir=directory, platform=item["platform"],
                game_type=classify_game(gid, item["platform"], name), status="downloading",
                speed=0, completed=0, progress=0, error="", cover_url="")
    task.update(install_root=root, install_size_bytes=estimate)
    plugin._downloads[tid] = task
    plugin._checkpoint()
    return task
