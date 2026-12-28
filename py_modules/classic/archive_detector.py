from __future__ import annotations

import re
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

from classic.archive_models import ArchivePart, ArchiveSet, ContinuityResult


NUMBERED_ARCHIVE_RE = re.compile(r"(?i)^(?P<base>.+\.(?P<kind>7z|zip|rar))\.(?P<idx>\d{2,4})$")
RAR_PART_RE = re.compile(r"(?i)^(?P<prefix>.+?)\.part(?P<idx>\d{1,4})\.rar$")
ZIP_SPANNED_PART_RE = re.compile(r"(?i)^(?P<prefix>.+?)\.z(?P<idx>\d{2})$")
RAR_LEGACY_PART_RE = re.compile(r"(?i)^(?P<prefix>.+?)\.r(?P<idx>\d{2})$")


def _normalize_paths(files: Iterable[Path | str]) -> List[Path]:
    normalized: List[Path] = []
    for item in files:
        path = item if isinstance(item, Path) else Path(str(item))
        name = str(path.name or "").strip()
        if not name:
            continue
        normalized.append(path)
    return normalized


def _continuity_from_numeric_parts(
    filenames: List[str],
    *,
    start_index: int,
    format_name,
) -> ContinuityResult:
    if not filenames:
        return ContinuityResult(is_continuous=False, missing_parts=["unknown"], message="分卷集合为空")

    sorted_items = sorted(filenames)
    numbers: List[int] = []
    widths: List[int] = []
    for filename in sorted_items:
        match = re.search(r"(\d+)(?!.*\d)", filename)
        if not match:
            continue
        raw = str(match.group(1) or "")
        numbers.append(int(raw))
        widths.append(len(raw))
    if not numbers:
        return ContinuityResult(is_continuous=False, missing_parts=["unknown"], message="无法解析分卷编号")

    width = max(widths) if widths else 2
    missing = [
        format_name(index, width)
        for index in range(start_index, max(numbers) + 1)
        if index not in numbers
    ]
    if missing:
        return ContinuityResult(
            is_continuous=False,
            missing_parts=missing,
            message=f"缺少分卷: {', '.join(missing[:3])}",
        )
    return ContinuityResult(is_continuous=True)


def _build_archive_parts(paths: List[Tuple[int, str, Path]]) -> List[ArchivePart]:
    ordered = sorted(paths, key=lambda item: (item[0], item[1].lower()))
    return [
        ArchivePart(
            path=item_path,
            part_index=int(index),
            label=str(label),
        )
        for index, label, item_path in ordered
    ]


def _infer_numeric_suffix_width(text: str) -> int:
    match = re.search(r"(\d+)(?!.*\d)", str(text or ""))
    if not match:
        return 0
    return len(str(match.group(1) or ""))


def _ensure_multi_volume_has_followup_part(
    *,
    parts: List[ArchivePart],
    continuity: ContinuityResult,
    next_part_name_builder,
) -> ContinuityResult:
    if not parts or len(parts) > 1:
        return continuity
    first_part = parts[0]
    if int(first_part.part_index) != 1:
        return continuity
    expected_next = str(next_part_name_builder(2) or "").strip()
    if not expected_next:
        return continuity
    missing_parts = list(continuity.missing_parts)
    if expected_next not in missing_parts:
        missing_parts.append(expected_next)
    return ContinuityResult(
        is_continuous=False,
        missing_parts=missing_parts,
        message=f"缺少分卷: {', '.join(missing_parts[:3])}",
    )


def _finalize_archive_set(
    *,
    archive_type: str,
    base_name: str,
    parts: List[ArchivePart],
    entry_file: Optional[Path],
    detected_rule: str,
    continuity: ContinuityResult,
) -> ArchiveSet:
    return ArchiveSet(
        archive_type=archive_type,
        base_name=base_name,
        parts=parts,
        entry_file=entry_file,
        missing_parts=list(continuity.missing_parts),
        is_complete=bool(entry_file is not None and continuity.is_continuous),
        detected_rule=detected_rule,
    )


