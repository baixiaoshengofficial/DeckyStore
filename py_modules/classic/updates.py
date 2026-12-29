"""Install only a DeckyStore build from the operator's configured release feed."""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import tempfile
from urllib.parse import urlparse
import zipfile

import aiohttp
import decky


def version(value):
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", str(value)):
        raise ValueError("无效的版本号")
    return tuple(map(int, value.split(".")))


def https(url):
    if urlparse(url).scheme != "https" or not urlparse(url).hostname:
        raise ValueError("更新地址必须使用 HTTPS")
    return url


REPO = "baixiaoshengofficial/DeckyStore"
FEED = f"https://api.github.com/repos/{REPO}/releases?per_page=30"


def github_release(rows):
    candidates = []
    for row in rows:
        tag = row.get("tag_name","")
        match = re.fullmatch(r"deckystore-v(\d+\.\d+\.\d+)",tag)
        if not match or row.get("draft"):
            continue
        number = match.group(1)
        name = f"DeckyStore-{number}.zip"
        url = f"https://github.com/{REPO}/releases/download/{tag}/{name}"
        for asset in row.get("assets",[]):
            digest = asset.get("digest") or ""
            if (asset.get("name")==name and asset.get("browser_download_url")==url and
                    re.fullmatch(r"sha256:[a-f0-9]{64}",digest)):
                candidates.append(dict(name="DeckyStore", version=number, url=url, sha256=digest[7:]))
    if not candidates:
        raise ValueError("没有找到带 SHA-256 校验值的发布包")
    return max(candidates,key=lambda row:version(row["version"]))


def validate_tree(path):
    if path.is_symlink() or json.loads((path/"plugin.json").read_text())["name"]!="DeckyStore":
        raise ValueError("插件目录无效")
    compile((path/"main.py").read_bytes(),"main.py","exec")
    if not (path/"dist/index.js").stat().st_size:
        raise ValueError("前端文件为空")
    return json.loads((path/"package.json").read_text())["version"]


def rollback(root):
    backup=root.with_name(".deckystore-previous")
    if not (backup/".deckystore-backup").is_file() or root.is_symlink():
        raise ValueError("没有可用的上一个版本")
    previous=validate_tree(backup)
    with tempfile.TemporaryDirectory(dir=root.parent) as tmp:
        hold=Path(tmp)/"current"
        root.rename(hold)
        try:
            backup.rename(root)
        except BaseException:
            hold.rename(root)
            raise
        try:
            hold.rename(backup)
        except BaseException:
            root.rename(backup)
            hold.rename(root)
            raise
        (root/".deckystore-backup").unlink(missing_ok=True)
        (backup/".deckystore-backup").touch()
    return previous


def install(root, archive, release):
    with archive.open("rb") as stream:
        actual = hashlib.file_digest(stream, "sha256").hexdigest()
    if actual != release["sha256"]:
        raise ValueError("更新包校验失败")
    with tempfile.TemporaryDirectory(dir=root.parent, prefix=".deckystore-") as tmp:
        stage = Path(tmp) / "DeckyStore"
        with zipfile.ZipFile(archive) as z:
            if sum(i.file_size for i in z.infolist()) > 512 * 1024**2:
                raise ValueError("更新包解压后过大")
            for item in z.infolist():
                parts = Path(item.filename).parts
                if not parts or parts[0] != "DeckyStore" or ".." in parts or stat.S_ISLNK(item.external_attr >> 16):
                    raise ValueError("无效的更新路径")
                path = Path(z.extract(item, tmp))
                if not item.is_dir() and item.external_attr >> 16 & 0o111:
                    path.chmod(0o755)
        metadata = json.loads((stage / "package.json").read_text())
        if (json.loads((stage / "plugin.json").read_text())["name"] != "DeckyStore"
                or metadata["version"] != release["version"]
                or not all((stage / f).is_file() for f in ("main.py", "dist/index.js", "py_modules/classic/bridge.py"))):
            raise ValueError("更新包与 DeckyStore 不匹配")
        validate_tree(stage)
        if root.is_symlink():
            raise ValueError("请用 Decky Loader 更新链接目录")
        # Retain the previous build even if the second rename fails.
        backup = root.with_name(".deckystore-previous")
        if backup.exists():
            if backup.is_symlink() or not (backup / ".deckystore-backup").is_file():
                raise FileExistsError("备份目录已被占用")
            shutil.rmtree(backup)
        root.rename(backup)
        try:
            stage.rename(root)
            validate_tree(root)
            (backup / ".deckystore-backup").touch()
        except BaseException:
            if root.exists():
                root.rename(stage)
            backup.rename(root)
            raise


