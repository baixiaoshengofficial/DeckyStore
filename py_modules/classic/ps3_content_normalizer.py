from __future__ import annotations

import os
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

from classic.ps3_content_detector import (
    PS3_CONTENT_ISO,
    PS3_CONTENT_JB_FOLDER,
    PS3_CONTENT_NESTED_ARCHIVE,
    PS3_CONTENT_PKG,
    PS3_CONTENT_UNKNOWN,
    Ps3ContentDetectionResult,
    detect_ps3_content,
)
from classic.ps3_iso_tools_backend import Ps3IsoToolsBackend


ArchiveExtractFn = Callable[[str, str, str, Optional[Callable[[float], None]], Optional[threading.Event]], Tuple[bool, str]]


@dataclass
class Ps3NormalizationResult:
    ok: bool
    final_kind: str
    final_path: str = ""
    error_code: str = ""
    message: str = ""
    requires_pkg_install: bool = False
    detection: Optional[Ps3ContentDetectionResult] = None
    steps: List[str] = field(default_factory=list)


class Ps3ContentNormalizer:
    def __init__(
        self,
        *,
        iso_backend: Ps3IsoToolsBackend,
        archive_extractor: ArchiveExtractFn,
        max_rounds: int = 3,
        keep_iso: bool = False,
    ) -> None:
        self._keep_iso = keep_iso
        self._iso_backend = iso_backend
        self._archive_extractor = archive_extractor
        self._max_rounds = max(1, int(max_rounds))

    @staticmethod
    def _find_primary_candidate(detection: Ps3ContentDetectionResult):
        primary_path = str(detection.path or "").strip()
        if not primary_path:
            return None
        for candidate in list(detection.candidates or []):
            if str(candidate.path) == primary_path and str(candidate.kind or "") == str(detection.kind or ""):
                return candidate
        return None

    def normalize_install_root(
        self,
        root_dir: str,
        *,
        archive_password: str = "",
        cancel_event: Optional[threading.Event] = None,
    ) -> Ps3NormalizationResult:
        root = Path(str(root_dir or "").strip()).expanduser().resolve()
        if not root.exists() or not root.is_dir():
            return Ps3NormalizationResult(
                ok=False,
                final_kind=PS3_CONTENT_UNKNOWN,
                error_code="ps3_content_unknown",
                message=f"PS3 安装目录不存在: {root}",
            )

        steps: List[str] = []
        current_root = root

        for round_index in range(self._max_rounds):
            if cancel_event is not None and cancel_event.is_set():
                return Ps3NormalizationResult(
                    ok=False,
                    final_kind=PS3_CONTENT_UNKNOWN,
                    error_code="ps3_normalization_cancelled",
                    message="PS3 内容规范化已取消",
                    steps=steps,
                )

            detection = detect_ps3_content(current_root)
            primary_path = str(detection.path) if detection.path is not None else ""
            steps.append(f"round={round_index + 1} kind={detection.kind} path={primary_path}")

            if detection.kind == PS3_CONTENT_JB_FOLDER and detection.path is not None:
                return Ps3NormalizationResult(
                    ok=True,
                    final_kind=detection.kind,
                    final_path=str(detection.path),
                    message="PS3 内容规范化完成",
                    detection=detection,
                    steps=steps,
                )

            if detection.kind == PS3_CONTENT_PKG:
                return Ps3NormalizationResult(
                    ok=False,
                    final_kind=detection.kind,
                    error_code="ps3_pkg_requires_install",
                    message="检测到 PS3 PKG 资源，需要单独的 PKG 安装流程，当前不会把它当作可直接启动的盘片游戏",
                    requires_pkg_install=True,
                    detection=detection,
                    steps=steps,
                )

            if detection.kind == PS3_CONTENT_ISO and detection.path is not None:
                if not self._keep_iso:
                    output = current_root / "__ps3iso_extracted__"
                    result = self._iso_backend.extract_iso(str(detection.path), str(output))
                    if not result.ok:
                        return Ps3NormalizationResult(False, detection.kind, error_code=result.error_code,
                                                       message=result.message, steps=steps)
                    current_root = output
                    continue
                return Ps3NormalizationResult(
                    ok=True,
                    final_kind=detection.kind,
                    final_path=str(detection.path),
                    message="检测到 PS3 ISO，保留镜像并直接用于启动",
                    detection=detection,
                    steps=steps,
                )

            if detection.kind == PS3_CONTENT_NESTED_ARCHIVE and detection.path is not None:
                primary_candidate = self._find_primary_candidate(detection)
                missing_parts = list(getattr(primary_candidate, "archive_missing_parts", ()) or [])
                if missing_parts:
                    missing_text = ", ".join(missing_parts[:5])
                    return Ps3NormalizationResult(
                        ok=False,
                        final_kind=detection.kind,
                        error_code="ps3_nested_archive_incomplete",
                        message=f"PS3 二次解包缺少分卷: {missing_text}",
                        detection=detection,
                        steps=steps,
                    )
                nested_dir = current_root / "__ps3_nested_extract__"
                nested_dir.mkdir(exist_ok=True)
                ok, reason = self._archive_extractor(
                    str(detection.path),
                    str(nested_dir),
                    archive_password,
                    None,
                    cancel_event,
                )
                steps.append(f"extract_nested ok={ok} msg={reason}")
                if not ok:
                    return Ps3NormalizationResult(
                        ok=False,
                        final_kind=detection.kind,
                        error_code="ps3_nested_archive_failed",
                        message=f"PS3 二次解包失败: {reason}",
                        detection=detection,
                        steps=steps,
                    )
                current_root = nested_dir
                continue

            return Ps3NormalizationResult(
                ok=False,
                final_kind=PS3_CONTENT_UNKNOWN,
                error_code="ps3_content_unknown",
                message="解压结果中未识别到可用的 PS3 游戏目录、ISO、PKG 或可继续处理的内嵌压缩包",
                detection=detection,
                steps=steps,
            )

        final_detection = detect_ps3_content(current_root)
        return Ps3NormalizationResult(
            ok=False,
            final_kind=str(final_detection.kind or PS3_CONTENT_UNKNOWN),
            error_code="ps3_normalization_failed",
            message="PS3 内容规范化超过最大处理轮次，可能存在重复嵌套压缩或异常资源结构",
            detection=final_detection,
            steps=steps,
        )
