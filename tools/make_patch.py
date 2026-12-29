"""Build a file-level DeckyStore patch from two trusted installations."""
import argparse
import json
from pathlib import Path
import shutil
import sys
import tempfile

if not (Path(__file__).resolve().parents[1] / "py_modules/deckystore_native.so").is_file():
    from build_native import build_native
    build_native()

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"py_modules"))
from game_maintenance import digest, files, newer


def build(old,new,dest,gid,current,target):
    if not gid or not newer(current,target):
        raise ValueError("需要游戏 ID 和递增的数字版本号")
    old,new,dest=old.resolve(),new.resolve(),dest.resolve()
    if (dest.exists() or dest.is_relative_to(old) or dest.is_relative_to(new)
            or not old.is_dir() or not new.is_dir()):
        raise ValueError("请选择独立且尚不存在的输出目录")
    before,after=files(old),files(new)
    if before.keys()!=after.keys():
        raise ValueError("包含新增或删除文件，请使用完整安装包")
    changes={}
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        stage=Path(tmp)/"patch"
        for name,value in after.items():
            if before[name]==value:
                continue
            if str(name)=="deckystore-patch.json":
                raise ValueError("保留文件名冲突")
            output=stage/name
            output.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(new/name,output)
            if digest(output)!=value:
                raise ValueError("源文件在构建过程中发生变化")
            changes[str(name)]=dict(before=before[name],after=value)
        if not changes:
            raise ValueError("没有变化")
        manifest={"game_id":gid,"from":current,"to":target,"files":changes}
        (stage/"deckystore-patch.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
        stage.rename(dest)
    return len(changes)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    for name in ("old","new","dest"):
        cli.add_argument(name,type=Path)
    for name in ("gid","current","target"):
        cli.add_argument("--"+name,required=True)
    print(build(**vars(cli.parse_args())),"files")
