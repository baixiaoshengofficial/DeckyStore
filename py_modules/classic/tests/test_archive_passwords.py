from __future__ import annotations

import importlib
import sys
import types
from pathlib import Path

from classic.tianyi_store import TianyiTaskRecord


def _load_service_module():
    sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))
    return importlib.import_module("classic.tianyi_service")


def _make_task(game_id: str, *, share_ctx=None) -> TianyiTaskRecord:
    return TianyiTaskRecord(
        task_id=f"task-{game_id}",
        gid=f"gid-{game_id}",
        game_id=game_id,
        game_title="Test",
        share_code="",
        share_id="share-1",
        file_id=f"file-{game_id}",
        file_name="archive.rar",
        file_size=1,
        download_dir="/tmp/freedeck-test",
        local_path="/tmp/freedeck-test/archive.rar",
        status="complete",
        progress=100.0,
        speed=0,
        share_ctx=dict(share_ctx or {}),
    )


def test_managed_emulator_catalogs_resolve_default_archive_password() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    service._is_ps1_catalog_game = lambda game_id: game_id == "PS1TEST001"
    service._is_ps2_catalog_game = lambda game_id: game_id == "PS2TEST001"
    service._is_ps3_catalog_game = lambda game_id: game_id == "PS3TEST001"
    service._is_psp_catalog_game = lambda game_id: game_id == "PSPTEST001"
    service._is_3ds_catalog_game = lambda game_id: game_id == "3ds_3dsch129"
    service._is_gba_catalog_game = lambda game_id: game_id == "GBATEST001"
    service._is_md_catalog_game = lambda game_id: game_id == "MDTEST001"
    service._is_nds_catalog_game = lambda game_id: game_id == "NDSTEST001"
    service._is_fc_catalog_game = lambda game_id: game_id == "FCTEST001"

    assert service._resolve_task_archive_password(_make_task("PS1TEST001")) == module.PS1_ARCHIVE_DEFAULT_PASSWORD
    assert service._resolve_task_archive_password(_make_task("PS2TEST001")) == module.PS2_ARCHIVE_DEFAULT_PASSWORD
    assert service._resolve_task_archive_password(_make_task("PS3TEST001")) == module.PS3_ARCHIVE_DEFAULT_PASSWORD
    assert service._resolve_task_archive_password(_make_task("PSPTEST001")) == module.PSP_ARCHIVE_DEFAULT_PASSWORD
    assert service._resolve_task_archive_password(_make_task("3ds_3dsch129")) == module.THREEDS_ARCHIVE_DEFAULT_PASSWORD
    assert service._resolve_task_archive_password(_make_task("GBATEST001")) == module.GBA_ARCHIVE_DEFAULT_PASSWORD
    assert service._resolve_task_archive_password(_make_task("MDTEST001")) == module.MD_ARCHIVE_DEFAULT_PASSWORD
    assert service._resolve_task_archive_password(_make_task("NDSTEST001")) == module.NDS_ARCHIVE_DEFAULT_PASSWORD
    assert service._resolve_task_archive_password(_make_task("FCTEST001")) == module.FC_ARCHIVE_DEFAULT_PASSWORD
    assert service._resolve_task_archive_password(_make_task("SWITCHTEST001")) == ""


def test_task_share_ctx_archive_password_overrides_platform_default() -> None:
    module = _load_service_module()
    service = object.__new__(module.TianyiService)

    service._is_ps1_catalog_game = lambda game_id: game_id == "PS1TEST001"
    service._is_ps2_catalog_game = lambda game_id: False
    service._is_ps3_catalog_game = lambda game_id: False
    service._is_psp_catalog_game = lambda game_id: False
    service._is_3ds_catalog_game = lambda game_id: False
    service._is_gba_catalog_game = lambda game_id: False
    service._is_md_catalog_game = lambda game_id: False
    service._is_nds_catalog_game = lambda game_id: False
    service._is_fc_catalog_game = lambda game_id: False

    task = _make_task("PS1TEST001", share_ctx={"archive_password": "wink-pass"})

    assert service._resolve_task_archive_password(task) == "wink-pass"


def test_compact_task_share_ctx_preserves_archive_password_for_tianyi() -> None:
    module = _load_service_module()

    compact = module._compact_task_share_ctx(
        "tianyi",
        {
            "provider": "tianyi",
            "share_url": "https://cloud.189.cn/t/demo",
            "archive_password": "wink-pass",
        },
        "file-1",
    )

    assert compact == {"archive_password": "wink-pass"}
