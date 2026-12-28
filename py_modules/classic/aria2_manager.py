# aria2_manager.py - aria2 进程与 RPC 管理
#
# 该模块负责启动 aria2、执行 RPC、同步状态。

from __future__ import annotations

import os
import platform
import shutil
import socket
import subprocess
import threading
import time
import uuid
import asyncio
import json
from dataclasses import dataclass
from pathlib import Path
from typing import IO, Any, Dict, List, Optional

try:
    import fcntl
except Exception:  # pragma: no cover - Windows fallback
    fcntl = None  # type: ignore[assignment]

import aiohttp

from classic import config


ARIA2_DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64; Valve Steam Gamepad/Steam Deck Stable) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0.6478.183 Safari/537.36"
)
ARIA2_MAX_FILE_NOT_FOUND = "12"


@dataclass
class Aria2Runtime:
    """运行中的 aria2 信息。"""

    process: Optional[subprocess.Popen]
    rpc_url: str
    rpc_secret: str
    binary_path: str
    started_at: int
    pid: int = 0
    owner_id: str = ""


@dataclass
class _SharedRuntimeState:
    """同一 work_dir 在进程内共享一个 aria2 运行时。"""

    lock: threading.RLock
    runtime: Optional[Aria2Runtime] = None
    owns_runtime: bool = False
    owner_id: str = ""
    owner_lock_fp: Optional[IO[str]] = None


class Aria2Error(RuntimeError):
    """aria2 相关异常。"""


def _pick_free_port() -> int:
    """申请本机空闲端口。"""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _is_alive(proc: Optional[subprocess.Popen]) -> bool:
    """判断进程是否仍在运行。"""
    return bool(proc and proc.poll() is None)


def _now_ts() -> int:
    """返回当前秒级时间戳。"""
    return int(time.time())


