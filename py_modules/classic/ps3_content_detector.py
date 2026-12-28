from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

from classic.archive_detector import build_archive_set_for_path
from classic.archive_models import ArchiveSet


PS3_CONTENT_JB_FOLDER = "jb_folder"
PS3_CONTENT_ISO = "iso"
PS3_CONTENT_PKG = "pkg"
PS3_CONTENT_NESTED_ARCHIVE = "nested_archive"
PS3_CONTENT_UNKNOWN = "unknown"

_NUMBERED_ARCHIVE_RE = re.compile(r"(?i)^.+\.(?:7z|zip|rar)\.\d{2,4}$")
_RAR_PART_RE = re.compile(r"(?i)^.+\.part\d+\.rar$")
_RAR_LEGACY_RE = re.compile(r"(?i)^.+\.r\d{2}$")
_ARCHIVE_SUFFIXES = (".7z", ".zip", ".rar")


@dataclass(frozen=True)
class Ps3ContentCandidate:
    kind: str
    path: Path
    depth: int
    score: int
    note: str = ""
    archive_missing_parts: Tuple[str, ...] = ()


@dataclass
class Ps3ContentDetectionResult:
    kind: str
    path: Optional[Path]
    candidates: List[Ps3ContentCandidate] = field(default_factory=list)
    message: str = ""


def looks_like_ps3_game_dir(path: Path | str) -> bool:
    target = Path(path).expanduser()
    if not target.exists() or not target.is_dir():
        return False

    markers = (
        target / "PS3_DISC.SFB",
        target / "PS3_GAME" / "USRDIR" / "EBOOT.BIN",
        target / "PS3_GAME" / "PARAM.SFO",
        target / "USRDIR" / "EBOOT.BIN",
        target / "PARAM.SFO",
    )
    return any(marker.exists() for marker in markers)


def is_ps3_iso_file(path: Path | str) -> bool:
    target = Path(path)
    return target.is_file() and target.suffix.lower() == ".iso"


def is_ps3_pkg_file(path: Path | str) -> bool:
    target = Path(path)
    if not target.is_file():
        return False
    if target.suffix.lower() != ".pkg":
        return False
    name = target.name.lower()
    return "ps3updat" not in name and "firmware" not in name


def is_archive_candidate(path: Path | str) -> bool:
    target = Path(path)
    if not target.is_file():
        return False
    name = target.name
    lower = name.lower()
    if lower.endswith(_ARCHIVE_SUFFIXES):
        return True
    return bool(_NUMBERED_ARCHIVE_RE.match(name) or _RAR_PART_RE.match(name) or _RAR_LEGACY_RE.match(name))


def _path_depth(root: Path, candidate: Path) -> int:
    try:
        return max(0, len(candidate.relative_to(root).parts))
    except Exception:
        return max(0, len(candidate.parts) - len(root.parts))


def _file_size(path: Path) -> int:
    try:
        return max(0, int(path.stat().st_size))
    except Exception:
        return 0


def _candidate_sort_key(candidate: Ps3ContentCandidate) -> Tuple[int, int, int, int]:
    return (-int(candidate.score), int(candidate.depth), -_file_size(candidate.path), len(str(candidate.path)))


def _candidate_message(candidate: Optional[Ps3ContentCandidate]) -> str:
    if candidate is None:
        return "未识别到可用的 PS3 内容"
    if candidate.kind == PS3_CONTENT_JB_FOLDER:
        return f"识别到 PS3 游戏目录: {candidate.path.name}"
    if candidate.kind == PS3_CONTENT_ISO:
        return f"识别到 PS3 ISO: {candidate.path.name}"
    if candidate.kind == PS3_CONTENT_PKG:
        return f"识别到 PS3 PKG: {candidate.path.name}"
    if candidate.kind == PS3_CONTENT_NESTED_ARCHIVE:
        return f"识别到内嵌压缩包: {candidate.path.name}"
    return "未识别到可用的 PS3 内容"


def _record_candidate(
    bucket: Dict[str, Ps3ContentCandidate],
    candidate: Ps3ContentCandidate,
) -> None:
    key = str(candidate.path.resolve()).lower()
    current = bucket.get(key)
    if current is None or _candidate_sort_key(candidate) < _candidate_sort_key(current):
        bucket[key] = candidate


