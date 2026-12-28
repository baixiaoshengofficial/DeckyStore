from __future__ import annotations

import asyncio

from classic import download_backend
from classic.aria2_manager import Aria2Manager, Aria2Runtime


def test_aria2_manager_reuses_shared_state_for_same_workdir(tmp_path) -> None:
    first = Aria2Manager(plugin_dir=".", work_dir=str(tmp_path))
    second = Aria2Manager(plugin_dir=".", work_dir=str(tmp_path))

    assert first._shared is second._shared
    assert first._runtime_meta_path == second._runtime_meta_path


def test_aria2_manager_runtime_meta_roundtrip(tmp_path) -> None:
    manager = Aria2Manager(plugin_dir=".", work_dir=str(tmp_path))
    runtime = Aria2Runtime(
        process=None,
        rpc_url="http://127.0.0.1:16800/jsonrpc",
        rpc_secret="secret-token",
        binary_path="/tmp/aria2c",
        started_at=123456,
        pid=4321,
        owner_id="owner-a",
    )

    manager._write_runtime_meta(runtime)
    restored = manager._read_runtime_meta()

    assert restored is not None
    assert restored.process is None
    assert restored.rpc_url == runtime.rpc_url
    assert restored.rpc_secret == runtime.rpc_secret
    assert restored.pid == runtime.pid


def test_download_backend_proxies_calls(monkeypatch, tmp_path) -> None:
    calls: list[str] = []

    class FakeAria2Manager:
        def __init__(self, plugin_dir: str, work_dir: str):
            calls.append(f"init:{plugin_dir}:{work_dir}")

        async def ensure_running(self):
            calls.append("ensure_running")
            return {"rpc_url": "http://127.0.0.1:1/jsonrpc", "binary_path": "/tmp/aria2c"}

        async def add_uri(self, **kwargs):
            calls.append(f"add_uri:{kwargs['out_name']}")
            return "gid-1"

        def stop(self):
            calls.append("stop")

    monkeypatch.setattr(download_backend, "Aria2Manager", FakeAria2Manager)

    backend = download_backend.Aria2DownloadBackend(plugin_dir=".", work_dir=str(tmp_path))

    result = asyncio.run(backend.ensure_running())
    gid = asyncio.run(
        backend.add_uri(
            direct_url="https://example.invalid/file.pkg",
            cookie="",
            download_dir=str(tmp_path),
            out_name="file.pkg",
            split=4,
        )
    )
    backend.stop()

    assert result["rpc_url"].startswith("http://127.0.0.1:")
    assert gid == "gid-1"
    assert calls == [
        f"init:.:{tmp_path}",
        "ensure_running",
        "add_uri:file.pkg",
        "stop",
    ]