class Aria2Manager:
    """aria2 进程管理器。"""

    _shared_states: Dict[str, _SharedRuntimeState] = {}
    _shared_states_lock = threading.RLock()

    def __init__(self, plugin_dir: str, work_dir: str):
        self._plugin_dir = plugin_dir
        self._work_dir = os.path.realpath(work_dir)
        self._instance_id = uuid.uuid4().hex
        self._runtime_meta_path = os.path.join(self._work_dir, "aria2.runtime.json")
        self._runtime_lock_path = os.path.join(self._work_dir, "aria2.owner.lock")
        with self._shared_states_lock:
            shared = self._shared_states.get(self._work_dir)
            if shared is None:
                shared = _SharedRuntimeState(lock=threading.RLock())
                self._shared_states[self._work_dir] = shared
        self._shared = shared

    def _resolve_binary_path(self) -> str:
        """优先解析内置 aria2，可回退系统命令。"""
        env_path = (os.getenv("FRIENDECK_ARIA2_BIN") or "").strip()
        if env_path and os.path.isfile(env_path):
            return env_path

        root = Path(self._plugin_dir)
        machine = platform.machine().lower()
        candidates: List[Path] = []

        if machine in {"x86_64", "amd64"}:
            candidates.append(root / "defaults" / "aria2" / "linux-x64" / "aria2c")
        if machine in {"aarch64", "arm64"}:
            candidates.append(root / "defaults" / "aria2" / "linux-arm64" / "aria2c")

        candidates.extend(
            [
                root / "defaults" / "aria2" / "aria2c",
                root / "defaults" / "aria2c",
            ]
        )

        for candidate in candidates:
            if candidate.is_file():
                return str(candidate)

        system_path = shutil.which("aria2c")
        if system_path:
            return system_path
        raise Aria2Error("下载组件不可用，未找到内置 aria2 或系统 aria2c")

    def _start_process(self) -> Aria2Runtime:
        """启动 aria2 进程。"""
        binary_path = self._resolve_binary_path()
        os.makedirs(self._work_dir, exist_ok=True)
        try:
            mode = os.stat(binary_path).st_mode
            if mode & 0o111 == 0:
                os.chmod(binary_path, mode | 0o755)
        except Exception:
            # 权限设置失败不立即中断，让后续启动给出真实报错。
            pass

        port = _pick_free_port()
        rpc_secret = uuid.uuid4().hex
        session_file = os.path.join(self._work_dir, "aria2.session")
        input_file = session_file if os.path.exists(session_file) else "/dev/null"

        ca_cert = ""
        for candidate in (
            "/etc/ssl/certs/ca-certificates.crt",
            "/etc/pki/tls/certs/ca-bundle.crt",
            "/etc/ssl/cert.pem",
        ):
            try:
                if os.path.isfile(candidate):
                    ca_cert = candidate
                    break
            except Exception:
                continue

        args = [
            binary_path,
            "--enable-rpc=true",
            "--rpc-listen-all=false",
            "--rpc-allow-origin-all=true",
            "--rpc-listen-port",
            str(port),
            "--rpc-secret",
            rpc_secret,
            "--dir",
            self._work_dir,
            "--continue=true",
            "--max-concurrent-downloads=3",
            "--file-allocation=none",
            "--check-certificate=true",
            "--connect-timeout=10",
            "--timeout=60",
            "--retry-wait=5",
            "--max-tries=10",
            f"--max-file-not-found={ARIA2_MAX_FILE_NOT_FOUND}",
            "--max-connection-per-server=4",
            "--input-file",
            input_file,
            "--save-session",
            session_file,
            "--save-session-interval=15",
            "--auto-file-renaming=false",
            "--allow-overwrite=true",
            "--daemon=false",
            "--summary-interval=0",
            "--log",
            os.path.join(self._work_dir, "aria2.log"),
            "--log-level=notice",
        ]
        if ca_cert:
            args.extend(["--ca-certificate", ca_cert])

        proc = subprocess.Popen(
            args,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            cwd=self._work_dir,
        )

        runtime = Aria2Runtime(
            process=proc,
            rpc_url=f"http://127.0.0.1:{port}/jsonrpc",
            rpc_secret=rpc_secret,
            binary_path=binary_path,
            started_at=_now_ts(),
            pid=int(getattr(proc, "pid", 0) or 0),
            owner_id=self._instance_id,
        )
        return runtime

    def _read_runtime_meta(self) -> Optional[Aria2Runtime]:
        """读取共享运行时元数据，供非 owner 进程复用。"""
        try:
            with open(self._runtime_meta_path, "r", encoding="utf-8") as handle:
                payload = json.load(handle)
        except Exception:
            return None
        if not isinstance(payload, dict):
            return None
        rpc_url = str(payload.get("rpc_url", "") or "").strip()
        rpc_secret = str(payload.get("rpc_secret", "") or "").strip()
        binary_path = str(payload.get("binary_path", "") or "").strip()
        if not rpc_url or not rpc_secret:
            return None
        return Aria2Runtime(
            process=None,
            rpc_url=rpc_url,
            rpc_secret=rpc_secret,
            binary_path=binary_path,
            started_at=int(payload.get("started_at") or 0),
            pid=int(payload.get("pid") or 0),
            owner_id=str(payload.get("owner_id", "") or ""),
        )

    def _write_runtime_meta(self, runtime: Aria2Runtime) -> None:
        """持久化 aria2 运行时元数据，便于其他 manager 复用。"""
        os.makedirs(self._work_dir, exist_ok=True)
        payload = {
            "rpc_url": runtime.rpc_url,
            "rpc_secret": runtime.rpc_secret,
            "binary_path": runtime.binary_path,
            "started_at": int(runtime.started_at or 0),
            "pid": int(runtime.pid or 0),
            "owner_id": str(runtime.owner_id or ""),
        }
        tmp_path = f"{self._runtime_meta_path}.tmp"
        with open(tmp_path, "w", encoding="utf-8") as handle:
            json.dump(payload, handle, ensure_ascii=False)
        os.replace(tmp_path, self._runtime_meta_path)

    def _clear_runtime_meta(self) -> None:
        """清理持久化运行时元数据。"""
        try:
            os.remove(self._runtime_meta_path)
        except FileNotFoundError:
            pass
        except Exception:
            pass

    def _attach_to_existing_runtime(self) -> Optional[Aria2Runtime]:
        """从共享元数据附着到已有 aria2 实例。"""
        runtime = self._read_runtime_meta()
        if runtime is None:
            return None
        with self._shared.lock:
            self._shared.runtime = runtime
            self._shared.owns_runtime = False
        return runtime

    def _try_claim_runtime(self) -> bool:
        """尝试声明 work_dir 级 aria2 运行时所有权。"""
        os.makedirs(self._work_dir, exist_ok=True)
        with self._shared.lock:
            if self._shared.owns_runtime and self._shared.owner_lock_fp is not None:
                return True
            try:
                lock_fp = open(self._runtime_lock_path, "a+", encoding="utf-8")
            except Exception as exc:
                raise Aria2Error(f"无法创建下载运行时锁文件: {exc}") from exc
            if fcntl is None:
                self._shared.owner_lock_fp = lock_fp
                self._shared.owns_runtime = True
                self._shared.owner_id = self._instance_id
                return True
            try:
                fcntl.flock(lock_fp.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                lock_fp.close()
                return False
            except Exception as exc:
                lock_fp.close()
                raise Aria2Error(f"无法获取下载运行时锁: {exc}") from exc
            self._shared.owner_lock_fp = lock_fp
            self._shared.owns_runtime = True
            self._shared.owner_id = self._instance_id
            return True

    def _release_runtime_claim(self) -> None:
        """释放当前 work_dir 的 aria2 运行时所有权。"""
        with self._shared.lock:
            lock_fp = self._shared.owner_lock_fp
            self._shared.owner_lock_fp = None
            self._shared.owns_runtime = False
            self._shared.owner_id = ""
        if lock_fp is not None:
            try:
                if fcntl is not None:
                    fcntl.flock(lock_fp.fileno(), fcntl.LOCK_UN)
            except Exception:
                pass
            try:
                lock_fp.close()
            except Exception:
                pass

    def _runtime_looks_alive(self, runtime: Optional[Aria2Runtime]) -> bool:
        """本地快速判断运行时是否仍可能可用。"""
        if runtime is None:
            return False
        if runtime.process is None:
            return True
        return _is_alive(runtime.process)

    def _owned_runtime_looks_alive(self, runtime: Optional[Aria2Runtime]) -> bool:
        """owner 侧必须持有本地进程句柄，不能把附着元数据误判为存活。"""
        return bool(runtime and runtime.process is not None and _is_alive(runtime.process))

    async def _rpc_call(self, method: str, params: Optional[List[Any]] = None) -> Any:
        """调用 aria2 JSON-RPC。"""
        with self._shared.lock:
            runtime = self._shared.runtime
        if runtime is None or not self._runtime_looks_alive(runtime):
            raise Aria2Error("aria2 未运行")

        payload: Dict[str, Any] = {
            "jsonrpc": "2.0",
            "id": str(_now_ts()),
            "method": method,
            "params": [f"token:{runtime.rpc_secret}"] + (params or []),
        }
        timeout = aiohttp.ClientTimeout(total=12)
        async with aiohttp.ClientSession(timeout=timeout) as session:
            async with session.post(runtime.rpc_url, json=payload) as resp:
                if resp.status >= 400:
                    text = (await resp.text())[:240]
                    raise Aria2Error(f"aria2 rpc 请求失败 status={resp.status} body={text}")
                try:
                    data = await resp.json(content_type=None)
                except Exception as exc:
                    text = (await resp.text())[:240]
                    raise Aria2Error(f"aria2 rpc 解析失败: {exc}; body={text}") from exc

        if not isinstance(data, dict):
            raise Aria2Error("aria2 rpc 响应格式异常")
        if data.get("error"):
            err = data.get("error")
            if isinstance(err, dict):
                message = str(err.get("message", "unknown"))
                code = err.get("code")
                raise Aria2Error(f"aria2 rpc 错误 code={code} message={message}")
            raise Aria2Error("aria2 rpc 返回错误")
        return data.get("result")

    async def ensure_running(self) -> Dict[str, str]:
        """确保 aria2 可用，必要时自动启动。"""
        with self._shared.lock:
            runtime = self._shared.runtime

        if self._runtime_looks_alive(runtime):
            try:
                await self._rpc_call("aria2.getVersion", [])
                return {
                    "rpc_url": runtime.rpc_url,
                    "binary_path": runtime.binary_path,
                }
            except Exception:
                # 健康检查失败时重启进程。
                pass

        for _ in range(5):
            runtime = self._attach_to_existing_runtime()
            if runtime is None:
                break
            try:
                await self._rpc_call("aria2.getVersion", [])
                return {
                    "rpc_url": runtime.rpc_url,
                    "binary_path": runtime.binary_path,
                }
            except Exception:
                await _sleep_short()

        if not self._try_claim_runtime():
            last_error = "aria2 已被其他下载运行时占用，但共享元数据尚未就绪"
            for _ in range(25):
                runtime = self._attach_to_existing_runtime()
                if runtime is not None:
                    try:
                        await self._rpc_call("aria2.getVersion", [])
                        return {
                            "rpc_url": runtime.rpc_url,
                            "binary_path": runtime.binary_path,
                        }
                    except Exception as exc:
                        last_error = str(exc)
                await _sleep_short()
            raise Aria2Error(f"下载组件不可用，无法附着已有 aria2 实例: {last_error}")

        with self._shared.lock:
            runtime = self._shared.runtime
            if not (self._shared.owns_runtime and self._owned_runtime_looks_alive(runtime)):
                runtime = self._start_process()
                self._shared.runtime = runtime
                self._shared.owns_runtime = True
                self._shared.owner_id = self._instance_id
                self._write_runtime_meta(runtime)

        # 启动后最多等待约 5 秒。
        last_error = ""
        for _ in range(25):
            try:
                await self._rpc_call("aria2.getVersion", [])
                return {
                    "rpc_url": runtime.rpc_url,
                    "binary_path": runtime.binary_path,
                }
            except Exception as exc:
                last_error = str(exc)
                await _sleep_short()

        with self._shared.lock:
            owned_runtime = self._shared.runtime
        if owned_runtime is runtime and self._shared.owns_runtime:
            self.stop()
        raise Aria2Error(f"下载组件不可用，aria2 启动失败: {last_error}")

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
        extra_headers: Optional[Dict[str, str]] = None,
    ) -> str:
        """创建下载任务并返回 gid。"""
        split = max(1, min(64, int(split)))
        max_conn = max(1, min(4, int(max_connection_per_server or 1)))
        min_split_size = str(min_split_size or "1M").strip() or "1M"
        disk_cache = str(disk_cache or "").strip()
        await self.ensure_running()
        # 某些 aria2 版本对 per-task 选项的覆盖行为不一致，这里尽量同步全局上限。
        try:
            global_options = {
                "max-connection-per-server": str(max_conn),
                "max-file-not-found": ARIA2_MAX_FILE_NOT_FOUND,
                "disable-ipv6": "true" if bool(disable_ipv6) else "false",
            }
            if disk_cache:
                global_options["disk-cache"] = disk_cache
            await self._rpc_call(
                "aria2.changeGlobalOption",
                [
                    global_options,
                ],
            )
        except Exception:
            pass
        ref = str(referer or "").strip() or "https://cloud.189.cn/"
        ua = str(user_agent or "").strip() or ARIA2_DEFAULT_USER_AGENT
        header_map: Dict[str, str] = {
            "User-Agent": ua,
            "Referer": ref,
        }
        cookie_text = (cookie or "").strip()
        if cookie_text:
            header_map["Cookie"] = cookie_text
        for key, value in dict(extra_headers or {}).items():
            normalized_key = str(key or "").strip()
            normalized_value = str(value or "").strip()
            if not normalized_key or not normalized_value:
                continue
            header_map[normalized_key] = normalized_value
        headers: List[str] = [f"{key}: {value}" for key, value in header_map.items()]
        options = {
            "dir": download_dir,
            "out": out_name,
            "header": headers,
            "split": str(split),
            "max-connection-per-server": str(min(split, max_conn)),
            "min-split-size": min_split_size,
            "continue": "true",
            "allow-overwrite": "true",
            "auto-file-renaming": "false",
            "connect-timeout": "10",
            "timeout": "60",
            "retry-wait": "5",
            "max-tries": "10",
            "max-file-not-found": ARIA2_MAX_FILE_NOT_FOUND,
        }
        result = await self._rpc_call("aria2.addUri", [[direct_url], options])
        gid = str(result or "").strip()
        if not gid:
            raise Aria2Error("aria2.addUri 返回空 gid")
        return gid

    async def change_global_options(self, options: Dict[str, str]) -> None:
        """变更 aria2 全局选项（用于网络环境调整等）。"""
        safe_options: Dict[str, str] = {}
        for key, value in (options or {}).items():
            k = str(key or "").strip()
            if not k:
                continue
            safe_options[k] = str(value if value is not None else "").strip()
        if not safe_options:
            return
        await self.ensure_running()
        await self._rpc_call("aria2.changeGlobalOption", [safe_options])

    async def get_uris(self, gid: str) -> List[str]:
        """获取任务 URI 列表。"""
        result = await self._rpc_call("aria2.getUris", [gid])
        if not isinstance(result, list):
            raise Aria2Error("aria2.getUris 返回格式异常")
        uris: List[str] = []
        for item in result:
            if not isinstance(item, dict):
                continue
            uri = str(item.get("uri", "") or "").strip()
            if uri:
                uris.append(uri)
        return uris

    async def replace_uri(self, gid: str, direct_url: str) -> None:
        """替换任务直链（用于切线路/重取直链）。"""
        url = str(direct_url or "").strip()
        if not url:
            raise Aria2Error("replace_uri 直链为空")
        uris = []
        try:
            uris = await self.get_uris(gid)
        except Exception:
            uris = []
        # fileIndex 从 1 开始；单文件下载通常为 1。
        await self._rpc_call("aria2.changeUri", [gid, 1, uris, [url], 0])

    async def tell_status(self, gid: str) -> Dict[str, Any]:
        """查询任务状态。"""
        keys = ["status", "totalLength", "completedLength", "downloadSpeed", "errorMessage", "errorCode"]
        result = await self._rpc_call("aria2.tellStatus", [gid, keys])
        if not isinstance(result, dict):
            raise Aria2Error("aria2.tellStatus 返回格式异常")
        return result

    async def list_downloads(self, stopped_limit: int = 200) -> List[Dict[str, Any]]:
        """列出 aria2 中的任务，供启动恢复和 gid 重新绑定使用。"""
        keys = [
            "gid",
            "status",
            "totalLength",
            "completedLength",
            "downloadSpeed",
            "errorMessage",
            "errorCode",
            "files",
        ]
        active = await self._rpc_call("aria2.tellActive", [keys])
        waiting = await self._rpc_call("aria2.tellWaiting", [0, 1000, keys])
        stopped = await self._rpc_call("aria2.tellStopped", [0, max(0, int(stopped_limit or 0)), keys])

        merged: List[Dict[str, Any]] = []
        for group in (active, waiting, stopped):
            if not isinstance(group, list):
                continue
            for item in group:
                if isinstance(item, dict):
                    merged.append(item)
        return merged

    async def pause(self, gid: str) -> None:
        """暂停任务。"""
        await self._rpc_call("aria2.forcePause", [gid])

    async def resume(self, gid: str) -> None:
        """恢复任务。"""
        await self._rpc_call("aria2.unpause", [gid])

    async def remove(self, gid: str) -> None:
        """移除任务。"""
        try:
            await self._rpc_call("aria2.remove", [gid])
        except Exception:
            pass
        try:
            await self._rpc_call("aria2.removeDownloadResult", [gid])
        except Exception:
            pass

    def stop(self) -> None:
        """停止 aria2 进程。"""
        with self._shared.lock:
            runtime = self._shared.runtime
            owns_runtime = self._shared.owns_runtime
            self._shared.runtime = None
        if owns_runtime and runtime and runtime.process and _is_alive(runtime.process):
            try:
                runtime.process.terminate()
                runtime.process.wait(timeout=2.0)
            except Exception:
                try:
                    runtime.process.kill()
                except Exception:
                    pass
        if owns_runtime:
            self._clear_runtime_meta()
            self._release_runtime_claim()


async def _sleep_short() -> None:
    """短暂等待，避免启动探测忙等。"""
    await asyncio.sleep(0.2)