def _scan_archive_candidate(path: Path, siblings: Iterable[Path]) -> Optional[Ps3ContentCandidate]:
    archive_set = build_archive_set_for_path(path, files=siblings)
    if archive_set.archive_type == "single_file":
        return None

    entry_file = Path(archive_set.entry_file or path)
    note = archive_set.detected_rule or archive_set.archive_type
    if archive_set.missing_parts:
        note = f"{note} missing={','.join(list(archive_set.missing_parts)[:3])}"
    return Ps3ContentCandidate(
        kind=PS3_CONTENT_NESTED_ARCHIVE,
        path=entry_file,
        depth=0,
        score=40,
        note=note,
        archive_missing_parts=tuple(str(item or "").strip() for item in list(archive_set.missing_parts or []) if str(item or "").strip()),
    )


def detect_ps3_content(root: Path | str, *, max_depth: int = 8) -> Ps3ContentDetectionResult:
    target = Path(root).expanduser().resolve()
    if not target.exists():
        return Ps3ContentDetectionResult(kind=PS3_CONTENT_UNKNOWN, path=None, message=f"路径不存在: {target}")

    candidates: Dict[str, Ps3ContentCandidate] = {}

    if target.is_file():
        if looks_like_ps3_game_dir(target):
            direct = Ps3ContentCandidate(kind=PS3_CONTENT_JB_FOLDER, path=target, depth=0, score=100)
            return Ps3ContentDetectionResult(kind=direct.kind, path=direct.path, candidates=[direct], message=_candidate_message(direct))
        if is_ps3_iso_file(target):
            direct = Ps3ContentCandidate(kind=PS3_CONTENT_ISO, path=target, depth=0, score=80)
            return Ps3ContentDetectionResult(kind=direct.kind, path=direct.path, candidates=[direct], message=_candidate_message(direct))
        if is_ps3_pkg_file(target):
            direct = Ps3ContentCandidate(kind=PS3_CONTENT_PKG, path=target, depth=0, score=60)
            return Ps3ContentDetectionResult(kind=direct.kind, path=direct.path, candidates=[direct], message=_candidate_message(direct))
        if is_archive_candidate(target):
            direct = _scan_archive_candidate(target, [target])
            if direct is not None:
                return Ps3ContentDetectionResult(kind=direct.kind, path=direct.path, candidates=[direct], message=_candidate_message(direct))
        return Ps3ContentDetectionResult(kind=PS3_CONTENT_UNKNOWN, path=None, message=f"无法识别 PS3 内容: {target.name}")

    if looks_like_ps3_game_dir(target):
        _record_candidate(
            candidates,
            Ps3ContentCandidate(kind=PS3_CONTENT_JB_FOLDER, path=target, depth=0, score=100),
        )

    base_depth = len(target.parts)
    for dirpath, dirnames, filenames in os.walk(target):
        current = Path(dirpath)
        depth = max(0, len(current.parts) - base_depth)
        if depth >= max_depth:
            dirnames[:] = []

        if current != target and looks_like_ps3_game_dir(current):
            _record_candidate(
                candidates,
                Ps3ContentCandidate(kind=PS3_CONTENT_JB_FOLDER, path=current, depth=depth, score=100),
            )

        sibling_paths = [current / name for name in filenames]
        for name in filenames:
            file_path = current / name
            file_depth = max(0, len(file_path.parts) - base_depth)

            if is_ps3_iso_file(file_path):
                _record_candidate(
                    candidates,
                    Ps3ContentCandidate(kind=PS3_CONTENT_ISO, path=file_path, depth=file_depth, score=80),
                )
                continue

            if is_ps3_pkg_file(file_path):
                _record_candidate(
                    candidates,
                    Ps3ContentCandidate(kind=PS3_CONTENT_PKG, path=file_path, depth=file_depth, score=60),
                )
                continue

            if is_archive_candidate(file_path):
                archive_candidate = _scan_archive_candidate(file_path, sibling_paths)
                if archive_candidate is not None:
                    archive_candidate = Ps3ContentCandidate(
                        kind=archive_candidate.kind,
                        path=archive_candidate.path,
                        depth=file_depth,
                        score=archive_candidate.score,
                        note=archive_candidate.note,
                        archive_missing_parts=archive_candidate.archive_missing_parts,
                    )
                    _record_candidate(candidates, archive_candidate)

    ordered = sorted(candidates.values(), key=_candidate_sort_key)
    primary = ordered[0] if ordered else None
    return Ps3ContentDetectionResult(
        kind=str(primary.kind) if primary is not None else PS3_CONTENT_UNKNOWN,
        path=primary.path if primary is not None else None,
        candidates=ordered,
        message=_candidate_message(primary),
    )
