from __future__ import annotations

import csv
import sys
import types
from pathlib import Path

sys.modules.setdefault("decky", types.SimpleNamespace(DECKY_PLUGIN_DIR=str(Path(".").resolve())))

from classic.game_catalog import GameCatalog


def _write_catalog(path: Path, rows: list[dict[str, object]]) -> None:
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
        "platform",
        "title_zh",
        "title_en",
        "version",
        "file_name",
    ]
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        for row in rows:
            writer.writerow(row)


def test_ps2_multi_disc_entries_group_into_single_item(tmp_path: Path) -> None:
    csv_path = tmp_path / "catalog.csv"
    _write_catalog(
        csv_path,
        [
            {
                "game_id": "PS2CH100",
                "title": "异度传说3 A盘/Xenosaga Episode III: Also sprach Zarathustra",
                "category_parent": "ps2",
                "categories": "角色扮演",
                "down_url": "https://cloud.189.cn/t/example1",
                "pwd": "1234",
                "openpath": "PS2CH100.rar",
                "size_bytes": "100",
                "size_text": "100 B",
                "platform": "ps2",
                "title_zh": "异度传说3 A盘",
                "title_en": "Xenosaga Episode III: Also sprach Zarathustra",
                "version": "简 | XS汉化组",
                "file_name": "PS2CH100.rar",
            },
            {
                "game_id": "PS2CH101",
                "title": "异度传说3 B盘/Xenosaga Episode III: Also sprach Zarathustra",
                "category_parent": "ps2",
                "categories": "角色扮演",
                "down_url": "https://cloud.189.cn/t/example1",
                "pwd": "1234",
                "openpath": "PS2CH101.rar",
                "size_bytes": "200",
                "size_text": "200 B",
                "platform": "ps2",
                "title_zh": "异度传说3 B盘",
                "title_en": "Xenosaga Episode III: Also sprach Zarathustra",
                "version": "简 | XS汉化组",
                "file_name": "PS2CH101.rar",
            },
        ],
    )

    catalog = GameCatalog(str(csv_path))
    payload = catalog.list_ps2(page=1, page_size=20)

    assert payload["total"] == 1
    item = payload["items"][0]
    assert item["multi_disc"] is True
    assert item["disc_count"] == 2
    assert item["size_bytes"] == 300
    assert item["related_game_ids"] == ["PS2CH100", "PS2CH101"]

    grouped = catalog.get_group_by_game_id("PS2CH100")
    assert [entry.game_id for entry in grouped] == ["PS2CH100", "PS2CH101"]


def test_psp_multi_disc_entries_group_into_single_item(tmp_path: Path) -> None:
    csv_path = tmp_path / "catalog.csv"
    _write_catalog(
        csv_path,
        [
            {
                "game_id": "PSPCH401",
                "title": "我的妹妹不可能那么可爱 不可能有续作(UMD/Disc 1)",
                "category_parent": "psp",
                "categories": "文字冒险",
                "down_url": "https://cloud.189.cn/t/example2",
                "pwd": "5678",
                "openpath": "PSPCH401.7z",
                "size_bytes": "300",
                "size_text": "300 B",
                "platform": "psp",
                "title_zh": "我的妹妹不可能那么可爱 不可能有续作(UMD/Disc 1)",
                "title_en": "",
                "version": "简 | PSP吧汉化组",
                "file_name": "PSPCH401.7z",
            },
            {
                "game_id": "PSPCH402",
                "title": "我的妹妹不可能那么可爱 不可能有续作(UMD/Disc 2)",
                "category_parent": "psp",
                "categories": "文字冒险",
                "down_url": "https://cloud.189.cn/t/example2",
                "pwd": "5678",
                "openpath": "PSPCH402.7z",
                "size_bytes": "400",
                "size_text": "400 B",
                "platform": "psp",
                "title_zh": "我的妹妹不可能那么可爱 不可能有续作(UMD/Disc 2)",
                "title_en": "",
                "version": "简 | PSP吧汉化组",
                "file_name": "PSPCH402.7z",
            },
        ],
    )

    catalog = GameCatalog(str(csv_path))
    payload = catalog.list_psp(page=1, page_size=20)

    assert payload["total"] == 1
    item = payload["items"][0]
    assert item["multi_disc"] is True
    assert item["disc_count"] == 2
    assert item["size_bytes"] == 700
    assert item["related_game_ids"] == ["PSPCH401", "PSPCH402"]


