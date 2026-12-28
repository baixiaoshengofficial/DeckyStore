"""Stage downloads on the target volume. Existing installations are never removed."""
import hashlib
import os
from pathlib import Path
import shutil
import tempfile


def destination(root, game_id, name, personal):
    root = storage_path(root)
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


def storage_path(directory):
    path = Path(directory).expanduser().resolve()
    # Do not recreate an absent SteamOS SD card as a folder on internal storage.
    media = Path("/run/media")
    if path == media or (media in path.parents and not any(
        p.is_mount() for p in (path, *path.parents) if media in p.parents
    )):
        raise ValueError("未检测到外置盘挂载，请插入 SD 卡或修改目录")
    return path


def probe(directory):
    """Report the volume that would hold a new directory without creating it."""
    path = storage_path(directory)
    existing = next(p for p in (path, *path.parents) if p.exists())
    if not existing.is_dir():
        raise ValueError("路径被文件占用，请更换目录")
    if not os.access(existing, os.W_OK | os.X_OK) or os.statvfs(existing).f_flag & os.ST_RDONLY:
        raise ValueError("目录不可写，请检查权限或更换目录")
    disk = shutil.disk_usage(existing)
    return dict(root=str(path), device=existing.stat().st_dev, free=disk.free, total=disk.total)


def describe(directory):
    try:
        return probe(directory)
    except (ValueError, OSError, RuntimeError) as exc:
        return dict(root=str(directory), error=str(exc), free=0, total=0)


def preflight(directory, root, sizes, names, install_size):
    download = probe(directory)
    install = probe(root)
    needed = 0
    for name, size in zip(names, sizes):
        file = Path(directory) / name
        size = max(0, int(size or 0))
        if file.is_file() and not file.is_symlink() and Path(str(file)+".aria2").is_file():
            size = max(0, size - file.stat().st_blocks * 512)
        needed += size
    unpack = max(0, int(install_size or 0))

    def check(label, volume, required):
        if required > volume["free"]:
            gib = 1024 ** 3
            raise ValueError(f"{label}空间不足，预计需要 {required/gib:.2f} GiB，"
                             f"剩余 {volume['free']/gib:.2f} GiB，请清理空间或更换目录")

    if download["device"] == install["device"]:
        check("下载与安装共用盘", download, needed + unpack)
    else:
        check("下载盘", download, needed)
        check("安装盘", install, unpack)
