from __future__ import annotations

from dataclasses import dataclass
import os
import re
from typing import Any, Callable, Dict, Optional

from classic.archive_backends import build_archive_extract_backends
from classic.archive_errors import analyze_archive_failure
from classic.archive_models import ArchiveSet
from classic.archive_validator import ValidationResult, test_archive
from classic.seven_zip_manager import SevenZipCancelledError, SevenZipError, SevenZipManager


@dataclass
class ArchiveExtractResult:
    ok: bool
    message: str = ""
    backend: str = ""


MULTIPART_NUMBERED_ARCHIVE_RE = re.compile(r"(?i)^(?P<base>.+\.(?:7z|zip|rar))\.(?P<idx>\d{2,4})$")
MULTIPART_RAR_PART_RE = re.compile(r"(?i)^.+?\.part\d{1,4}\.rar$")
MULTIPART_RAR_R_RE = re.compile(r"(?i)^.+?\.r\d{2}$")


def validate_archive_set(
    archive_set: ArchiveSet,
    *,
    seven_zip_path: str,
    password: str = "",
    unrar_path: str = "",
    timeout_seconds: float = 600.0,
    expected_sizes: Optional[Dict[str, int]] = None,
) -> ValidationResult:
    """统一归档校验门面。"""
    return test_archive(
        archive_set,
        seven_zip_path,
        password=password,
        unrar_path=unrar_path,
        timeout_seconds=timeout_seconds,
        expected_sizes=expected_sizes,
    )


def should_extract_with_seven_zip(archive_path: str) -> bool:
    normalized = str(archive_path or "").strip().lower()
    if not normalized:
        return False
    leaf = os.path.basename(normalized)
    use_7z = (
        normalized.endswith(".7z")
        or normalized.endswith(".rar")
        or normalized.endswith(".zip")
        or bool(MULTIPART_NUMBERED_ARCHIVE_RE.match(leaf))
    )
    if use_7z:
        return True
    if normalized.endswith(".zip"):
        try:
            real_archive = os.path.realpath(os.path.expanduser(str(archive_path or "").strip()))
            if real_archive and len(real_archive) > 4:
                prefix = real_archive[:-4]
                if os.path.isfile(prefix + ".z01") or os.path.isfile(prefix + ".Z01"):
                    return True
        except Exception:
            return False
    return False


