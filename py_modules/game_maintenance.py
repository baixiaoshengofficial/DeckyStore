"""Operations restricted to individual DeckyStore game directories."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
import uuid

import install_storage
import installed_games


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()


def newer(current, candidate):
    def number(value):
        m=re.fullmatch(r"[vV]?(\d+(?:\.\d+){0,4})",str(value or "").strip())
        if m:
            parts=tuple(int(n) for n in m[1].split("."))
            return parts+(0,)*(5-len(parts))
    a,b=number(current),number(candidate)
    return bool(a and b and b>a)


def managed(game):
    path=Path(game["install_dir"])
    gid=game["game_id"]
    suffix="-"+hashlib.sha256(gid.encode()).hexdigest()[:10]
    return (path.is_absolute() and (path.name.endswith(suffix)
            or (path.name==gid and re.fullmatch("personal_[0-9a-f]{24}",gid) is not None)))


def files(root):
    result={}
    def fail(exc):
        raise exc
    for parent,dirs,names in os.walk(root,onerror=fail):
        for name in dirs+names:
            file=Path(parent)/name
            if file.is_symlink() or (file.is_dir() and file.is_mount()):
                raise ValueError("目录包含链接或挂载点，已停止")
        for name in names:
            file=Path(parent)/name
            if not file.is_file():
                raise ValueError("目录包含特殊文件")
            result[file.relative_to(root)]=digest(file)
    return result


def update_record(gid, **updates):
    games=installed_games.load_installed_games()
    target=next(g for g in games if g.get("game_id")==gid)
    target.update(updates)
    installed_games.save_installed_games(games)


def exchange(left,right):
    """Linux RENAME_EXCHANGE keeps the launch path valid during the switch."""
    libc=ctypes.CDLL(None,use_errno=True)
    if not hasattr(libc,"renameat2"):
        raise ValueError("系统不支持原子切换，已保留原始目录")
    if libc.renameat2(-100,os.fsencode(left),-100,os.fsencode(right),2):
        raise OSError(ctypes.get_errno(),"文件系统不支持交换路径，已保留两个副本")


def move(game, src, dest):
    if game.get("moved_to") or src.is_symlink() or src.is_mount():
        raise ValueError("仅支持迁移原始安装目录")
    dest=install_storage.storage_path(dest)
    if not dest.is_dir() or dest==Path("/") or dest.is_relative_to(src):
        raise ValueError("请选择独立的目标父目录")
    target=dest/src.name
    if os.path.lexists(target):
        raise ValueError("目标已存在")
    before=files(src)
    if not before:
        raise ValueError("游戏目录为空")
    tmp=install_storage.stage(target,sum((src/f).stat().st_size for f in before))
    backup=src.with_name(".deckystore-previous-"+uuid.uuid4().hex)
    try:
        shutil.copytree(src,tmp,dirs_exist_ok=True,symlinks=True)
        if files(tmp)!=before or files(src)!=before:
            raise ValueError("迁移期间文件发生变化")
        install_storage.publish(tmp,target)
        backup.symlink_to(target,target_is_directory=True)
        try:
            exchange(src,backup)
            try:
                update_record(game["game_id"],moved_to=str(target),previous_dir=str(backup))
            except BaseException:
                exchange(src,backup)
                raise
        finally:
            if backup.is_symlink() and backup.readlink()==target:
                backup.unlink()
    finally:
        if tmp.exists():
            shutil.rmtree(tmp)
    return "已迁移并校验，原位置保留快捷路径。确认能启动后可清理旧副本"


def clean(game,src):
    old=Path(game.get("previous_dir",""))
    if (not src.is_symlink() or str(src.resolve())!=game.get("moved_to") or old.is_symlink()
            or old.parent!=src.parent or not re.fullmatch(r"\.deckystore-previous-[a-f0-9]{32}",old.name)
            or not old.is_dir() or old.is_mount()):
        raise ValueError("没有可安全清理的迁移副本")
    current=files(src.resolve())
    if not current or files(old)!=current:
        raise ValueError("新旧副本有差异，已保留原文件")
    shutil.rmtree(old)
    update_record(game["game_id"],previous_dir="")
    return "已清理一致的旧副本"


def patch(game,src,folder,state):
    # A local update contains only the changed files, rooted at the install directory.
    manifest=folder/"deckystore-patch.json"
    if manifest.is_symlink() or manifest.stat().st_size>4*1024**2:
        raise ValueError("补丁清单无效")
    data=json.loads(manifest.read_text())
    if (data.get("game_id")!=game["game_id"] or data.get("from")!=game.get("version")
            or not newer(game.get("version"),data.get("to")) or not data.get("files")):
        raise ValueError("游戏或版本不匹配")
    backup=Path(state)/"patch_backups"/uuid.uuid4().hex
    staged={}
    committed=[]
    try:
        for name,check in data["files"].items():
            if not name or Path(name).is_absolute() or any(p in (".","..","") for p in name.split("/")):
                raise ValueError("无效补丁路径")
            file=folder/name
            target=src/name
            if (file.resolve()!=file or target.resolve()!=target or not file.is_file() or
                    not target.is_file() or digest(target)!=check["before"] or digest(file)!=check["after"]):
                raise ValueError("补丁或原始文件校验失败")
            with tempfile.NamedTemporaryFile(dir=target.parent,delete=False) as out:
                staged[target]=Path(out.name)
                with file.open("rb") as stream:
                    shutil.copyfileobj(stream,out)
            shutil.copymode(target,staged[target])
            if digest(staged[target])!=check["after"]:
                raise ValueError("写入校验失败")
            old=backup/name
            old.parent.mkdir(parents=True,exist_ok=True)
            shutil.copy2(target,old)
            if digest(old)!=check["before"]:
                raise ValueError("备份校验失败")
        for target,tmp in staged.items():
            name=str(target.relative_to(src))
            if digest(target)!=data["files"][name]["before"]:
                raise ValueError("游戏文件发生变化")
            os.replace(tmp,target)
            committed.append(target)
        update_record(game["game_id"],version=data["to"])
    except BaseException:
        for target in reversed(committed):
            shutil.copy2(backup/target.relative_to(src),target)
        raise
    finally:
        for tmp in staged.values():
            tmp.unlink(missing_ok=True)
    return f"已更新 {len(staged)} 个文件，版本 {data['to']}"


def perform(gid,action,folder,state,root):
    game=installed_games.find_by_game_id(gid)
    if not game or not managed(game):
        raise ValueError("仅支持 DeckyStore 独立安装的游戏")
    src=Path(game["install_dir"])
    if not src.is_dir() or src.parent.resolve()!=src.parent:
        raise ValueError("游戏目录不可用")
    if action=="clean":
        return clean(game,src)
    if src.parent!=Path(root).resolve() or src.is_symlink():
        raise ValueError("请先确认当前安装根目录与游戏记录一致")
    if any(Path(g["install_dir"]).resolve().is_relative_to(src) for g in installed_games.load_installed_games()
           if g.get("game_id")!=gid and g.get("install_dir")):
        raise ValueError("游戏目录与其他记录共用")
    if not Path(folder).is_absolute():
        raise ValueError("请选择绝对路径")
    if action=="move":
        return move(game,src,Path(folder))
    if action=="patch":
        return patch(game,src,Path(folder).resolve(),state)
    raise ValueError("未知操作")
