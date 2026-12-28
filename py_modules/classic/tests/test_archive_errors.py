from __future__ import annotations

from classic.archive_errors import (
    analyze_archive_failure,
    extract_missing_member_name,
    looks_like_missing_volume,
    should_auto_redownload_archive_failure,
)


def test_extract_missing_member_name_from_output() -> None:
    output = "ERROR: Next volume is missing : game.part03.rar"
    assert extract_missing_member_name(output) == "game.part03.rar"


def test_looks_like_missing_volume_detects_tail_markers() -> None:
    lines = ["Scanning the drive for archives:", "ERROR: Next volume is missing : game.part03.rar"]
    assert looks_like_missing_volume(lines) is True


def test_analyze_archive_failure_builds_diagnosis() -> None:
    failure = analyze_archive_failure("Data Error in encrypted file. Wrong password?\nChecksum error", return_code=2)
    assert failure.error_code == "archive_checksum_error"
    assert "高疑似坏卷" in failure.message
    assert "数据被污染" in failure.diagnosis


def test_should_auto_redownload_archive_failure_uses_shared_policy() -> None:
    assert should_auto_redownload_archive_failure("archive_signature_mismatch") is True
    assert should_auto_redownload_archive_failure("archive_file_incomplete") is True
    assert should_auto_redownload_archive_failure("archive_wrong_password") is False
