"""Non-blocking local catalog fallback and shared refresh requests."""
import asyncio
import csv
import json
import logging
from pathlib import Path
import time

log = logging.getLogger(__name__)


def read_catalog(cache, bundled):
    try:
        games = json.loads(Path(cache).read_text(encoding="utf-8"))
        if isinstance(games, list) and games and all(isinstance(g, dict) for g in games):
            return games
    except (OSError, ValueError):
        pass
    try:
        with Path(bundled).open(encoding="utf-8-sig", newline="") as stream:
            games = []
            for row in csv.DictReader(stream):
                if not row.get("title") or not row.get("down_url"):
                    continue
                row["platform"] = (row.get("platform") or "pc").strip().lower()
                row["genre"] = row.get("categories") or ""
                row["size_text"] = row.get("size_text") or row.get("filesize_z") or ""
                games.append(row)
            return games
    except (OSError, ValueError, csv.Error) as exc:
        log.warning("Bundled catalog unavailable: %s", exc)
        return []


class RefreshQueue:
    def __init__(self):
        self.jobs = {}
        self.next_refresh = {}

    def request(self, key, fetch):
        if key in self.jobs:
            return self.jobs[key]
        if time.monotonic() < self.next_refresh.get(key, 0):
            return None

        async def run():
            ok = False
            try:
                result = await fetch(key)
                ok = bool(result)
                return result
            finally:
                self.next_refresh[key] = time.monotonic() + (300 if ok else 30)
                self.jobs.pop(key, None)

        self.jobs[key] = asyncio.create_task(run())
        return self.jobs[key]

    async def close(self):
        jobs = list(self.jobs.values())
        for job in jobs:
            job.cancel()
        await asyncio.gather(*jobs, return_exceptions=True)


async def fetch_catalog(path):
    """Treat the remote directory as optional. Keep cached rows on bad responses."""
    import os
    from urllib.parse import urlparse
    import aiohttp
    base = os.environ.get("DECKYSTORE_CATALOG_URL", "https://panyiwei.xyz/freedeck-catalog").rstrip("/")
    if not base:
        return []
    if urlparse(base).scheme != "https":
        raise ValueError("目录源需使用 HTTPS")
    timeout = aiohttp.ClientTimeout(total=30 if path == "all" else 8, connect=5)
    async with aiohttp.ClientSession(timeout=timeout) as session:
        async with session.get(f"{base}/{path}.json", allow_redirects=False) as response:
            if response.status != 200:
                raise ValueError(f"目录服务返回 HTTP {response.status}")
            content = bytearray()
            async for chunk in response.content.iter_chunked(262144):
                content.extend(chunk)
                if len(content) > 48 * 1024**2:
                    raise ValueError("目录文件过大")
    data = await asyncio.to_thread(json.loads, content)
    if isinstance(data, dict):
        data = data.get("games", data.get("items"))
    if not isinstance(data, list):
        raise ValueError("无法识别的目录格式")
    return [g for g in data if isinstance(g, dict) and isinstance(g.get("title"), str)
            and isinstance(g.get("platform", ""), str) and g["title"].strip()]
