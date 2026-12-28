from __future__ import annotations

from pathlib import Path

from classic.ps3_content_detector import (
    PS3_CONTENT_ISO,
    PS3_CONTENT_JB_FOLDER,
    PS3_CONTENT_NESTED_ARCHIVE,
    PS3_CONTENT_PKG,
    detect_ps3_content,
)


def test_detect_ps3_jb_folder(tmp_path: Path) -> None:
    game_dir = tmp_path / "game"
    (game_dir / "PS3_GAME" / "USRDIR").mkdir(parents=True)
    (game_dir / "PS3_GAME" / "USRDIR" / "EBOOT.BIN").write_text("bin", encoding="utf-8")

    result = detect_ps3_content(tmp_path)

    assert result.kind == PS3_CONTENT_JB_FOLDER
    assert result.path == game_dir


def test_detect_ps3_iso(tmp_path: Path) -> None:
    iso_path = tmp_path / "game.iso"
    iso_path.write_bytes(b"ISO")

    result = detect_ps3_content(tmp_path)

    assert result.kind == PS3_CONTENT_ISO
    assert result.path == iso_path


def test_detect_ps3_pkg(tmp_path: Path) -> None:
    pkg_path = tmp_path / "game.pkg"
    pkg_path.write_bytes(b"PKG")

    result = detect_ps3_content(tmp_path)

    assert result.kind == PS3_CONTENT_PKG
    assert result.path == pkg_path


def test_detect_nested_archive_entry_from_multipart_set(tmp_path: Path) -> None:
    part1 = tmp_path / "game.7z.001"
    part2 = tmp_path / "game.7z.002"
    part1.write_bytes(b"7z\xbc\xaf\x27\x1c" + b"\x00" * 8)
    part2.write_bytes(b"more")

    result = detect_ps3_content(tmp_path)

    assert result.kind == PS3_CONTENT_NESTED_ARCHIVE
    assert result.path == part1


def test_detect_nested_archive_from_single_archive(tmp_path: Path) -> None:
    archive_path = tmp_path / "nested.7z"
    archive_path.write_bytes(b"7z\xbc\xaf\x27\x1c" + b"\x00" * 8)

    result = detect_ps3_content(tmp_path)

    assert result.kind == PS3_CONTENT_NESTED_ARCHIVE
    assert result.path == archive_path
