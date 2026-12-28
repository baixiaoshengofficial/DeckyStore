from __future__ import annotations

import os
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List

from classic.archive_errors import classify_archive_failure
from classic.archive_detector import select_entry_file
from classic.archive_models import ArchiveSet


@dataclass
class ValidationResult:
    ok: bool
    error_code: str
    message: str
    return_code: int
    stdout: str = ""
    stderr: str = ""
    command: List[str] | None = None
    tool: str = ""


_SEVEN_Z_SIGNATURE = b"7z\xbc\xaf\x27\x1c"
_ZIP_SIGNATURES = (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")
_RAR_SIGNATURES = (b"Rar!\x1a\x07\x00", b"Rar!\x1a\x07\x01\x00")


def _iter_required_archive_files(archive_set: ArchiveSet) -> List[Path]:
    required: List[Path] = []
    seen: set[str] = set()

    def add(path: Path | None) -> None:
        if path is None:
            return
        key = str(path).strip().lower()
        if not key or key in seen:
            return
        seen.add(key)
        required.append(path)

    add(archive_set.entry_file)
    for part in list(archive_set.parts or []):
        add(part.path)
    return required


def _archive_magic_matches(archive_type: str, header: bytes) -> bool:
    kind = str(archive_type or "").strip().lower()
    if kind in {"single_7z", "seven_zip_numbered"}:
        return header.startswith(_SEVEN_Z_SIGNATURE)
    if kind in {"single_zip", "zip_numbered", "zip_spanned"}:
        return any(header.startswith(sig) for sig in _ZIP_SIGNATURES)
    if kind in {"single_rar", "rar_part", "rar_legacy", "rar_numbered"}:
        return any(header.startswith(sig) for sig in _RAR_SIGNATURES)
    return True


def _detect_archive_magic_kind(header: bytes) -> str:
    if not isinstance(header, (bytes, bytearray)):
        return ""
    if header.startswith(_SEVEN_Z_SIGNATURE):
        return "7z"
    if any(header.startswith(sig) for sig in _ZIP_SIGNATURES):
        return "zip"
    if any(header.startswith(sig) for sig in _RAR_SIGNATURES):
        return "rar"
    stripped = bytes(header[:16]).lstrip().lower()
    if stripped.startswith(b"<!doctype") or stripped.startswith(b"<html") or stripped.startswith(b"<head"):
        return "html"
    return ""


def _is_html_like_payload(header: bytes) -> bool:
    return _detect_archive_magic_kind(header) == "html"


def _build_precheck_success() -> ValidationResult:
    return ValidationResult(
        ok=True,
        error_code="",
        message="归档预检通过",
        return_code=0,
        tool="precheck",
    )


def _build_signature_mismatch(message: str) -> ValidationResult:
    return ValidationResult(
        ok=False,
        error_code="archive_signature_mismatch",
        message=message,
        return_code=2,
        tool="precheck",
    )


def _build_expected_size_lookup(expected_sizes: Dict[str, int] | None) -> Dict[str, int]:
    lookup: Dict[str, int] = {}
    for raw_key, raw_value in dict(expected_sizes or {}).items():
        key = os.path.basename(str(raw_key or "").strip()).lower()
        if not key:
            continue
        try:
            value = max(0, int(raw_value or 0))
        except Exception:
            value = 0
        if value <= 0:
            continue
        lookup[key] = value
    return lookup


def precheck_archive_inputs(
    archive_set: ArchiveSet,
    *,
    expected_sizes: Dict[str, int] | None = None,
) -> ValidationResult:
    """在调用 7z/unrar 前执行本地文件完整性预检。"""
    if archive_set.missing_parts:
        return ValidationResult(
            ok=False,
            error_code="archive_missing_part",
            message=f"缺少分卷文件: {', '.join(archive_set.missing_parts[:3])}",
            return_code=2,
            tool="precheck",
        )

    try:
        entry_file = select_entry_file(archive_set)
    except Exception as exc:
        return ValidationResult(
            ok=False,
            error_code="archive_entry_unknown",
            message=str(exc) or "归档入口卷不明确",
            return_code=2,
            tool="precheck",
        )

    required_files = _iter_required_archive_files(archive_set)
    expected_lookup = _build_expected_size_lookup(expected_sizes)

    for file_path in required_files:
        if not file_path.exists() or not file_path.is_file():
            return ValidationResult(
                ok=False,
                error_code="archive_file_not_found",
                message=f"归档文件不存在: {file_path.name}",
                return_code=2,
                tool="precheck",
            )
        marker_path = Path(f"{file_path}.aria2")
        if marker_path.exists():
            return ValidationResult(
                ok=False,
                error_code="archive_file_incomplete",
                message=f"归档文件仍在写入或未完成收尾: {file_path.name}",
                return_code=2,
                tool="precheck",
            )
        try:
            actual_size = max(0, int(file_path.stat().st_size))
        except Exception as exc:
            return ValidationResult(
                ok=False,
                error_code="archive_permission_denied",
                message=f"无法读取归档文件: {file_path.name} ({exc})",
                return_code=2,
                tool="precheck",
            )
        if actual_size <= 0:
            return ValidationResult(
                ok=False,
                error_code="archive_file_incomplete",
                message=f"归档文件为空或未完整下载: {file_path.name}",
                return_code=2,
                tool="precheck",
            )
        expected_size = expected_lookup.get(file_path.name.lower(), 0)
        if expected_size > 0 and actual_size != expected_size:
            return ValidationResult(
                ok=False,
                error_code="archive_size_mismatch",
                message=f"归档文件大小不匹配: {file_path.name} ({actual_size}/{expected_size})",
                return_code=2,
                tool="precheck",
            )

    try:
        with entry_file.open("rb") as handle:
            header = handle.read(16)
    except Exception as exc:
        return ValidationResult(
            ok=False,
            error_code="archive_permission_denied",
            message=f"无法读取归档入口卷: {entry_file.name} ({exc})",
            return_code=2,
            tool="precheck",
        )

    if _is_html_like_payload(header):
        return _build_signature_mismatch(f"归档入口卷内容疑似网页错误页（HTML）: {entry_file.name}")

    if str(archive_set.archive_type or "").strip().lower() == "zip_spanned":
        first_part = next((part.path for part in list(archive_set.parts or []) if int(part.part_index) == 1), None)
        if first_part is not None:
            try:
                with first_part.open("rb") as handle:
                    first_part_header = handle.read(16)
            except Exception as exc:
                return ValidationResult(
                    ok=False,
                    error_code="archive_permission_denied",
                    message=f"无法读取 ZIP 首分卷: {first_part.name} ({exc})",
                    return_code=2,
                    tool="precheck",
                )
            if _is_html_like_payload(first_part_header):
                return _build_signature_mismatch(f"ZIP 首分卷内容疑似网页错误页（HTML）: {first_part.name}")
        return _build_precheck_success()

    if not _archive_magic_matches(archive_set.archive_type, header):
        detected_kind = _detect_archive_magic_kind(header)
        if detected_kind in {"7z", "zip", "rar"}:
            return _build_precheck_success()
        return _build_signature_mismatch(
            f"归档入口卷头部签名异常，高疑似文件内容损坏、文件串包或下载数据被污染: {entry_file.name}"
        )

    return _build_precheck_success()


def test_archive(
    archive_set: ArchiveSet,
    seven_zip_path: str,
    *,
    password: str = "",
    unrar_path: str = "",
    timeout_seconds: float = 600.0,
    expected_sizes: Dict[str, int] | None = None,
) -> ValidationResult:
    """先从入口卷做归档测试，通过后才能进入正式解压。"""
    precheck = precheck_archive_inputs(archive_set, expected_sizes=expected_sizes)
    if not precheck.ok:
        return precheck
    entry_file = select_entry_file(archive_set)

    command = [
        str(seven_zip_path),
        "t",
        str(entry_file),
        "-bso1",
        "-bse1",
        "-bsp1",
    ]
    if password:
        command.insert(3, f"-p{password}")

    try:
        completed = subprocess.run(
            command,
            cwd=str(entry_file.parent),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="ignore",
            timeout=max(1.0, float(timeout_seconds)),
            check=False,
        )
    except FileNotFoundError:
        return ValidationResult(
            ok=False,
            error_code="archive_tool_missing",
            message="未找到 7z 可执行文件，无法执行归档校验",
            return_code=127,
            tool="7z",
            command=command,
        )
    except subprocess.TimeoutExpired:
        return ValidationResult(
            ok=False,
            error_code="archive_validation_timeout",
            message="归档校验超时",
            return_code=124,
            tool="7z",
            command=command,
        )
    except Exception as exc:
        return ValidationResult(
            ok=False,
            error_code="archive_validation_failed",
            message=f"归档校验启动失败: {exc}",
            return_code=2,
            tool="7z",
            command=command,
        )

    merged_output = "\n".join([completed.stdout or "", completed.stderr or ""]).strip()
    if completed.returncode == 0:
        return ValidationResult(
            ok=True,
            error_code="",
            message="归档校验通过",
            return_code=0,
            stdout=completed.stdout or "",
            stderr=completed.stderr or "",
            tool="7z",
            command=command,
        )

    error_code, message = classify_archive_failure(merged_output, return_code=completed.returncode)
    if archive_set.archive_type in {"rar_part", "rar_legacy", "rar_numbered", "single_rar"} and unrar_path:
        resolved_unrar = shutil.which(unrar_path) or (unrar_path if Path(unrar_path).exists() else "")
        if resolved_unrar:
            rar_result = _test_archive_with_unrar(
                archive_set,
                resolved_unrar,
                password=password,
                timeout_seconds=timeout_seconds,
            )
            if rar_result.ok:
                return rar_result
            if rar_result.error_code in {"archive_missing_part", "archive_checksum_error"}:
                return rar_result

    return ValidationResult(
        ok=False,
        error_code=error_code,
        message=message,
        return_code=int(completed.returncode),
        stdout=completed.stdout or "",
        stderr=completed.stderr or "",
        tool="7z",
        command=command,
    )


def _test_archive_with_unrar(
    archive_set: ArchiveSet,
    unrar_path: str,
    *,
    password: str = "",
    timeout_seconds: float = 600.0,
) -> ValidationResult:
    entry_file = select_entry_file(archive_set)
    command = [str(unrar_path), "t", "-idq"]
    if password:
        command.append(f"-p{password}")
    command.append(str(entry_file))

    try:
        completed = subprocess.run(
            command,
            cwd=str(entry_file.parent),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="ignore",
            timeout=max(1.0, float(timeout_seconds)),
            check=False,
        )
    except Exception as exc:
        return ValidationResult(
            ok=False,
            error_code="archive_validation_failed",
            message=f"unrar 校验启动失败: {exc}",
            return_code=2,
            tool="unrar",
            command=command,
        )

    merged_output = "\n".join([completed.stdout or "", completed.stderr or ""]).strip()
    if completed.returncode == 0:
        return ValidationResult(
            ok=True,
            error_code="",
            message="归档校验通过",
            return_code=0,
            stdout=completed.stdout or "",
            stderr=completed.stderr or "",
            tool="unrar",
            command=command,
        )

    error_code, message = classify_archive_failure(merged_output, return_code=completed.returncode)
    return ValidationResult(
        ok=False,
        error_code=error_code,
        message=message,
        return_code=int(completed.returncode),
        stdout=completed.stdout or "",
        stderr=completed.stderr or "",
        tool="unrar",
        command=command,
    )
