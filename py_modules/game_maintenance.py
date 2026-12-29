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
import threading
from task_journal import atomic_json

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


class Transfer:
    """One move job. Cancellation is only accepted before publishing the copy."""
    def __init__(self, gid):
        self.stopped = threading.Event()
        self.lock = threading.Lock()
        self.status = dict(game_id=gid, running=True, phase="检查目录", done=0, total=0, cancellable=True)

    def report(self, **fields):
        with self.lock:
            self.status.update(fields)

    def snapshot(self):
        with self.lock:
            return self.status.copy()

    def cancel(self):
        with self.lock:
            if self.status["cancellable"]:
                self.stopped.set()
                self.status.update(phase="正在停止", cancellable=False)

    def check(self):
        if self.stopped.is_set():
            raise ValueError("已取消迁移，原游戏未改动")

    def commit(self):
        with self.lock:
            self.check()
            self.status.update(phase="切换路径",cancellable=False)


def inventory(root, job):
    rows = {}
    def fail(exc):
        raise exc
    for parent,dirs,names in os.walk(root,onerror=fail):
        job.check()
        for name in dirs:
            sub=Path(parent)/name
            if sub.is_symlink() or sub.is_mount():
                raise ValueError("目录包含链接或挂载点，已停止")
        for name in names:
            path=Path(parent)/name
            if path.is_symlink() or not path.is_file():
                raise ValueError("目录包含链接或特殊文件，已停止")
            stat=path.stat()
            rows[path.relative_to(root)]=(stat.st_size, stat.st_mtime_ns, stat.st_ctime_ns, stat.st_ino)
    return rows


def copy_verified(src, tmp, before, job):
    size=sum(info[0] for info in before.values())
    done=0
    expected={}
    job.report(phase="复制文件", total=size*2)
    def stream(file, output=None):
        nonlocal done
        checksum=hashlib.sha256()
        with file.open("rb") as reader:
            while True:
                job.check()
                block=reader.read(2*1024**2)
                if not block:
                    break
                checksum.update(block)
                if output:
                    output.write(block)
                done+=len(block)
                job.report(done=done)
        return checksum.digest()

    def copy(old,new):
        job.check()
        rel=Path(old).relative_to(src)
        if rel not in before:
            raise ValueError("迁移期间目录发生变化")
        with open(new,"xb") as writer:
            expected[rel]=stream(Path(old),writer)
            writer.flush()
            os.fsync(writer.fileno())
        shutil.copystat(old,new)
        return new

    shutil.copytree(src,tmp,dirs_exist_ok=True,symlinks=True,copy_function=copy)
    job.report(phase="校验目标文件")
    if inventory(tmp,job).keys()!=before.keys() or expected.keys()!=before.keys():
        raise ValueError("迁移期间目录发生变化")
    for rel,checksum in expected.items():
        if stream(tmp/rel)!=checksum:
            raise ValueError("迁移文件校验失败")
    if inventory(src,job)!=before:
        raise ValueError("迁移期间原文件发生变化")


def valid_backup(src, backup):
    return backup.parent==src.parent and re.fullmatch(r"\.deckystore-previous-[a-f0-9]{32}",backup.name)


def recover_switch(state):
    """The actual link position tells us which half of an interrupted exchange won."""
    journal=Path(state)/"move_switch.json"
    if not journal.exists():
        return
    row=json.loads(journal.read_text())
    gid=row["game_id"]
    game=installed_games.find_by_game_id(gid)
    src,backup,target=map(Path,(row["src"],row["backup"],row["target"]))
    if (not game or not managed(game) or game.get("install_dir")!=str(src)
            or not valid_backup(src,backup) or not target.is_absolute() or target.name!=src.name):
        raise ValueError("请核对未完成的迁移记录")
    if src.is_symlink() and src.readlink()==target and backup.is_dir() and not backup.is_symlink():
        update_record(gid,moved_to=str(target),previous_dir=str(backup))
    elif not src.is_symlink() and src.is_dir() and backup.is_symlink() and backup.readlink()==target:
        update_record(gid,moved_to="",previous_dir="")
        journal.unlink()
        backup.unlink()
        return
    else:
        raise ValueError("迁移路径发生变化，保留所有文件供检查")
    journal.unlink()


def switch(game,src,backup,target,state,undo=False):
    journal=Path(state)/"move_switch.json"
    if journal.exists():
        raise ValueError("另有未完成的迁移记录，请重载插件后检查")
    atomic_json(journal,dict(game_id=game["game_id"],src=str(src),backup=str(backup),target=str(target)))
    try:
        exchange(src,backup)
    except BaseException:
        journal.unlink(missing_ok=True)
        raise
    try:
        update_record(game["game_id"],moved_to="" if undo else str(target),
                      previous_dir="" if undo else str(backup))
    except BaseException:
        exchange(src,backup)
        journal.unlink(missing_ok=True)
        raise
    journal.unlink()


def move(game, src, dest, state, job):
    if game.get("moved_to") or src.is_symlink() or src.is_mount():
        raise ValueError("仅支持迁移原始安装目录")
    dest=install_storage.storage_path(dest)
    if not dest.is_dir() or dest==Path("/") or dest.is_relative_to(src):
        raise ValueError("请选择独立的目标父目录")
    target=dest/src.name
    if os.path.lexists(target):
        raise ValueError("目标已存在")
    before=inventory(src,job)
    if not before:
        raise ValueError("游戏目录为空")
    tmp=install_storage.stage(target,sum(row[0] for row in before.values()))
    backup=src.with_name(".deckystore-previous-"+uuid.uuid4().hex)
    try:
        copy_verified(src,tmp,before,job)
        job.commit()
        backup.symlink_to(target,target_is_directory=True)
        try:
            install_storage.publish(tmp,target)
            switch(game,src,backup,target,state)
        finally:
            if backup.is_symlink() and backup.readlink()==target and not (Path(state)/"move_switch.json").exists():
                backup.unlink()
    finally:
        if tmp.exists():
            shutil.rmtree(tmp)
    return "迁移完成。确认能启动后可清理旧副本"


def undo_move(game,src,state):
    backup=Path(game.get("previous_dir",""))
    target=Path(game.get("moved_to",""))
    if (not valid_backup(src,backup) or not src.is_symlink() or not target.is_absolute()
            or src.readlink()!=target or target.name!=src.name or not backup.is_dir()
            or backup.is_symlink() or backup.is_mount() or not any(backup.iterdir())):
        raise ValueError("旧副本或快捷路径不可用，已保留文件")
    switch(game,src,backup,target,state,undo=True)
    backup.unlink()
    return f"已恢复原目录。迁移目标的文件仍保留在 {target}"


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


def perform(gid,action,folder,state,root,job=None):
    game=installed_games.find_by_game_id(gid)
    if not game or not managed(game):
        raise ValueError("仅支持 DeckyStore 独立安装的游戏")
    src=Path(game["install_dir"])
    if (Path(state)/"move_switch.json").exists():
        raise ValueError("迁移路径切换尚未核对，请先重载插件")
    if action=="undo" and src.parent.resolve()==src.parent:
        return undo_move(game,src,state)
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
        return move(game,src,Path(folder),state,job or Transfer(gid))
    if action=="patch":
        return patch(game,src,Path(folder).resolve(),state)
    raise ValueError("未知操作")
