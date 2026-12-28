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
        # Retain the previous build even if the second rename fails.
        backup = root.with_name(".deckystore-previous")
        if backup.exists():
            if not (backup / ".deckystore-backup").is_file():
                raise FileExistsError("备份目录已被占用")
            shutil.rmtree(backup)
        root.rename(backup)
        try:
            stage.rename(root)
        except BaseException:
            backup.rename(root)
            raise
        (backup / ".deckystore-backup").touch()


class Updates:
    def __init__(self):
        self.release = None
        self.state = {"stage": "idle", "running": False}
        self.lock = asyncio.Lock()

    def _response(self, **data):
        return {"status": "success", "data": {"state": self.state.copy(), **data}}

    async def get_plugin_release_download_status(self):
        return self._response()

    async def check_plugin_release_update(self):
        async with self.lock:
            self.release = None
            feed = os.environ.get("DECKYSTORE_UPDATE_URL")
            if not feed:
                return self._response(checked=False, has_update=False, message="尚未配置 DeckyStore 更新源，请使用 Decky 安装发布包")
            root = Path(decky.DECKY_PLUGIN_DIR)
            current = json.loads((root / "package.json").read_text())["version"]
            async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as session:
                async with session.get(https(feed), allow_redirects=False) as response:
                    response.raise_for_status()
                    payload = await response.json()
            if payload["name"] != "DeckyStore" or not re.fullmatch("[0-9a-f]{64}", payload["sha256"]):
                raise ValueError("无效的 DeckyStore 更新信息")
            https(payload["url"])
            if version(payload["version"]) > version(current):
                self.release = payload
            self.state = dict(stage="ready" if self.release else "idle", running=False,
                              current_version=current, latest_version=payload["version"],
                              asset_name="DeckyStore.zip", has_update=bool(self.release))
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
                        async with session.get(https(release["url"]), allow_redirects=False) as response:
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