def precheck_archive_payload_signature(archive_path: str, *, logger: Any = None) -> str:
    """运行 7z 前做轻量签名校验，返回空串表示可继续。"""
    real_archive = os.path.realpath(os.path.expanduser(str(archive_path or "").strip()))
    if not real_archive or not os.path.isfile(real_archive):
        return ""

    leaf_for_check = os.path.basename(real_archive).lower()
    expected_magic: Optional[bytes] = None
    expected_kind = ""

    if leaf_for_check.endswith(".zip"):
        expected_magic = b"PK"
        expected_kind = "zip"
    elif leaf_for_check.endswith(".rar") or MULTIPART_RAR_PART_RE.match(leaf_for_check) or MULTIPART_RAR_R_RE.match(leaf_for_check):
        expected_magic = b"Rar!"
        expected_kind = "rar"
    elif leaf_for_check.endswith(".7z"):
        expected_magic = b"7z\xBC\xAF\x27\x1C"
        expected_kind = "7z"
    else:
        matched = MULTIPART_NUMBERED_ARCHIVE_RE.match(leaf_for_check)
        if matched:
            base = str(matched.group("base") or "").lower()
            if base.endswith(".zip"):
                expected_magic = b"PK"
                expected_kind = "zip"
            elif base.endswith(".rar"):
                expected_magic = b"Rar!"
                expected_kind = "rar"
            elif base.endswith(".7z"):
                expected_magic = b"7z\xBC\xAF\x27\x1C"
                expected_kind = "7z"

    if expected_magic is None:
        return ""

    try:
        with open(real_archive, "rb") as fp:
            head = fp.read(16)
    except Exception as exc:
        return f"读取压缩包失败: {exc}"

    stripped = head.lstrip().lower()
    if stripped.startswith(b"<!doctype") or stripped.startswith(b"<html") or stripped.startswith(b"<head"):
        return "下载内容疑似网页错误页（HTML），压缩包无效，请重试下载"

    detected_kind = ""
    if head.startswith(b"PK"):
        detected_kind = "zip"
    elif head.startswith(b"Rar!"):
        detected_kind = "rar"
    elif head.startswith(b"7z\xBC\xAF\x27\x1C"):
        detected_kind = "7z"

    ok_magic = False
    if expected_kind == "zip":
        try:
            has_zip_z_parts = False
            z01_path = ""
            if leaf_for_check.endswith(".zip") and len(real_archive) > 4:
                prefix = real_archive[:-4]
                cand1 = prefix + ".z01"
                cand2 = prefix + ".Z01"
                if os.path.isfile(cand1):
                    has_zip_z_parts = True
                    z01_path = cand1
                elif os.path.isfile(cand2):
                    has_zip_z_parts = True
                    z01_path = cand2
            if has_zip_z_parts:
                if z01_path:
                    try:
                        with open(z01_path, "rb") as fp:
                            z_head = fp.read(16)
                        z_stripped = z_head.lstrip().lower()
                        if z_stripped.startswith(b"<!doctype") or z_stripped.startswith(b"<html") or z_stripped.startswith(b"<head"):
                            return "下载内容疑似网页错误页（HTML），压缩包无效，请重试下载"
                    except Exception:
                        pass
                ok_magic = True
            else:
                ok_magic = head.startswith(b"PK")
        except Exception:
            ok_magic = head.startswith(b"PK")
    elif expected_kind == "rar":
        ok_magic = head.startswith(b"Rar!")
    else:
        ok_magic = head.startswith(expected_magic)

    if not ok_magic and detected_kind in {"zip", "rar", "7z"}:
        if logger is not None:
            try:
                logger.warning(
                    "Archive extension/signature mismatch: path=%s expected=%s detected=%s",
                    real_archive,
                    expected_kind or "unknown",
                    detected_kind,
                )
            except Exception:
                pass
        ok_magic = True

    if not ok_magic:
        return "压缩包格式异常（可能下载不完整或文件损坏），无法解压"
    return ""


def extract_archive_with_backends(
    *,
    archive_path: str,
    output_dir: str,
    seven_zip: SevenZipManager,
    password: str = "",
    progress_cb: Optional[Callable[[float], None]] = None,
    cancel_event: Any = None,
    use_rar_fallback: bool = False,
    rar_fallback_extractor: Optional[Callable[..., tuple[bool, str]]] = None,
) -> ArchiveExtractResult:
    """统一归档解压门面，按 backend 序列依次尝试。"""
    backends = build_archive_extract_backends(
        seven_zip=seven_zip,
        use_rar_fallback=use_rar_fallback,
        rar_fallback_extractor=rar_fallback_extractor,
    )
    last_error = ""
    primary_error = ""
    primary_backend = ""

    for index, backend in enumerate(backends):
        try:
            backend.extract(
                archive_path=archive_path,
                output_dir=output_dir,
                password=password,
                progress_cb=progress_cb,
                cancel_event=cancel_event,
            )
            return ArchiveExtractResult(ok=True, backend=str(getattr(backend, "name", "") or "unknown"))
        except SevenZipCancelledError:
            raise
        except SevenZipError as exc:
            if index == 0:
                primary_backend = str(getattr(backend, "name", "") or "7z")
                failure = analyze_archive_failure(str(exc or ""))
                primary_error = str(failure.diagnosis or failure.message or str(exc) or "").strip()
            last_error = str(exc or "").strip()
            continue
        except Exception as exc:
            backend_name = str(getattr(backend, "name", "") or "unknown")
            if index == 0:
                primary_backend = backend_name
                primary_error = f"{backend_name} 解压异常: {exc}"
            else:
                combined = primary_error or last_error
                return ArchiveExtractResult(
                    ok=False,
                    backend=backend_name,
                    message=f"{combined}；{backend_name} 回退失败: {exc}",
                )
            last_error = str(exc or "").strip()
            continue

    return ArchiveExtractResult(
        ok=False,
        backend=primary_backend or "7z",
        message=primary_error or last_error or "解压失败",
    )