class Updates:
    def __init__(self):
        self.release = None
        self.state = {"stage": "idle", "running": False}
        self.lock = asyncio.Lock()

    def _response(self, **data):
        return {"status": "success", "data": {"state": self.state.copy(), **data}}

    async def rollback_plugin(self):
        async with self.lock:
            previous=await asyncio.to_thread(rollback,Path(decky.DECKY_PLUGIN_DIR))
            self.release=None
            self.state=dict(stage="completed",running=False)
            return self._response(message=f"已切换至 {previous}，请重载 Decky 插件")

    async def get_plugin_release_download_status(self):
        return self._response()

    async def check_plugin_release_update(self):
        async with self.lock:
            self.release = None
            feed = os.environ.get("DECKYSTORE_UPDATE_URL",FEED)
            if not feed:
                return self._response(checked=False, has_update=False, message="尚未配置 DeckyStore 更新源，请使用 Decky 安装发布包")
            root = Path(decky.DECKY_PLUGIN_DIR)
            current = json.loads((root / "package.json").read_text())["version"]
            async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as session:
                async with session.get(https(feed), allow_redirects=False) as response:
                    response.raise_for_status()
                    payload = await response.json()
            if feed==FEED:
                payload=github_release(payload)
            if payload["name"] != "DeckyStore" or not re.fullmatch("[0-9a-f]{64}", payload["sha256"]):
                raise ValueError("无效的 DeckyStore 更新信息")
            https(payload["url"])
            if version(payload["version"]) > version(current):
                self.release = payload
            self.state = dict(stage="ready" if self.release else "idle", running=False,
                              current_version=current, latest_version=payload["version"],
                              asset_name=Path(urlparse(payload["url"]).path).name, has_update=bool(self.release),
                              release_name="GitHub · 含预发布版" if feed==FEED else "自定义更新源")
            return self._response(checked=True, has_update=bool(self.release),
                                  current_version=current, latest_version=payload["version"])

    async def start_plugin_release_download(self, payload=None):
        async with self.lock:
            release = self.release
            if not release:
                raise RuntimeError("请先检查更新")
            self.state.update(running=True, stage="downloading", downloaded_bytes=0)
            try:
                with tempfile.TemporaryDirectory() as tmp:
                    archive = Path(tmp) / "update.zip"
                    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=300)) as session:
                        async with session.get(https(release["url"]), allow_redirects=release["url"].startswith(f"https://github.com/{REPO}/releases/download/")) as response:
                            https(str(response.url))
                            if response.status != 200:
                                raise RuntimeError(f"更新下载失败 HTTP {response.status}")
                            self.state.update(total_bytes=response.content_length or 0)
                            with archive.open("wb") as stream:
                                async for chunk in response.content.iter_chunked(262144):
                                    if stream.tell() + len(chunk) > 160 * 1024**2:
                                        raise ValueError("更新包过大")
                                    stream.write(chunk)
                                    self.state.update(downloaded_bytes=stream.tell())
                    await asyncio.to_thread(install, Path(decky.DECKY_PLUGIN_DIR), archive, release)
                self.release = None
                self.state.update(stage="completed", message="安装完成，请重启 Decky", progress=100)
            except Exception as exc:
                self.state.update(stage="error", message=str(exc))
                raise
            finally:
                self.state.update(running=False)
            return self._response(started=True, message=self.state["message"])
