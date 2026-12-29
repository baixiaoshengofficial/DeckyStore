"""One Decky entry point. Keep v0.6 sessions and download jobs isolated."""
import asyncio
import inspect
import logging

from classic.service import Plugin as Service
from classic.updates import Updates

log = logging.getLogger(__name__)


class ClassicBridge:
    def __init__(self):
        self._lock = asyncio.Lock()
        self._instance = None
        self._closed = False
        self._updates = Updates()

    async def service(self):
        async with self._lock:
            if self._closed:
                raise RuntimeError("插件已停止")
            if self._instance is None:
                instance = Service()
                try:
                    await instance._main()
                except BaseException:
                    await instance._unload()
                    raise
                self._instance = instance
            return self._instance

    async def close(self):
        async with self._lock:
            self._closed = True
            if self._instance:
                await self._instance._unload()
                self._instance = None


def _endpoint(name):
    async def invoke(self, *args, **kwargs):
        try:
            if name in ("rollback_plugin","start_plugin_release_download") and (
                self._maintenance_lock.locked() or self._save_lock.locked() or self._scans or
                any(t.get("status")!="failed" and t.get("import_status")!="complete" for t in self._downloads.values())
            ):
                raise ValueError("请完成主库任务、扫描和存档同步后再更新")
            if hasattr(Updates, name):
                target = self._classic._updates
            else:
                target = await self._classic.service()
            result = await getattr(target, name)(*args, **kwargs)
            if name in ("clear_baidu_login", "clear_baidu_openapi_login"):
                self._forget_personal("百度")
            return result
        except Exception as exc:
            log.exception("Classic operation failed: %s", name)
            return {"status": "error", "message": str(exc), "data": {}}
    invoke.__name__ = "classic_" + name
    return invoke


def with_classic(cls):
    # Generate bound endpoints from the service definition, never a method
    # name supplied in an RPC payload. Private lifecycle methods stay private.
    for name, method in {**vars(Service), **vars(Updates)}.items():
        if not name.startswith("_") and inspect.iscoroutinefunction(method):
            endpoint = _endpoint(name)
            setattr(cls, endpoint.__name__, endpoint)
    return cls
