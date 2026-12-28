from __future__ import annotations

from pathlib import Path

from classic.archive_detector import build_archive_set_for_path
from classic.archive_models import ArchivePart, ArchiveSet
from classic.archive_validator import classify_archive_failure, precheck_archive_inputs, test_archive as validate_archive


def test_classify_checksum_error_before_password_hint() -> None:
    output = "Data Error in encrypted file. Wrong password?\nChecksum error"
    error_code, message = classify_archive_failure(output, return_code=2)
    assert error_code == "archive_checksum_error"
    assert "校验失败" in message
    assert "高疑似坏卷" in message


def test_classify_missing_volume_error() -> None:
    output = "ERROR: Next volume is missing : game.part03.rar"
    error_code, message = classify_archive_failure(output, return_code=2)
    assert error_code == "archive_missing_part"
    assert "game.part03.rar" in message


def test_precheck_blocks_validation_when_parts_are_missing(tmp_path: Path) -> None:
    archive_set = ArchiveSet(
        archive_type="rar_part",
        base_name="game",
        parts=[ArchivePart(path=tmp_path / "game.part1.rar", part_index=1, label="game.part1.rar")],
        entry_file=tmp_path / "game.part1.rar",
        missing_parts=["game.part2.rar"],
        is_complete=False,
        detected_rule="partN.rar",
    )
    result = validate_archive(archive_set, "/nonexistent/7zz", password="oldmanemu.net")
    assert result.ok is False
    assert result.error_code == "archive_missing_part"


def test_precheck_reports_missing_entry_file(tmp_path: Path) -> None:
    archive_set = build_archive_set_for_path(tmp_path / "demo.zip")
    result = validate_archive(archive_set, "/nonexistent/7zz")
    assert result.ok is False
    assert result.error_code == "archive_file_not_found"


def test_precheck_reports_size_mismatch(tmp_path: Path) -> None:
    archive_path = tmp_path / "demo.7z"
    archive_path.write_bytes(b"7z\xbc\xaf\x27\x1c" + b"\x00" * 10)
    archive_set = build_archive_set_for_path(archive_path)
    result = precheck_archive_inputs(archive_set, expected_sizes={"demo.7z": 999})
    assert result.ok is False
    assert result.error_code == "archive_size_mismatch"


def test_precheck_reports_signature_mismatch(tmp_path: Path) -> None:
    archive_path = tmp_path / "demo.7z"
    archive_path.write_bytes(b"NOT7ZDATA")
    archive_set = build_archive_set_for_path(archive_path)
    result = precheck_archive_inputs(archive_set)
    assert result.ok is False
    assert result.error_code == "archive_signature_mismatch"


def test_precheck_allows_zip_spanned_entry_without_pk_header(tmp_path: Path) -> None:
    first_part = tmp_path / "demo.z01"
    entry_file = tmp_path / "demo.zip"
    first_part.write_bytes(b"PK\x03\x04" + b"\x00" * 12)
    entry_file.write_bytes(b"\x89TAILSEGMENT\x00\x01\x02")
    archive_set = build_archive_set_for_path(entry_file, files=list(tmp_path.iterdir()))
    assert archive_set.archive_type == "zip_spanned"
    result = precheck_archive_inputs(archive_set)
    assert result.ok is True


def test_precheck_rejects_zip_spanned_html_entry(tmp_path: Path) -> None:
    first_part = tmp_path / "demo.z01"
    entry_file = tmp_path / "demo.zip"
    first_part.write_bytes(b"PK\x03\x04" + b"\x00" * 12)
    entry_file.write_bytes(b"<html><body>expired</body></html>")
    archive_set = build_archive_set_for_path(entry_file, files=list(tmp_path.iterdir()))
    assert archive_set.archive_type == "zip_spanned"
    result = precheck_archive_inputs(archive_set)
    assert result.ok is False
    assert result.error_code == "archive_signature_mismatch"
    assert "HTML" in result.message


def test_precheck_rejects_zip_spanned_html_first_part(tmp_path: Path) -> None:
    first_part = tmp_path / "demo.z01"
    entry_file = tmp_path / "demo.zip"
    first_part.write_bytes(b"<html><body>expired</body></html>")
    entry_file.write_bytes(b"\x89TAILSEGMENT\x00\x01\x02")
    archive_set = build_archive_set_for_path(entry_file, files=list(tmp_path.iterdir()))
    assert archive_set.archive_type == "zip_spanned"
    result = precheck_archive_inputs(archive_set)
    assert result.ok is False
    assert result.error_code == "archive_signature_mismatch"
    assert "HTML" in result.message


def test_precheck_reports_live_aria2_marker(tmp_path: Path) -> None:
    archive_path = tmp_path / "demo.rar"
    archive_path.write_bytes(b"Rar!\x1a\x07\x00" + b"\x00" * 10)
    marker = Path(f"{archive_path}.aria2")
    marker.write_text("", encoding="utf-8")
    archive_set = build_archive_set_for_path(archive_path)
    result = precheck_archive_inputs(archive_set)
    assert result.ok is False
    assert result.error_code == "archive_file_incomplete"