def detect_archive_sets(files: Iterable[Path | str]) -> List[ArchiveSet]:
    """从一批文件中识别多分卷归档集合。"""
    paths = _normalize_paths(files)
    numbered_groups: Dict[Tuple[str, str], List[Tuple[int, str, Path]]] = {}
    rar_part_groups: Dict[Tuple[str, str], List[Tuple[int, str, Path]]] = {}
    zip_spanned_parts: Dict[Tuple[str, str], List[Tuple[int, str, Path]]] = {}
    zip_entries: Dict[Tuple[str, str], Path] = {}
    rar_legacy_parts: Dict[Tuple[str, str], List[Tuple[int, str, Path]]] = {}
    rar_entries: Dict[Tuple[str, str], Path] = {}

    for path in paths:
        parent_key = str(path.parent).lower()
        lower_name = path.name.lower()

        match = NUMBERED_ARCHIVE_RE.match(path.name)
        if match:
            base = str(match.group("base") or "")
            idx = int(str(match.group("idx") or "0") or "0")
            numbered_groups.setdefault((parent_key, base.lower()), []).append((idx, path.name, path))
            continue

        match = RAR_PART_RE.match(path.name)
        if match:
            prefix = str(match.group("prefix") or "")
            idx = int(str(match.group("idx") or "0") or "0")
            rar_part_groups.setdefault((parent_key, prefix.lower()), []).append((idx, path.name, path))
            continue

        match = ZIP_SPANNED_PART_RE.match(path.name)
        if match:
            prefix = str(match.group("prefix") or "")
            idx = int(str(match.group("idx") or "0") or "0")
            zip_spanned_parts.setdefault((parent_key, prefix.lower()), []).append((idx, path.name, path))
            continue

        match = RAR_LEGACY_PART_RE.match(path.name)
        if match:
            prefix = str(match.group("prefix") or "")
            idx = int(str(match.group("idx") or "0") or "0")
            rar_legacy_parts.setdefault((parent_key, prefix.lower()), []).append((idx, path.name, path))
            continue

        if lower_name.endswith(".zip"):
            prefix = path.name[:-4]
            zip_entries[(parent_key, prefix.lower())] = path
            continue

        if lower_name.endswith(".rar"):
            prefix = path.name[:-4]
            rar_entries[(parent_key, prefix.lower())] = path

    results: List[ArchiveSet] = []

    for (_parent_key, _base_lower), items in sorted(numbered_groups.items()):
        first_path = items[0][2]
        base_name = re.sub(r"(?i)\.\d{2,4}$", "", first_path.name)
        lower_base = base_name.lower()
        if lower_base.endswith(".7z"):
            archive_type = "seven_zip_numbered"
            detected_rule = ".7z.001"
        elif lower_base.endswith(".zip"):
            archive_type = "zip_numbered"
            detected_rule = ".zip.001"
        else:
            archive_type = "rar_numbered"
            detected_rule = ".rar.001"
        parts = _build_archive_parts(items)
        entry_file = next((part.path for part in parts if part.part_index == 1), None)
        continuity = _continuity_from_numeric_parts(
            [part.path.name for part in parts],
            start_index=1,
            format_name=lambda index, width, base_name=base_name: f"{base_name}.{index:0{width}d}",
        )
        continuity = _ensure_multi_volume_has_followup_part(
            parts=parts,
            continuity=continuity,
            next_part_name_builder=lambda index, base_name=base_name, width=max(3, _infer_numeric_suffix_width(parts[0].path.name)): f"{base_name}.{index:0{width}d}",
        )
        results.append(
            _finalize_archive_set(
                archive_type=archive_type,
                base_name=base_name,
                parts=parts,
                entry_file=entry_file,
                detected_rule=detected_rule,
                continuity=continuity,
            )
        )

    for (_parent_key, _prefix_lower), items in sorted(rar_part_groups.items()):
        parts = _build_archive_parts(items)
        prefix_display = re.sub(r"(?i)\.part\d+\.rar$", "", parts[0].path.name)
        entry_file = next((part.path for part in parts if part.part_index == 1), None)
        continuity = _continuity_from_numeric_parts(
            [part.path.name for part in parts],
            start_index=1,
            format_name=lambda index, width, prefix_display=prefix_display: f"{prefix_display}.part{index:0{width}d}.rar",
        )
        continuity = _ensure_multi_volume_has_followup_part(
            parts=parts,
            continuity=continuity,
            next_part_name_builder=lambda index, prefix_display=prefix_display, width=max(1, _infer_numeric_suffix_width(parts[0].path.name)): f"{prefix_display}.part{index:0{width}d}.rar",
        )
        results.append(
            _finalize_archive_set(
                archive_type="rar_part",
                base_name=prefix_display,
                parts=parts,
                entry_file=entry_file,
                detected_rule="partN.rar",
                continuity=continuity,
            )
        )

    for key, items in sorted(zip_spanned_parts.items()):
        parent_key, prefix_lower = key
        parts = _build_archive_parts(items)
        prefix_display = re.sub(r"(?i)\.z\d{2}$", "", parts[0].path.name)
        entry_file = zip_entries.get((parent_key, prefix_lower))
        continuity = _continuity_from_numeric_parts(
            [part.path.name for part in parts],
            start_index=1,
            format_name=lambda index, width, prefix_display=prefix_display: f"{prefix_display}.z{index:0{width}d}",
        )
        missing_parts = list(continuity.missing_parts)
        if entry_file is None:
            missing_parts.insert(0, f"{prefix_display}.zip")
            continuity = ContinuityResult(
                is_continuous=False,
                missing_parts=missing_parts,
                message=f"缺少分卷: {', '.join(missing_parts[:3])}",
            )
        else:
            continuity = ContinuityResult(
                is_continuous=continuity.is_continuous,
                missing_parts=missing_parts,
                message=continuity.message,
            )
        results.append(
            _finalize_archive_set(
                archive_type="zip_spanned",
                base_name=prefix_display,
                parts=parts,
                entry_file=entry_file,
                detected_rule=".z01+.zip",
                continuity=continuity,
            )
        )

    for key, items in sorted(rar_legacy_parts.items()):
        parent_key, prefix_lower = key
        parts = _build_archive_parts(items)
        prefix_display = re.sub(r"(?i)\.r\d{2}$", "", parts[0].path.name)
        entry_file = rar_entries.get((parent_key, prefix_lower))
        continuity = _continuity_from_numeric_parts(
            [part.path.name for part in parts],
            start_index=0,
            format_name=lambda index, width, prefix_display=prefix_display: f"{prefix_display}.r{index:0{width}d}",
        )
        missing_parts = list(continuity.missing_parts)
        if entry_file is None:
            missing_parts.insert(0, f"{prefix_display}.rar")
            continuity = ContinuityResult(
                is_continuous=False,
                missing_parts=missing_parts,
                message=f"缺少分卷: {', '.join(missing_parts[:3])}",
            )
        else:
            continuity = ContinuityResult(
                is_continuous=continuity.is_continuous,
                missing_parts=missing_parts,
                message=continuity.message,
            )
        results.append(
            _finalize_archive_set(
                archive_type="rar_legacy",
                base_name=prefix_display,
                parts=parts,
                entry_file=entry_file,
                detected_rule=".rar+.r00",
                continuity=continuity,
            )
        )

    return sorted(results, key=lambda item: (item.base_name.lower(), item.detected_rule))


