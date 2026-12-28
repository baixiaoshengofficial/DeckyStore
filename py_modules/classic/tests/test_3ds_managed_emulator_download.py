from __future__ import annotations

import asyncio
import importlib
import sys
import types
from pathlib import Path


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def test_3ds_download_delegates_to_managed_emulator_pipeline() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    adapter = importlib.import_module("classic.emulator_adapters").ThreeDsEmulatorAdapter()
    captured: dict[str, object] = {}

    service._get_3ds_emulator_adapter = lambda: adapter

    async def _download_managed_emulator_package(**kwargs):
        captured.update(kwargs)
        return {"message": "ok"}

    service._download_managed_emulator_package = _download_managed_emulator_package

    result = asyncio.run(
        service.download_3ds_emulator(
            download_dir="/tmp/freedeck-downloads",
            install_dir="/tmp/freedeck-installed",
        )
    )

    assert result == {"message": "ok"}
    assert captured["source_name"] == "3ds"
    assert captured["display_name"] == "3DS 模拟器"
    assert captured["download_dir"] == "/tmp/freedeck-downloads"
    assert captured["install_dir"] == "/tmp/freedeck-installed"
    assert captured["adapter"] is adapter
