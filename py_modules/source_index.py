"""Private, optional index for a single verified cloud session per provider."""
import asyncio
from collections import deque
import hashlib
import os
from pathlib import Path
import uuid
from urllib.parse import urljoin, urlsplit, unquote
from xml.etree import ElementTree

import aiohttp
from deckystore_native import index_path, sync_index, local_files

CLOUD = ("天翼","百度")
SOURCES = (*CLOUD,"本地/NAS","WebDAV")


def dav_list(parent, data):
    if b"<!DOCTYPE" in data.upper():
        raise ValueError("WebDAV 返回了不支持的 XML")
    root = ElementTree.fromstring(data)
    if root.tag != "{DAV:}multistatus":
        raise ValueError("WebDAV 目录格式不正确")
    base = urlsplit(parent)
    rows = []
    for row in root.findall("{DAV:}response"):
        link = urljoin(parent,row.findtext("{DAV:}href") or "")
        url = urlsplit(link)
        if url.scheme!="https" or url.netloc!=base.netloc or url.query or url.fragment:
            continue
        folder = row.find(".//{DAV:}collection") is not None
        name = unquote(url.path).rstrip("/").rpartition("/")
        if name[0] != unquote(base.path).rstrip("/") or name[2] in ("",".",".."):
            continue
        size = int(row.findtext(".//{DAV:}getcontentlength") or 0)
        rows.append((link.rstrip("/") + ("/" if folder else ""),name[2],folder,size))
    return rows


async def scan_source(provider, path, progress):
    from personal_library import identify
    dav = provider=="WebDAV"
    if dav:
        url = urlsplit(path)
        if url.scheme!="https" or not url.hostname or url.username is not None or url.query or url.fragment:
            raise ValueError("请填写不含账号、密码和参数的 HTTPS WebDAV 目录")
        root = path.rstrip("/")+"/"
    else:
        folder = Path(path).expanduser()
        if not folder.is_absolute() or folder.resolve()==Path("/") or not folder.is_dir():
            raise ValueError("请指定已挂载的游戏子目录绝对路径")
        root = str(folder.resolve())
    pending, seen, index = deque([root]), set(), {}
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=18)) as client:
        while pending:
            parent = pending.popleft()
            if parent in seen:
                continue
            if len(seen)>=500:
                raise ValueError("超过 500 个目录，请缩小范围")
            seen.add(parent)
            progress["folders"] = len(seen)
            if dav:
                async with client.request("PROPFIND",parent,headers={"Depth":"1"},
                                          allow_redirects=False) as response:
                    if response.status!=207:
                        raise ValueError(f"WebDAV HTTP {response.status}，私有目录请先挂载到本地")
                    data=bytearray()
                    async for part in response.content.iter_chunked(65536):
                        if len(data)+len(part)>8*1024**2:
                            raise ValueError("WebDAV 目录过大")
                        data.extend(part)
                    rows = dav_list(parent,bytes(data))
            else:
                rows = await asyncio.to_thread(local_files,parent)
            for key,name,folder,size in rows:
                if any(ord(c)<32 for c in name) or "\\" in name:
                    continue
                if folder:
                    pending.append(key)
                    continue
                relative = unquote(urlsplit(key).path) if dav else key
                match = identify(relative)
                if match:
                    platform,title = match
                    gid="personal_"+hashlib.sha256((provider+key).encode()).hexdigest()[:24]
                    index[gid]=dict(game_id=gid,title=title,file_name=name,platform=platform,size_bytes=size,
                                    server=provider,remote_id=key,category_parent=Path(relative).parent.name)
            progress["count"]=len(index)
    return index


def install_local(plugin,item):
    from install_pipeline import classify_game
    gid = item["game_id"]
    file = Path(item["remote_id"])
    if (file.resolve()!=file or not file.is_file() or file.stat().st_size!=item["size_bytes"]):
        raise ValueError("源文件发生变化，请重新扫描")
    if os.path.lexists(Path(plugin._install_base()) / gid) or any(t.get("game_id")==gid
            and t.get("import_status")!="complete" for t in plugin._downloads.values()):
        raise ValueError("已安装或已有任务，请检查游戏库")
    tid = uuid.uuid4().hex[:12]
    task = dict(task_id=tid,game_id=gid,game_title=item["title"],platform=item["platform"],
                game_type=classify_game(gid,item["platform"],file.name),file_name=file.name,
                file_names=[file.name],file_path=str(file),file_size=item["size_bytes"],
                personal_dir=str(file.parent),install_root=plugin._install_base(),external_source=True,
                status="complete",progress=100,speed=0,total=item["size_bytes"],completed=item["size_bytes"],
                extract_scheduled=True)
    plugin._downloads[tid]=task
    plugin._checkpoint()
    plugin._track_install(plugin._delayed_extract(tid,task))
    return task
