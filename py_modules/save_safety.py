"""Validate all incoming saves before touching a live game directory."""
from pathlib import Path
import os
import shutil
import tempfile
import uuid
import json
import re
import time
from task_journal import atomic_json


def save_target(roots, relative):
    if not relative or "\\" in relative or any(p in ("", ".", "..") for p in relative.split("/")):
        raise ValueError("云端文件路径无效")
    first, _, tail = relative.partition("/")
    base, suffix = roots[0], relative
    for root in roots:
        if first == Path(root).name and tail:
            base, suffix = root, tail
            break
        if first in ("Roaming", "Local", "LocalLow") and Path(root).name.lower() == "appdata":
            base = root
            break
        if (Path(root) / relative).is_file():
            base = root
            break
    root = Path(base)
    target = root / suffix
    if root.is_symlink() or target.is_symlink() or not target.resolve().is_relative_to(root.resolve()):
        raise ValueError("存档路径指向目录外，已停止恢复")
    return target


async def restore_files(operations, download, checksum, state, game_id=""):
    staged = {}
    committed = []
    records = []
    backup = Path(state) / "save_backups" / uuid.uuid4().hex
    try:
        for target, source, digest in operations:
            if target in staged or not digest:
                raise ValueError("存档缺少校验信息或目标重复")
            target.parent.mkdir(parents=True,exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=target.parent,delete=False) as f:
                path = Path(f.name)
            staged[target] = path
            await download(source,str(path))
            if checksum(path).lower() != digest.lower():
                raise ValueError("存档校验失败，已保留本地文件")
        for i,(target,path) in enumerate(staged.items()):
            old = None
            if target.exists():
                backup.mkdir(parents=True,exist_ok=True,mode=0o700)
                old = backup / f"{i}-{target.name}"
                shutil.copy2(target,old)
                records.append(dict(name=old.name,path=str(target.resolve()),digest=checksum(old)))
                with (backup / "paths.txt").open("a", encoding="utf-8") as f:
                    f.write(f"{old.name}\t{target}\n")
            os.replace(path,target)
            committed.append((target,old))
        if records and game_id:
            atomic_json(backup/"history.json",dict(game_id=game_id,created=int(time.time()),files=records))
    except BaseException:
        for target,old in reversed(committed):
            if old:
                shutil.copy2(old,target)
            else:
                target.unlink(missing_ok=True)
        raise
    finally:
        for path in staged.values():
            path.unlink(missing_ok=True)
    return sum(t.stat().st_size for t in staged)

def history(state,gid):
    rows=[]
    for path in (Path(state)/"save_backups").glob("*/history.json"):
        if path.is_symlink() or path.parent.is_symlink():
            continue
        try:
            row=json.loads(path.read_text())
            if row["game_id"]==gid:
                rows.append(dict(id=path.parent.name,created=int(row["created"]),count=len(row["files"])))
        except (ValueError,TypeError,KeyError,OSError):
            continue
    return sorted(rows,key=lambda r:r["created"],reverse=True)


async def restore_history(state,gid,snapshot):
    from cloud_save import _md5_file
    import asyncio
    if not re.fullmatch("[0-9a-f]{32}",snapshot):
        raise ValueError("无效备份")
    folder=Path(state)/"save_backups"/snapshot
    if folder.is_symlink() or (folder/"history.json").is_symlink():
        raise ValueError("备份目录无效")
    row=json.loads((folder/"history.json").read_text())
    if row["game_id"]!=gid:
        raise ValueError("游戏与备份不匹配")
    ops=[]
    for item in row["files"]:
        target=Path(item["path"])
        old=folder/item["name"]
        if (target.resolve()!=target or not target.parent.is_dir() or old.parent!=folder
                or old.is_symlink() or not old.is_file()):
            raise ValueError("备份或存档路径已变化")
        ops.append((target,old,item["digest"]))
    async def copy(src,dst):
        await asyncio.to_thread(shutil.copy2,src,dst)
    await restore_files(ops,copy,_md5_file,state,gid)
    return len(ops)
