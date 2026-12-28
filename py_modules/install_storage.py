"""Stage downloads on the target volume. Existing installations are never removed."""
import hashlib
import os
from pathlib import Path
import shutil
import tempfile


def destination(root, game_id, name, personal):
    root = Path(root).expanduser().resolve()
    root.mkdir(exist_ok=True, parents=True)
    if personal:
        name = game_id
    else:
        suffix = hashlib.sha256(game_id.encode()).hexdigest()[:10]
        name = name[:50] + "-" + suffix
    target = root / name
    if target.parent != root or name in (".","..") or target.is_symlink() or target.exists():
        raise ValueError("安装位置已存在或不可用，已保留原文件，请核对已安装列表")
    return target


def stage(target, size=0):
    if size and shutil.disk_usage(target.parent).free < size:
        raise ValueError("安装盘空间不足，请释放空间后重试")
    return Path(tempfile.mkdtemp(dir=target.parent, prefix=".deckystore-"))


def publish(folder, target):
    # Both paths are on one filesystem. Never replace a populated directory.
    if os.path.lexists(target):
        raise ValueError("安装位置已被占用，原文件已保留")
    folder.rename(target)