def test_same_title_across_platforms_do_not_group_together(tmp_path: Path) -> None:
    csv_path = tmp_path / "catalog.csv"
    _write_catalog(
        csv_path,
        [
            {
                "game_id": "SW100",
                "title": "寂静岭2/Silent Hill 2",
                "category_parent": "switch",
                "categories": "动作冒险",
                "down_url": "https://cloud.189.cn/t/switch-example",
                "pwd": "1111",
                "openpath": "switch.nsp",
                "size_bytes": "100",
                "size_text": "100 B",
                "platform": "switch",
                "title_zh": "寂静岭2",
                "title_en": "Silent Hill 2",
                "version": "",
                "file_name": "switch.nsp",
            },
            {
                "game_id": "PS2SH200",
                "title": "寂静岭2/Silent Hill 2",
                "category_parent": "ps2",
                "categories": "动作冒险",
                "down_url": "https://cloud.189.cn/t/ps2-example",
                "pwd": "2222",
                "openpath": "ps2.iso",
                "size_bytes": "200",
                "size_text": "200 B",
                "platform": "ps2",
                "title_zh": "寂静岭2",
                "title_en": "Silent Hill 2",
                "version": "",
                "file_name": "ps2.iso",
            },
        ],
    )

    catalog = GameCatalog(str(csv_path))
    switch_payload = catalog.list_switch(page=1, page_size=20)
    ps2_payload = catalog.list_ps2(page=1, page_size=20)

    assert switch_payload["total"] == 1
    assert ps2_payload["total"] == 1
    assert switch_payload["items"][0]["game_id"] == "SW100"
    assert ps2_payload["items"][0]["game_id"] == "PS2SH200"
    assert switch_payload["items"][0]["group_key"] != ps2_payload["items"][0]["group_key"]


def test_fc_catalog_accepts_web_share_code_url(tmp_path: Path) -> None:
    csv_path = tmp_path / "catalog.csv"
    _write_catalog(
        csv_path,
        [
            {
                "game_id": "FC100",
                "title": "最终任务/Final Mission",
                "category_parent": "fc",
                "categories": "射击",
                "down_url": "https://cloud.189.cn/web/share?code=3MzqU3YjMn6v",
                "pwd": "lqe3",
                "openpath": "最终任务.zip",
                "size_bytes": "100",
                "size_text": "100 B",
                "platform": "fc",
                "title_zh": "最终任务",
                "title_en": "Final Mission",
                "version": "",
                "file_name": "最终任务.zip",
            },
        ],
    )

    catalog = GameCatalog(str(csv_path))
    payload = catalog.list_fc(page=1, page_size=20)

    assert payload["total"] == 1
    assert len(payload["items"]) == 1
    assert payload["items"][0]["game_id"] == "FC100"
    assert payload["items"][0]["platform"] == "fc"


def test_arcade_catalog_accepts_entries_without_share_url(tmp_path: Path) -> None:
    csv_path = tmp_path / "catalog.csv"
    _write_catalog(
        csv_path,
        [
            {
                "game_id": "ARCADE100",
                "title": "名将 / Captain Commando",
                "category_parent": "5",
                "categories": "街机游戏",
                "down_url": "",
                "pwd": "",
                "openpath": "captcomm.zip",
                "size_bytes": "9017753",
                "size_text": "8.60M",
                "platform": "arcade",
                "title_zh": "名将",
                "title_en": "Captain Commando",
                "version": "",
                "file_name": "captcomm.zip",
            },
        ],
    )

    catalog = GameCatalog(str(csv_path))
    payload = catalog.list_arcade(page=1, page_size=20)

    assert payload["total"] == 1
    assert len(payload["items"]) == 1
    assert payload["items"][0]["game_id"] == "ARCADE100"
    assert payload["items"][0]["openpath"] == "captcomm.zip"
