"""Validate all incoming saves before touching a live game directory."""
from pathlib import Path
import os
import shutil
import tempfile
import uuid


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


async def restore_files(operations, download, checksum, state):
    staged = {}
    committed = []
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
                with (backup / "paths.txt").open("a", encoding="utf-8") as f:
                    f.write(f"{old.name}\t{target}\n")
            os.replace(path,target)
            committed.append((target,old))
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
