from __future__ import annotations

from typing import Any, Dict, List, Protocol

from classic.aria2_manager import Aria2Manager


class DownloadBackend(Protocol):
    """下载后端抽象。"""

    async def ensure_running(self) -> Dict[str, str]:
        ...

    async def add_uri(
        self,
        direct_url: str,
        cookie: str,
        download_dir: str,
        out_name: str,
        split: int,
        max_connection_per_server: int = 16,
        min_split_size: str = "1M",
        disk_cache: str = "",
        disable_ipv6: bool = False,
        referer: str = "",
        user_agent: str = "",
        extra_headers: Dict[str, str] | None = None,
    ) -> str:
        ...

    async def change_global_options(self, options: Dict[str, str]) -> None:
        ...

    async def get_uris(self, gid: str) -> List[str]:
        ...

    async def replace_uri(self, gid: str, direct_url: str) -> None:
        ...

    async def tell_status(self, gid: str) -> Dict[str, Any]:
        ...

    async def list_downloads(self, stopped_limit: int = 200) -> List[Dict[str, Any]]:
        ...

    async def pause(self, gid: str) -> None:
        ...

    async def resume(self, gid: str) -> None:
        ...

    async def remove(self, gid: str) -> None:
        ...

    def stop(self) -> None:
        ...


class Aria2DownloadBackend:
    """aria2 下载后端适配器。"""

    def __init__(self, plugin_dir: str, work_dir: str):
        self._manager = Aria2Manager(plugin_dir=plugin_dir, work_dir=work_dir)

    async def ensure_running(self) -> Dict[str, str]:
        return await self._manager.ensure_running()

    async def add_uri(
        self,
        direct_url: str,
        cookie: str,
        download_dir: str,
        out_name: str,
        split: int,
        max_connection_per_server: int = 16,
        min_split_size: str = "1M",
        disk_cache: str = "",
        disable_ipv6: bool = False,
        referer: str = "",
        user_agent: str = "",
        extra_headers: Dict[str, str] | None = None,
    ) -> str:
        return await self._manager.add_uri(
            direct_url=direct_url,
            cookie=cookie,
            download_dir=download_dir,
            out_name=out_name,
            split=split,
            max_connection_per_server=max_connection_per_server,
            min_split_size=min_split_size,
            disk_cache=disk_cache,
            disable_ipv6=disable_ipv6,
            referer=referer,
            user_agent=user_agent,
            extra_headers=extra_headers,
        )

    async def change_global_options(self, options: Dict[str, str]) -> None:
        await self._manager.change_global_options(options)

    async def get_uris(self, gid: str) -> List[str]:
        return await self._manager.get_uris(gid)

    async def replace_uri(self, gid: str, direct_url: str) -> None:
        await self._manager.replace_uri(gid, direct_url)

    async def tell_status(self, gid: str) -> Dict[str, Any]:
        return await self._manager.tell_status(gid)

    async def list_downloads(self, stopped_limit: int = 200) -> List[Dict[str, Any]]:
        return await self._manager.list_downloads(stopped_limit=stopped_limit)

    async def pause(self, gid: str) -> None:
        await self._manager.pause(gid)

    async def resume(self, gid: str) -> None:
        await self._manager.resume(gid)

    async def remove(self, gid: str) -> None:
        await self._manager.remove(gid)

    def stop(self) -> None:
        self._manager.stop()
