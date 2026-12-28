from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Sequence

ARCHIVE_AUTO_REDOWNLOAD_ERROR_CODES = frozenset(
    {
        "archive_signature_mismatch",
        "archive_size_mismatch",
        "archive_file_incomplete",
        "archive_unsupported_format",
    }
)


_MISSING_VOLUME_PATTERNS = [
    r"(?i)(?:can(?:not| not)|cannot)\s+open\s+file\s+'([^']+)'",
    r'(?i)(?:can(?:not| not)|cannot)\s+open\s+file\s+"([^"]+)"',
    r"(?i)next volume(?: is)? (?:missing|required)\s*:?\s*(.+)",
    r"(?i)(?:can(?:not| not)|cannot)\s+find\s+volume\s*:?\s*(.+)",
    r"(?i)missing volume\s*:?\s*(.+)",
]


@dataclass
class ArchiveFailure:
    error_code: str
    message: str
    diagnosis: str = ""
    missing_member_name: str = ""


def extract_missing_member_name(output: str) -> str:
    text = str(output or "").strip()
    if not text:
        return ""
    for pattern in _MISSING_VOLUME_PATTERNS:
        match = re.search(pattern, text)
        if not match:
            continue
        candidate = os.path.basename(str(match.group(1) or "").strip().strip("'\""))
        if candidate:
            return candidate
    return ""


def looks_like_missing_volume(output_tail: Sequence[str]) -> bool:
    joined = "\n".join([str(line or "").strip() for line in list(output_tail or []) if str(line or "").strip()])
    if not joined:
        return False
    lower = joined.lower()
    markers = (
        "max-file-not-found",
        "file-not-found",
        "next volume is missing",
        "next volume required",
        "next volume is required",
        "missing volume",
        "cannot find volume",
        "no such file",
        "cannot open file",
        "can not open file",
        "cannot find",
    )
    return any(marker in lower for marker in markers)


def classify_archive_failure(output: str, *, return_code: int = 0) -> tuple[str, str]:
    failure = analyze_archive_failure(output, return_code=return_code)
    return failure.error_code, failure.message


def should_auto_redownload_archive_failure(error_code: str) -> bool:
    normalized = str(error_code or "").strip().lower()
    return normalized in ARCHIVE_AUTO_REDOWNLOAD_ERROR_CODES


def analyze_archive_failure(output: str, *, return_code: int = 0) -> ArchiveFailure:
    text = str(output or "").strip()
    lower = text.lower()
    missing_name = extract_missing_member_name(text)

    if (
        "next volume" in lower
        or "missing volume" in lower
        or "cannot find volume" in lower
        or "no such file" in lower
        or "file-not-found" in lower
        or "max-file-not-found" in lower
    ):
        if missing_name:
            return ArchiveFailure(
                error_code="archive_missing_part",
                message=f"缺少分卷文件: {missing_name}",
                diagnosis=f"可能原因：缺少分卷文件 {missing_name}（请确保同一组分卷全部下载完成且文件名未改动）",
                missing_member_name=missing_name,
            )
        return ArchiveFailure(
            error_code="archive_missing_part",
            message="缺少分卷文件或分卷暂未就绪",
            diagnosis="可能原因：缺少分卷文件，或分卷仍在写入/暂未就绪",
        )

    if (
        "checksum error" in lower
        or "crc failed" in lower
        or "crc error" in lower
        or "unexpected end of archive" in lower
        or "headers error" in lower
        or "data error in encrypted file" in lower
        or "data error" in lower
    ):
        return ArchiveFailure(
            error_code="archive_checksum_error",
            message="压缩包内容校验失败，高疑似坏卷、分卷损坏、源包异常或下载数据被污染",
            diagnosis="可能原因：压缩包内容校验失败，通常是分卷损坏、源包有问题，或下载过程中数据被污染",
        )

    if (
        "wrong password" in lower
        or "password is incorrect" in lower
        or "can not open encrypted archive" in lower
        or "cannot open encrypted archive" in lower
    ):
        return ArchiveFailure(
            error_code="archive_wrong_password",
            message="压缩包需要密码或密码错误",
            diagnosis="可能原因：压缩包需要密码或密码错误",
        )

    if "permission denied" in lower:
        return ArchiveFailure(
            error_code="archive_permission_denied",
            message="权限不足，无法读取或写入归档文件",
            diagnosis="可能原因：权限不足，无法写入安装目录",
        )

    if "no space left on device" in lower or "not enough space" in lower or "disk full" in lower or "write error" in lower:
        return ArchiveFailure(
            error_code="archive_disk_full",
            message="磁盘空间不足，无法完成归档校验或解压",
            diagnosis="可能原因：磁盘空间不足或写入失败",
        )

    if "is not archive" in lower or "cannot open the file as" in lower or "unsupported method" in lower:
        return ArchiveFailure(
            error_code="archive_unsupported_format",
            message="压缩包格式不受支持，或文件内容不是有效归档",
            diagnosis="可能原因：文件不是有效压缩包（可能下载到错误内容或下载不完整）",
        )

    if "cannot open file" in lower and missing_name:
        return ArchiveFailure(
            error_code="archive_file_not_found",
            message=f"归档文件不存在或无法打开: {missing_name}",
            diagnosis=f"可能原因：缺少或无法访问归档文件 {missing_name}",
            missing_member_name=missing_name,
        )

    if return_code == 0:
        return ArchiveFailure(error_code="", message="", diagnosis="")

    return ArchiveFailure(
        error_code="archive_validation_failed",
        message="归档校验失败，请检查分卷完整性、密码和源包质量",
        diagnosis="可能原因：归档校验失败，请检查分卷完整性、密码和源包质量",
    )
