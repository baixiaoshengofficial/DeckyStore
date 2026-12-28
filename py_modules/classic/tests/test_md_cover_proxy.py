from __future__ import annotations

import asyncio
import importlib
import sys
import types
from pathlib import Path


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def _load_http_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_http")


def test_md_cover_proxy_download_uses_md_pipeline() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)
    captured: dict[str, object] = {}

    service.catalog = types.SimpleNamespace(
        get_by_game_id=lambda game_id: types.SimpleNamespace(
            game_id=game_id,
            platform="md",
            category_parent="md",
            title="Sonic The Hedgehog",
            title_en="Sonic The Hedgehog",
            title_zh="索尼克",
            file_name="Sonic The Hedgehog.md",
            raw_title="Sonic The Hedgehog",
            openpath="Sonic The Hedgehog.md",
            square_cover_url="https://example.com/md/sonic.png",
            cover_url="",
        )
    )
    service._find_cached_emulator_cover_path = lambda platform, game_id: ""
    service._load_cached_emulator_cover_placeholder = lambda platform, game_id, ttl_seconds=0: None
    service._clear_emulator_cover_placeholder_cache = lambda platform, game_id: None
    service._cache_emulator_cover_placeholder = lambda platform, game_id, payload: None
    service._build_emulator_cover_placeholder_image = lambda platform, title: (b"placeholder", "image/png")
    service._md_cover_inflight = {}
    service._md_cover_inflight_lock = asyncio.Lock()
    service._md_cover_fetch_semaphore = asyncio.Semaphore(8)

    async def _download_and_cache_emulator_cover_candidates(**kwargs):
        captured.update(kwargs)
        return b"image-bytes", "image/png"

    service._download_and_cache_emulator_cover_candidates = _download_and_cache_emulator_cover_candidates

    payload, content_type = asyncio.run(service.get_md_cover_image("MD100"))

    assert payload == b"image-bytes"
    assert content_type == "image/png"
    assert captured["platform"] == "md"
    assert captured["game_id"] == "MD100"
    assert captured["semaphore"] is service._md_cover_fetch_semaphore
    assert list(captured["source_urls"])[0] == "https://example.com/md/sonic.png"


def test_setup_routes_registers_md_cover_proxy_route() -> None:
    module = _load_http_module()
    app = module.web.Application()
    module.setup_routes(app, plugin=types.SimpleNamespace())

    registered_paths = {resource.canonical for resource in app.router.resources()}
    assert "/api/tianyi/emulator/md/cover-image" in registered_paths