def check_parts_continuity(archive_set: ArchiveSet) -> ContinuityResult:
    """对已识别的归档集合重新执行连续性检查。"""
    return ContinuityResult(
        is_continuous=bool(archive_set.is_complete or not archive_set.missing_parts),
        missing_parts=list(archive_set.missing_parts),
        message="" if not archive_set.missing_parts else f"缺少分卷: {', '.join(archive_set.missing_parts[:3])}",
    )


def select_entry_file(archive_set: ArchiveSet) -> Path:
    """选择一套分卷归档的确定性入口卷。"""
    if archive_set.entry_file is None:
        raise ValueError(f"归档入口卷不明确: {archive_set.base_name}")
    return archive_set.entry_file


def build_archive_set_for_path(
    archive_path: Path | str,
    *,
    files: Optional[Iterable[Path | str]] = None,
) -> ArchiveSet:
    """按给定路径构造归档集合；若该路径不属于分卷，则退化为单文件归档。"""
    target = archive_path if isinstance(archive_path, Path) else Path(str(archive_path))
    file_scope = _normalize_paths(files) if files is not None else [target]
    if all(path.name.lower() != target.name.lower() for path in file_scope):
        file_scope.append(target)

    for archive_set in detect_archive_sets(file_scope):
        if archive_set.contains_path(target):
            return archive_set
        archive_type = str(getattr(archive_set, "archive_type", "") or "").strip().lower()
        base_name = str(getattr(archive_set, "base_name", "") or "").strip().lower()
        if archive_type in {"seven_zip_numbered", "zip_numbered", "rar_numbered"} and base_name == target.name.lower():
            # 兼容同时存在 `foo.zip` 与 `foo.zip.001/.002...` 的资源。
            # 这类资源的实际入口卷是 `.001`，但上层逻辑有时会把 `foo.zip`
            # 当成当前文件传入，这里应回退到整套 numbered archive，而不是误判成单文件 zip。
            return archive_set

    lower_name = target.name.lower()
    if lower_name.endswith(".7z"):
        archive_type = "single_7z"
    elif lower_name.endswith(".zip"):
        archive_type = "single_zip"
    elif lower_name.endswith(".rar"):
        archive_type = "single_rar"
    else:
        archive_type = "single_file"

    part = ArchivePart(path=target, part_index=0, label=target.name)
    return ArchiveSet(
        archive_type=archive_type,
        base_name=target.name,
        parts=[part],
        entry_file=target,
        missing_parts=[],
        is_complete=True,
        detected_rule="single",
    )
