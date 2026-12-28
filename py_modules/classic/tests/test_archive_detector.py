from __future__ import annotations

from pathlib import Path

from classic.archive_detector import build_archive_set_for_path, detect_archive_sets, select_entry_file


def test_detect_multiple_archive_sets_in_same_directory() -> None:
    files = [
        Path("/tmp/demo/aaa.7z.001"),
        Path("/tmp/demo/aaa.7z.002"),
        Path("/tmp/demo/aaa.7z.003"),
        Path("/tmp/demo/bbb.z01"),
        Path("/tmp/demo/bbb.z02"),
        Path("/tmp/demo/bbb.zip"),
        Path("/tmp/demo/readme.txt"),
    ]
    archive_sets = detect_archive_sets(files)
    assert len(archive_sets) == 2
    assert archive_sets[0].detected_rule == ".7z.001"
    assert archive_sets[1].detected_rule == ".z01+.zip"


def test_detect_missing_rar_part_is_reported() -> None:
    files = [
        Path("/tmp/demo/game.part1.rar"),
        Path("/tmp/demo/game.part3.rar"),
    ]
    archive_sets = detect_archive_sets(files)
    assert len(archive_sets) == 1
    archive_set = archive_sets[0]
    assert archive_set.archive_type == "rar_part"
    assert archive_set.is_complete is False
    assert archive_set.missing_parts == ["game.part2.rar"]


def test_detect_single_numbered_entry_volume_is_incomplete() -> None:
    files = [Path("/tmp/demo/game.7z.001")]
    archive_sets = detect_archive_sets(files)

    assert len(archive_sets) == 1
    archive_set = archive_sets[0]
    assert archive_set.archive_type == "seven_zip_numbered"
    assert archive_set.is_complete is False
    assert archive_set.missing_parts == ["game.7z.002"]


def test_detect_single_rar_part_entry_volume_is_incomplete() -> None:
    files = [Path("/tmp/demo/game.part1.rar")]
    archive_sets = detect_archive_sets(files)

    assert len(archive_sets) == 1
    archive_set = archive_sets[0]
    assert archive_set.archive_type == "rar_part"
    assert archive_set.is_complete is False
    assert archive_set.missing_parts == ["game.part2.rar"]


def test_select_entry_file_for_supported_formats() -> None:
    files = [
        Path("/tmp/demo/a.zip.001"),
        Path("/tmp/demo/a.zip.002"),
        Path("/tmp/demo/b.z01"),
        Path("/tmp/demo/b.zip"),
        Path("/tmp/demo/c.part1.rar"),
        Path("/tmp/demo/c.part2.rar"),
        Path("/tmp/demo/d.rar"),
        Path("/tmp/demo/d.r00"),
        Path("/tmp/demo/d.r01"),
    ]
    archive_sets = {item.base_name: item for item in detect_archive_sets(files)}
    assert select_entry_file(archive_sets["a.zip"]).name == "a.zip.001"
    assert select_entry_file(archive_sets["b"]).name == "b.zip"
    assert select_entry_file(archive_sets["c"]).name == "c.part1.rar"
    assert select_entry_file(archive_sets["d"]).name == "d.rar"


def test_build_archive_set_for_single_archive() -> None:
    archive_set = build_archive_set_for_path(Path("/tmp/demo/single.zip"))
    assert archive_set.archive_type == "single_zip"
    assert archive_set.is_complete is True
    assert archive_set.entry_file is not None
    assert archive_set.entry_file.name == "single.zip"


def test_detection_is_case_insensitive() -> None:
    files = [
        Path("/tmp/demo/GAME.Z01"),
        Path("/tmp/demo/game.Z02"),
        Path("/tmp/demo/game.Zip"),
    ]
    archive_sets = detect_archive_sets(files)
    assert len(archive_sets) == 1
    archive_set = archive_sets[0]
    assert archive_set.archive_type == "zip_spanned"
    assert archive_set.is_complete is True
    assert archive_set.entry_file is not None
    assert archive_set.entry_file.name == "game.Zip"
