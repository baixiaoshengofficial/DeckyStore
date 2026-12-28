from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Optional


@dataclass(frozen=True)
class ArchivePart:
    """归档集合中的单个分卷。"""

    path: Path
    part_index: int
    label: str


@dataclass
class ContinuityResult:
    """分卷连续性检查结果。"""

    is_continuous: bool
    missing_parts: List[str] = field(default_factory=list)
    message: str = ""


@dataclass
class ArchiveSet:
    """一套可独立校验/解压的归档集合。"""

    archive_type: str
    base_name: str
    parts: List[ArchivePart]
    entry_file: Optional[Path]
    missing_parts: List[str] = field(default_factory=list)
    is_complete: bool = False
    detected_rule: str = ""
    validation_passed: bool = False
    validation_error: str = ""

    def contains_path(self, path: Path | str) -> bool:
        target = Path(path).name.lower()
        for part in self.parts:
            if part.path.name.lower() == target:
                return True
        if self.entry_file is not None and self.entry_file.name.lower() == target:
            return True
        return False
