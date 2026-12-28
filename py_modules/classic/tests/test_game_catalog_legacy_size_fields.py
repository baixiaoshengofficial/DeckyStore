from __future__ import annotations

import csv
import sys
import types
from pathlib import Path

sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))

from classic.game_catalog import GameCatalog


def test_pc_catalog_uses_legacy_filesize_fields_when_new_size_fields_are_blank(tmp_path: Path) -> None:
    csv_path = tmp_path / "catalog.csv"
    fieldnames = [
        "game_id",
        "title",
        "category_parent",
        "categories",
        "down_url",
        "pwd",
        "openpath",
        "size_bytes",
        "size_text",
        "filesize_z",
        "list_filesize",
        "platform",
        "title_zh",
        "title_en",
        "version",
        "file_name",
    ]
    with csv_path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerow(
            {
                "game_id": "PC100",
                "title": "双人成行/It Takes Two",
                "category_parent": "",
                "categories": "PC",
                "down_url": "https://cloud.189.cn/t/example",
                "pwd": "1234",
                "openpath": "ItTakesTwo.7z",
                "size_bytes": "",
                "size_text": "",
                "filesize_z": "47356464828",
                "list_filesize": "44.1 G",
                "platform": "pc",
                "title_zh": "双人成行",
                "title_en": "It Takes Two",
                "version": "",
                "file_name": "ItTakesTwo.7z",
            }
        )

    catalog = GameCatalog(str(csv_path))
    payload = catalog.list(page=1, page_size=10)

    assert payload["total"] == 1
    item = payload["items"][0]
    assert item["size_bytes"] == 47356464828
    assert item["size_text"] == "44.1 G"
    assert item["variants"][0]["size_bytes"] == 47356464828
    assert item["variants"][0]["size_text"] == "44.1 G"
