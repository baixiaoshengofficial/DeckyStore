# game_catalog.py - 游戏目录加载与检索
#
# 该模块负责读取 CSV、合并封面索引，并提供分组后的分页检索能力。

from __future__ import annotations

import csv
import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional
from urllib.parse import parse_qs, urlparse

import decky

from classic import config

CATALOG_PLATFORM_PC = "pc"
CATALOG_PLATFORM_NS = "ns"
CATALOG_PLATFORM_PS1 = "ps1"
CATALOG_PLATFORM_PS2 = "ps2"
CATALOG_PLATFORM_PS3 = "ps3"
CATALOG_PLATFORM_PSP = "psp"
CATALOG_PLATFORM_3DS = "3ds"
CATALOG_PLATFORM_GBA = "gba"
CATALOG_PLATFORM_NDS = "nds"
CATALOG_PLATFORM_FC = "fc"
CATALOG_PLATFORM_MD = "md"
CATALOG_PLATFORM_ARCADE = "arcade"
CATALOG_PRIMARY_PLATFORMS = {CATALOG_PLATFORM_PC, CATALOG_PLATFORM_NS}
CATALOG_ALL_PLATFORMS = {
    CATALOG_PLATFORM_PC,
    CATALOG_PLATFORM_NS,
    CATALOG_PLATFORM_PS1,
    CATALOG_PLATFORM_PS2,
    CATALOG_PLATFORM_PS3,
    CATALOG_PLATFORM_PSP,
    CATALOG_PLATFORM_3DS,
    CATALOG_PLATFORM_GBA,
    CATALOG_PLATFORM_NDS,
    CATALOG_PLATFORM_FC,
    CATALOG_PLATFORM_MD,
    CATALOG_PLATFORM_ARCADE,
}
CATALOG_BROWSABLE_WITHOUT_SHARE_URL = {CATALOG_PLATFORM_3DS, CATALOG_PLATFORM_FC, CATALOG_PLATFORM_ARCADE}


@dataclass
class CatalogCoverRecord:
    """预构建封面索引记录。"""

    game_id: str
    title: str
    title_key: str
    cover_url: str
    square_cover_url: str
    app_id: int


@dataclass
class GameCatalogEntry:
    """单条游戏目录记录。"""

    game_id: str
    title: str
    platform: str
    category_parent: str
    categories: str
    down_url: str
    pwd: str
    openpath: str
    size_bytes: int
    size_text: str
    install_size_bytes: int
    install_size_text: str
    app_id: int
    cover_url: str = ""
    square_cover_url: str = ""
    archive_password: str = ""
    title_zh: str = ""
    title_en: str = ""
    version: str = ""
    file_name: str = ""
    validity: str = ""
    ps3_title_id: str = ""
    catalog_index: int = 0

    def to_dict(self) -> Dict[str, object]:
        """转为前端可用字典。"""
        return {
            "game_id": self.game_id,
            "title": self.title,
            "platform": self.platform,
            "category_parent": self.category_parent,
            "categories": self.categories,
            "down_url": self.down_url,
            "pwd": self.pwd,
            "openpath": self.openpath,
            "size_bytes": self.size_bytes,
            "size_text": self.size_text,
            "install_size_bytes": self.install_size_bytes,
            "install_size_text": self.install_size_text,
            "app_id": self.app_id,
            "cover_url": self.cover_url,
            "square_cover_url": self.square_cover_url,
            "archive_password": self.archive_password,
            "title_zh": self.title_zh,
            "title_en": self.title_en,
            "version": self.version,
            "file_name": self.file_name,
            "validity": self.validity,
            "ps3_title_id": self.ps3_title_id,
        }


def _safe_int(value: object) -> int:
    """安全解析整数字段。"""
    try:
        return int(str(value).strip())
    except Exception:
        return 0


def _parse_size_bytes(value: object) -> int:
    """解析目录里的体积文本，兼容 1.5 GB / 800M / 1024KB / 文件夹。"""
    text = str(value or "").strip()
    if not text:
        return 0
    normalized = text.replace(" ", "").upper()
    if normalized in {"文件夹", "FOLDER", "-", "--", "未知"}:
        return 0
    match = re.match(r"^(\d+(?:\.\d+)?)\s*([KMGTP]?)(?:I)?B?$", normalized)
    if not match:
        return 0
    number = float(match.group(1) or 0)
    unit = str(match.group(2) or "").upper()
    multiplier = {
        "": 1,
        "K": 1024,
        "M": 1024 ** 2,
        "G": 1024 ** 3,
        "T": 1024 ** 4,
        "P": 1024 ** 5,
    }.get(unit, 1)
    try:
        return max(0, int(number * multiplier))
    except Exception:
        return 0


def _normalize_title(raw: str) -> str:
    """标准化标题，去除多余空白。"""
    return " ".join((raw or "").replace("\u3000", " ").strip().split())


def normalize_catalog_platform(platform_value: object, category_parent: object = "") -> str:
    """将目录平台统一归一化为 pc / ns / ps1 / ps2 / ps3 / psp / 3ds / gba / nds / fc / md / arcade。"""
    normalized = str(platform_value or "").strip().lower()
    if normalized in {CATALOG_PLATFORM_PC, "windows"}:
        return CATALOG_PLATFORM_PC
    if normalized in {CATALOG_PLATFORM_NS, "switch"}:
        return CATALOG_PLATFORM_NS
    if normalized == CATALOG_PLATFORM_PS1:
        return CATALOG_PLATFORM_PS1
    if normalized == CATALOG_PLATFORM_PS2:
        return CATALOG_PLATFORM_PS2
    if normalized == CATALOG_PLATFORM_PS3:
        return CATALOG_PLATFORM_PS3
    if normalized == CATALOG_PLATFORM_PSP:
        return CATALOG_PLATFORM_PSP
    if normalized in {CATALOG_PLATFORM_3DS, "n3ds", "new3ds", "new-3ds"}:
        return CATALOG_PLATFORM_3DS
    if normalized == CATALOG_PLATFORM_GBA:
        return CATALOG_PLATFORM_GBA
    if normalized == CATALOG_PLATFORM_NDS:
        return CATALOG_PLATFORM_NDS
    if normalized in {CATALOG_PLATFORM_FC, "nes"}:
        return CATALOG_PLATFORM_FC
    if normalized in {CATALOG_PLATFORM_MD, "genesis", "megadrive", "mega_drive", "mega-drive"}:
        return CATALOG_PLATFORM_MD
    if normalized == CATALOG_PLATFORM_ARCADE or "arcade" in normalized:
        return CATALOG_PLATFORM_ARCADE
    if str(category_parent or "").strip() == "527":
        return CATALOG_PLATFORM_NS
    category_text = str(category_parent or "").strip().lower()
    if category_text == CATALOG_PLATFORM_PS1:
        return CATALOG_PLATFORM_PS1
    if category_text == CATALOG_PLATFORM_PS2:
        return CATALOG_PLATFORM_PS2
    if category_text == CATALOG_PLATFORM_PS3:
        return CATALOG_PLATFORM_PS3
    if category_text == CATALOG_PLATFORM_PSP:
        return CATALOG_PLATFORM_PSP
    if category_text in {CATALOG_PLATFORM_3DS, "n3ds", "new3ds", "new-3ds"}:
        return CATALOG_PLATFORM_3DS
    if category_text == CATALOG_PLATFORM_GBA:
        return CATALOG_PLATFORM_GBA
    if category_text == CATALOG_PLATFORM_NDS:
        return CATALOG_PLATFORM_NDS
    if category_text == CATALOG_PLATFORM_FC:
        return CATALOG_PLATFORM_FC
    if category_text in {CATALOG_PLATFORM_MD, "genesis", "megadrive", "mega_drive", "mega-drive"}:
        return CATALOG_PLATFORM_MD
    if category_text == CATALOG_PLATFORM_ARCADE or "街机" in category_text:
        return CATALOG_PLATFORM_ARCADE
    return CATALOG_PLATFORM_PC


def is_switch_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为 Switch。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_NS


def is_ps1_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为 PS1。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_PS1


def is_ps2_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为 PS2。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_PS2


def is_ps3_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为 PS3。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_PS3


def is_psp_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为 PSP。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_PSP


def is_gba_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为 GBA。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_GBA


def is_3ds_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为 3DS。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_3DS


def is_nds_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为 NDS。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_NDS


def is_fc_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为 FC。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_FC


def is_md_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为 MD。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_MD


def is_arcade_catalog_platform(platform_value: object, category_parent: object = "") -> bool:
    """判断目录平台是否为街机。"""
    return normalize_catalog_platform(platform_value, category_parent) == CATALOG_PLATFORM_ARCADE


def _normalize_catalog_title_key(raw_title: str) -> str:
    """构造稳定分组/匹配标题键。"""
    raw = re.sub(r"\s+", " ", str(raw_title or "")).strip()
    if not raw:
        return ""

    parts = [part.strip() for part in re.split(r"[\/|｜]", raw) if part.strip()]
    english_parts = [part for part in parts if re.search(r"[A-Za-z]", part)]
    english = english_parts[-1] if english_parts else ""
    if english:
        key = re.sub(r"[\u2010-\u2015]", "-", english)
        key = re.sub(r"[^A-Za-z0-9]+", " ", key).strip().lower()
        key = re.sub(
            r"\b(digital\s+deluxe|deluxe|gold|ultimate|complete|definitive|collector'?s|premium)\s+edition\b",
            "",
            key,
        )
        key = re.sub(r"\s+edition\b", "", key)
        key = re.sub(r"\s+", " ", key).strip()
        return key

    cn = parts[0] if parts else raw
    key = re.sub(r"\s+", " ", cn)
    key = re.sub(r"(?:\s*[（(【\[].*?[）)】\]])+$", "", key).strip()
    key = re.sub(r"(数字豪华版|豪华版|黄金版|终极版|完整版|完全版|决定版|年度版|传奇版|典藏版|加强版)\s*$", "", key).strip()
    return key.lower() if key else ""


_MULTI_DISC_PATTERN_TEXT = (
    r"(?:\b(?:umd|disc|disk|cd)[\s._-]*[0-9A-Za-z一二三四五六七八九十两兩甲乙丙丁]+\b)"
    r"|(?:\b[0-9A-Za-z一二三四五六七八九十两兩甲乙丙丁]+[\s._-]*(?:disc|disk|cd)\b)"
    r"|(?:第?\s*[0-9A-Za-z一二三四五六七八九十两兩甲乙丙丁]+\s*[盘碟張张])"
    r"|(?:[ABCD甲乙丙丁][\s._-]*盘)"
)
_MULTI_DISC_RE = re.compile(_MULTI_DISC_PATTERN_TEXT, re.IGNORECASE)
_DISC_DIGIT_RE = re.compile(r"(?i)(?:umd[\s._-]*)?(?:disc|disk|cd)[\s._-]*([0-9]{1,2}|[A-D])")
_DISC_DIGIT_PREFIX_RE = re.compile(r"(?i)\b([0-9]{1,2}|[A-D])[\s._-]*(?:disc|disk|cd)\b")
_DISC_CN_RE = re.compile(r"第?\s*([0-9一二三四五六七八九十两兩甲乙丙丁ABCDabcd]{1,3})\s*[盘碟張张]")


def _strip_multi_disc_markers(raw: object) -> str:
    text = _normalize_title(str(raw or ""))
    if not text:
        return ""
    stripped = _MULTI_DISC_RE.sub(" ", text)
    stripped = re.sub(r"\(\s*\)", " ", stripped)
    stripped = re.sub(r"（\s*）", " ", stripped)
    stripped = re.sub(r"\[\s*\]", " ", stripped)
    stripped = re.sub(r"【\s*】", " ", stripped)
    return _normalize_title(stripped)


def _parse_disc_index_token(raw: object) -> int:
    text = str(raw or "").strip()
    if not text:
        return 0
    lowered = text.casefold()
    if lowered.isdigit():
        try:
            return max(0, int(lowered))
        except Exception:
            return 0
    alpha_map = {
        "a": 1,
        "b": 2,
        "c": 3,
        "d": 4,
        "甲": 1,
        "乙": 2,
        "丙": 3,
        "丁": 4,
        "一": 1,
        "二": 2,
        "两": 2,
        "兩": 2,
        "三": 3,
        "四": 4,
        "五": 5,
        "六": 6,
        "七": 7,
        "八": 8,
        "九": 9,
        "十": 10,
    }
    if lowered in alpha_map:
        return alpha_map[lowered]
    if len(lowered) == 2 and lowered.startswith("十") and lowered[1] in alpha_map:
        return 10 + alpha_map[lowered[1]]
    if len(lowered) == 2 and lowered.endswith("十") and lowered[0] in alpha_map:
        return alpha_map[lowered[0]] * 10
    if len(lowered) == 3 and lowered[1] == "十" and lowered[0] in alpha_map and lowered[2] in alpha_map:
        return alpha_map[lowered[0]] * 10 + alpha_map[lowered[2]]
    return 0


def _extract_disc_index_from_text(raw: object) -> int:
    text = _normalize_title(str(raw or ""))
    if not text:
        return 0
    for pattern in (_DISC_DIGIT_RE, _DISC_DIGIT_PREFIX_RE, _DISC_CN_RE):
        matched = pattern.search(text)
        if not matched:
            continue
        index = _parse_disc_index_token(matched.group(1))
        if index > 0:
            return index
    return 0


def _entry_disc_index(entry: GameCatalogEntry) -> int:
    for value in (
        getattr(entry, "title", ""),
        getattr(entry, "title_zh", ""),
        getattr(entry, "title_en", ""),
        getattr(entry, "version", ""),
        getattr(entry, "file_name", ""),
        getattr(entry, "openpath", ""),
    ):
        index = _extract_disc_index_from_text(value)
        if index > 0:
            return index
    return 0


def _looks_like_multi_disc_entry(entry: GameCatalogEntry) -> bool:
    return _entry_disc_index(entry) > 0


def _build_multi_disc_group_key(entry: GameCatalogEntry) -> str:
    platform = normalize_catalog_platform(getattr(entry, "platform", ""), getattr(entry, "category_parent", ""))
    if platform not in {CATALOG_PLATFORM_PS2, CATALOG_PLATFORM_PS3, CATALOG_PLATFORM_PSP}:
        return ""
    if not _looks_like_multi_disc_entry(entry):
        return ""

    title_key = (
        _normalize_catalog_title_key(_strip_multi_disc_markers(getattr(entry, "title_zh", "")))
        or _normalize_catalog_title_key(_strip_multi_disc_markers(getattr(entry, "title_en", "")))
        or _normalize_catalog_title_key(_strip_multi_disc_markers(getattr(entry, "title", "")))
    )
    share_key = str(getattr(entry, "down_url", "") or "").strip().casefold()
    pwd_key = str(getattr(entry, "pwd", "") or "").strip().casefold()
    if not title_key:
        return ""
    return f"multidisc:{platform}:{title_key}:{share_key}:{pwd_key}"


def _catalog_group_key(entry: GameCatalogEntry) -> str:
    multi_disc_key = _build_multi_disc_group_key(entry)
    if multi_disc_key:
        return multi_disc_key
    app_id = _safe_int(getattr(entry, "app_id", 0))
    platform = normalize_catalog_platform(entry.platform, entry.category_parent)
    if app_id > 0:
        return f"platform:{platform}:appid:{app_id}"
    normalized = _normalize_catalog_title_key(str(getattr(entry, "title", "") or ""))
    if normalized:
        return f"platform:{platform}:title:{normalized}" if platform else f"title:{normalized}"
    return f"misc:{str(getattr(entry, 'game_id', '') or getattr(entry, 'title', '') or '').strip()}"


def _variant_sort_weight(title_raw: str) -> int:
    title = str(title_raw or "")
    lower = title.lower()
    weight = 0
    if re.search(r"(豪华版|数字豪华版|黄金版|终极版|完整版|完全版|决定版|年度版|传奇版|典藏版|加强版)", title):
        weight += 10
    if re.search(r"(deluxe|digital deluxe|gold|ultimate|complete|definitive|collector|premium)\s+edition", lower):
        weight += 10
    if re.search(r"\b(beta|demo|test|playtest)\b", lower):
        weight += 30
    return weight


def _extract_variant_version_token(entry: GameCatalogEntry) -> str:
    candidates = [
        str(getattr(entry, "openpath", "") or "").strip(),
        str(getattr(entry, "title", "") or "").strip(),
    ]
    for candidate in candidates:
        if not candidate:
            continue
        match = re.search(r"(?:^|[^A-Za-z0-9])v?(\d+(?:[._-]\d+){1,5})", candidate, flags=re.IGNORECASE)
        if match and match.group(1):
            return re.sub(r"[._-]+", ".", match.group(1))
    return ""


def _compare_version_tokens_desc(left_raw: str, right_raw: str) -> int:
    left = str(left_raw or "").strip()
    right = str(right_raw or "").strip()
    if not left and not right:
        return 0
    if not left:
        return 1
    if not right:
        return -1

    def to_parts(value: str) -> List[int]:
        out: List[int] = []
        for part in value.split("."):
            try:
                out.append(int(part))
            except Exception:
                continue
        return out

    left_parts = to_parts(left)
    right_parts = to_parts(right)
    length = max(len(left_parts), len(right_parts))
    for index in range(length):
        l = left_parts[index] if index < len(left_parts) else 0
        r = right_parts[index] if index < len(right_parts) else 0
        if l != r:
            return -1 if l > r else 1
    return 0


def _sort_catalog_variants(items: List[GameCatalogEntry]) -> List[GameCatalogEntry]:
    def sort_key(entry: GameCatalogEntry):
        version = _extract_variant_version_token(entry)
        version_parts = tuple(-part for part in [int(p) for p in version.split(".") if p.isdigit()]) if version else ()
        disc_index = _entry_disc_index(entry)
        return (
            0 if disc_index > 0 else 1,
            disc_index if disc_index > 0 else 10**6,
            0 if version else 1,
            version_parts,
            _variant_sort_weight(entry.title),
            len(str(entry.title or "")),
            -_safe_int(entry.size_bytes),
            _safe_int(entry.catalog_index),
        )

    return sorted(list(items or []), key=sort_key)


def _title_sort_key(raw_title: str) -> str:
    normalized = _normalize_catalog_title_key(raw_title)
    return normalized or str(raw_title or "").casefold()


def _build_store_square_cover_url(app_id: int) -> str:
    app = _safe_int(app_id)
    if app <= 0:
        return ""
    return f"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{app}/library_600x900_2x.jpg"


def _is_valid_tianyi_url(url: str) -> bool:
    """判断是否是支持的天翼分享链接。"""
    value = (url or "").strip()
    if value.startswith("https://cloud.189.cn/t/") or value.startswith("http://cloud.189.cn/t/"):
        return True
    if not value:
        return False
    try:
        parsed = urlparse(value)
    except Exception:
        return False
    if str(parsed.netloc or "").strip().lower() != "cloud.189.cn":
        return False
    if str(parsed.path or "").rstrip("/").lower() != "/web/share":
        return False
    query = parse_qs(str(parsed.query or ""), keep_blank_values=False)
    for key in ("code", "shareCode", "sharecode", "share_code"):
        values = query.get(key)
        if values and str(values[0] or "").strip():
            return True
    return False


def resolve_default_catalog_path() -> str:
    """解析默认目录文件路径。"""
    candidates: List[Path] = []

    env_path = (os.getenv("FRIENDECK_GAME_CATALOG_CSV") or "").strip()
    if env_path:
        candidates.append(Path(env_path))

    plugin_dir = getattr(decky, "DECKY_PLUGIN_DIR", None)
    if plugin_dir:
        root = Path(plugin_dir)
        candidates.append(root / "defaults" / "tianyi_catalog" / "freedeck_catalog.csv")
        candidates.append(root / "defaults" / "tianyi_catalog" / "gamebox_all_links_20260221_234730.csv")
        candidates.append(root / "defaults" / "tianyi_catalog.csv")

    cwd = Path.cwd()
    candidates.append(cwd / "exports" / "freedeck_catalog.csv")
    candidates.append(cwd / "exports" / "gamebox_all_links_20260221_234730.csv")
    candidates.append(cwd / "freedeck_catalog.csv")
    candidates.append(cwd / "gamebox_all_links_20260221_234730.csv")

    for path in candidates:
        try:
            resolved = path.expanduser().resolve()
        except Exception:
            continue
        if resolved.is_file():
            return str(resolved)

    return ""


def resolve_default_fc_catalog_path() -> str:
    """解析默认 FC 目录文件路径。"""
    candidates: List[Path] = []

    plugin_dir = getattr(decky, "DECKY_PLUGIN_DIR", None)
    if plugin_dir:
        root = Path(plugin_dir)
        candidates.append(root / "defaults" / "tianyi_catalog" / "fc_catalog.csv")

    cwd = Path.cwd()
    candidates.append(cwd / "defaults" / "tianyi_catalog" / "fc_catalog.csv")
    candidates.append(cwd / "fc_catalog.csv")

    for path in candidates:
        try:
            resolved = path.expanduser().resolve()
        except Exception:
            continue
        if resolved.is_file():
            return str(resolved)

    return ""


def resolve_default_catalog_cover_index_path() -> str:
    """解析默认封面索引 CSV 路径。"""
    candidates: List[Path] = []

    env_path = (os.getenv("FRIENDECK_GAME_COVER_INDEX_CSV") or "").strip()
    if env_path:
        candidates.append(Path(env_path))

    plugin_dir = getattr(decky, "DECKY_PLUGIN_DIR", None)
    if plugin_dir:
        root = Path(plugin_dir)
        candidates.append(root / "defaults" / "tianyi_catalog" / "freedeck_cover_index.csv")
        candidates.append(root / "defaults" / "tianyi_catalog" / "gamebox_cover_index.csv")

    cwd = Path.cwd()
    candidates.append(cwd / "defaults" / "tianyi_catalog" / "freedeck_cover_index.csv")
    candidates.append(cwd / "defaults" / "tianyi_catalog" / "gamebox_cover_index.csv")
    candidates.append(cwd / "freedeck_cover_index.csv")
    candidates.append(cwd / "gamebox_cover_index.csv")

    for path in candidates:
        try:
            resolved = path.expanduser().resolve()
        except Exception:
            continue
        if resolved.is_file():
            return str(resolved)

    return ""


class GameCatalog:
    """游戏目录仓库。"""

    def __init__(self, csv_path: str):
        self.csv_path = csv_path
        self.cover_index_path = resolve_default_catalog_cover_index_path()
        self.entries: List[GameCatalogEntry] = []
        self.entries_by_game_id: Dict[str, GameCatalogEntry] = {}
        self.entries_by_platform: Dict[str, List[GameCatalogEntry]] = {}
        self.cover_records_by_game_id: Dict[str, CatalogCoverRecord] = {}
        self.cover_records_by_title_key: Dict[str, CatalogCoverRecord] = {}
        self.cover_records_by_app_id: Dict[int, CatalogCoverRecord] = {}
        self.invalid_rows = 0
        self._loaded_csv_path = ""
        self._loaded_csv_mtime_ns = 0
        self._loaded_cover_index_path = ""
        self._loaded_cover_index_mtime_ns = 0
        self._grouped_items_cache: Dict[tuple, List[Dict[str, object]]] = {}

    def _file_mtime_ns(self, path: str) -> int:
        normalized = str(path or "").strip()
        if not normalized or not os.path.isfile(normalized):
            return 0
        try:
            return int(os.stat(normalized).st_mtime_ns or 0)
        except Exception:
            return 0

    def _needs_reload(self) -> bool:
        current_csv_path = str(self.csv_path or "").strip()
        current_cover_index_path = str(self.cover_index_path or "").strip()
        if not self.entries:
            return True
        if current_csv_path != self._loaded_csv_path:
            return True
        if current_cover_index_path != self._loaded_cover_index_path:
            return True
        if self._file_mtime_ns(current_csv_path) != self._loaded_csv_mtime_ns:
            return True
        if self._file_mtime_ns(current_cover_index_path) != self._loaded_cover_index_mtime_ns:
            return True
        return False

    def ensure_loaded(self, force: bool = False) -> None:
        """在目录文件变化后自动重载，避免插件进程长期持有旧 CSV。"""
        if force or self._needs_reload():
            self.load()

    def _entry_platform(self, entry: GameCatalogEntry) -> str:
        """读取条目平台。"""
        try:
            return normalize_catalog_platform(
                getattr(entry, "platform", ""),
                getattr(entry, "category_parent", ""),
            )
        except Exception:
            return CATALOG_PLATFORM_PC

    def _load_cover_index(self) -> None:
        self.cover_records_by_game_id = {}
        self.cover_records_by_title_key = {}
        self.cover_records_by_app_id = {}
        cover_index_path = str(self.cover_index_path or "").strip()
        if not cover_index_path or not os.path.isfile(cover_index_path):
            return

        count = 0
        with open(cover_index_path, "r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                if not isinstance(row, dict):
                    continue
                title = _normalize_title(row.get("title", row.get("post_title", "")))
                app_id = _safe_int(row.get("steam_appid", row.get("app_id", "0")))
                cover_url = str(row.get("cover_url", row.get("cover_image", "")) or "").strip()
                square_cover_url = (
                    str(row.get("square_cover_url", "") or "").strip()
                    or _build_store_square_cover_url(app_id)
                )
                game_id = str(row.get("game_id", row.get("id", "")) or "").strip()
                if not title and not game_id:
                    continue
                record = CatalogCoverRecord(
                    game_id=game_id,
                    title=title,
                    title_key=_normalize_catalog_title_key(title),
                    cover_url=cover_url,
                    square_cover_url=square_cover_url,
                    app_id=app_id,
                )
                if record.game_id and record.game_id not in self.cover_records_by_game_id:
                    self.cover_records_by_game_id[record.game_id] = record
                if record.title_key and record.title_key not in self.cover_records_by_title_key:
                    self.cover_records_by_title_key[record.title_key] = record
                if record.app_id > 0 and record.app_id not in self.cover_records_by_app_id:
                    self.cover_records_by_app_id[record.app_id] = record
                count += 1

        config.logger.info("已加载目录封面索引: total=%s file=%s", count, cover_index_path)

    def _resolve_cover_record(self, *, game_id: str, title: str, app_id: int) -> Optional[CatalogCoverRecord]:
        if game_id:
            hit = self.cover_records_by_game_id.get(game_id)
            if isinstance(hit, CatalogCoverRecord):
                return hit

        title_key = _normalize_catalog_title_key(title)
        if title_key:
            hit = self.cover_records_by_title_key.get(title_key)
            if isinstance(hit, CatalogCoverRecord):
                return hit

        app = _safe_int(app_id)
        if app > 0:
            hit = self.cover_records_by_app_id.get(app)
            if isinstance(hit, CatalogCoverRecord):
                return hit
        return None

    def load(self) -> None:
        """加载 CSV 到内存。"""
        self.entries = []
        self.entries_by_game_id = {}
        self.entries_by_platform = {}
        self.invalid_rows = 0
        self._grouped_items_cache = {}
        self._loaded_csv_path = str(self.csv_path or "").strip()
        self._loaded_cover_index_path = str(self.cover_index_path or "").strip()
        self._loaded_csv_mtime_ns = self._file_mtime_ns(self._loaded_csv_path)
        self._loaded_cover_index_mtime_ns = self._file_mtime_ns(self._loaded_cover_index_path)
        self._load_cover_index()
        if not self.csv_path:
            config.logger.warning("未找到游戏目录 CSV 路径")
            return
        if not os.path.isfile(self.csv_path):
            config.logger.warning("游戏目录 CSV 不存在: %s", self.csv_path)
            return

        with open(self.csv_path, "r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                if not isinstance(row, dict):
                    self.invalid_rows += 1
                    continue

                title = _normalize_title(row.get("title", ""))
                platform = normalize_catalog_platform(row.get("platform", ""), row.get("category_parent", ""))
                down_url = (row.get("down_url") or "").strip()
                allows_missing_share_url = platform in CATALOG_BROWSABLE_WITHOUT_SHARE_URL
                if (
                    platform
                    not in {
                        CATALOG_PLATFORM_PC,
                        CATALOG_PLATFORM_NS,
                        CATALOG_PLATFORM_PS1,
                        CATALOG_PLATFORM_PS2,
                        CATALOG_PLATFORM_PSP,
                    }
                    and not down_url
                    and not allows_missing_share_url
                ):
                    continue
                if not title:
                    self.invalid_rows += 1
                    continue
                if down_url and not _is_valid_tianyi_url(down_url):
                    self.invalid_rows += 1
                    continue
                if not down_url and not allows_missing_share_url:
                    self.invalid_rows += 1
                    continue

                game_id = str(row.get("game_id", "")).strip()
                raw_size_bytes = str(row.get("size_bytes", "") or "").strip() or str(row.get("filesize_z", "") or "").strip()
                raw_size_text = str(row.get("size_text", "") or "").strip() or str(row.get("list_filesize", "") or "").strip()
                size_bytes = _safe_int(raw_size_bytes)
                size_text = raw_size_text
                if size_bytes <= 0:
                    size_bytes = _parse_size_bytes(size_text)
                if not size_text and size_bytes > 0:
                    size_text = _format_size(size_bytes)
                install_size_bytes = _safe_int(row.get("install_size_bytes", "0"))
                install_size_text = str(row.get("install_size_text", "") or "").strip()
                if install_size_bytes <= 0:
                    install_size_bytes = _parse_size_bytes(install_size_text)
                if not install_size_text and install_size_bytes > 0:
                    install_size_text = _format_size(install_size_bytes)

                app_id = _safe_int(row.get("steam_appid", row.get("app_id", "0")))
                cover_record = self._resolve_cover_record(game_id=game_id, title=title, app_id=app_id)
                if cover_record and cover_record.app_id > 0:
                    app_id = cover_record.app_id

                entry = GameCatalogEntry(
                    game_id=game_id or title,
                    title=title,
                    platform=platform,
                    category_parent=str(row.get("category_parent", "")).strip(),
                    categories=str(row.get("categories", "")).strip(),
                    down_url=down_url,
                    pwd=str(row.get("pwd", "")).strip(),
                    openpath=str(row.get("openpath", "")).strip(),
                    size_bytes=size_bytes,
                    size_text=size_text,
                    install_size_bytes=install_size_bytes,
                    install_size_text=install_size_text,
                    app_id=app_id,
                    cover_url=(
                        str(getattr(cover_record, "cover_url", "") or "").strip()
                        or str(row.get("cover_url", row.get("cover_image", "")) or "").strip()
                    ),
                    square_cover_url=(
                        str(getattr(cover_record, "square_cover_url", "") or "").strip()
                        or str(row.get("square_cover_url", "") or "").strip()
                        or _build_store_square_cover_url(app_id)
                    ),
                    archive_password=str(
                        row.get(
                            "archive_password",
                            row.get(
                                "压缩包密码",
                                row.get(
                                    "解压密码",
                                    row.get("extract_password", ""),
                                ),
                            ),
                        )
                        or ""
                    ).strip(),
                    title_zh=str(row.get("title_zh", row.get("中文名称", "")) or "").strip(),
                    title_en=str(row.get("title_en", row.get("英文名称", "")) or "").strip(),
                    version=str(row.get("version", row.get("版本", "")) or "").strip(),
                    file_name=str(row.get("file_name", row.get("文件名", "")) or "").strip(),
                    validity=str(row.get("validity", row.get("有效期", "")) or "").strip(),
                    ps3_title_id=str(row.get("ps3_title_id", "") or "").strip().upper(),
                    catalog_index=len(self.entries),
                )
                self.entries.append(entry)
                if entry.game_id:
                    self.entries_by_game_id[entry.game_id] = entry
                entry_platform = self._entry_platform(entry)
                self.entries_by_platform.setdefault(entry_platform, []).append(entry)

        config.logger.info(
            "已加载游戏目录: total=%s invalid=%s file=%s",
            len(self.entries),
            self.invalid_rows,
            self.csv_path,
        )

    def summary(self) -> Dict[str, object]:
        """返回目录摘要。"""
        self.ensure_loaded()
        return {
            "path": self.csv_path,
            "cover_index_path": self.cover_index_path,
            "total": len(self.entries),
            "invalid": self.invalid_rows,
            "preview": [e.to_dict() for e in self.entries[:8]],
        }

    def _entry_matches_query(self, entry: GameCatalogEntry, query: str) -> bool:
        q = str(query or "").strip().lower()
        if not q:
            return True
        return (
            q in str(entry.title or "").lower()
            or q in str(entry.categories or "").lower()
            or q in str(entry.game_id or "").lower()
        )

    def _group_cache_key(self, allowed_platforms: List[str], sort_mode: str) -> tuple:
        normalized_platforms = tuple(
            sorted(
                {
                    normalize_catalog_platform(value, "")
                    for value in list(allowed_platforms or [])
                    if str(value or "").strip()
                }
            )
        )
        return normalized_platforms, str(sort_mode or "default").strip().lower()

    def _clone_group_item(self, item: Dict[str, object]) -> Dict[str, object]:
        cloned = dict(item)
        variants = cloned.get("variants")
        if isinstance(variants, list):
            cloned["variants"] = [dict(variant) for variant in variants if isinstance(variant, dict)]
        related_game_ids = cloned.get("related_game_ids")
        if isinstance(related_game_ids, list):
            cloned["related_game_ids"] = list(related_game_ids)
        return cloned

    def _clone_group_items(self, items: List[Dict[str, object]]) -> List[Dict[str, object]]:
        return [self._clone_group_item(item) for item in list(items or []) if isinstance(item, dict)]

    def _entries_for_platforms(self, platform_set: set[str]) -> List[GameCatalogEntry]:
        if not platform_set:
            return list(self.entries_by_platform.get(CATALOG_PLATFORM_PC, []))
        if len(platform_set) == 1:
            platform = next(iter(platform_set))
            return list(self.entries_by_platform.get(platform, []))
        merged: List[GameCatalogEntry] = []
        for platform in sorted(platform_set):
            merged.extend(self.entries_by_platform.get(platform, []))
        return merged

    def _build_grouped_items(self, entries: List[GameCatalogEntry], sort_mode: str) -> List[Dict[str, object]]:
        grouped: Dict[str, List[GameCatalogEntry]] = {}
        group_order: Dict[str, int] = {}
        for entry in list(entries or []):
            group_key = _catalog_group_key(entry)
            if group_key not in grouped:
                grouped[group_key] = []
                group_order[group_key] = _safe_int(getattr(entry, "catalog_index", 0))
            grouped[group_key].append(entry)

        groups: List[Dict[str, object]] = []
        for group_key, variants_raw in grouped.items():
            variants = _sort_catalog_variants(variants_raw)
            representative = variants[0] if variants else None
            if representative is None:
                continue
            multi_disc = len(variants) > 1 and any(_looks_like_multi_disc_entry(variant) for variant in variants)
            total_size_bytes = sum(max(0, _safe_int(getattr(variant, "size_bytes", 0))) for variant in variants)
            total_install_size_bytes = sum(max(0, _safe_int(getattr(variant, "install_size_bytes", 0))) for variant in variants)
            item = representative.to_dict()
            item["group_key"] = group_key
            item["variants"] = [variant.to_dict() for variant in variants]
            item["variant_count"] = len(variants)
            item["related_game_ids"] = [str(getattr(variant, "game_id", "") or "").strip() for variant in variants if str(getattr(variant, "game_id", "") or "").strip()]
            item["multi_disc"] = multi_disc
            item["disc_count"] = len(variants) if multi_disc else 1
            if multi_disc and total_size_bytes > 0:
                item["size_bytes"] = total_size_bytes
                item["size_text"] = _format_size(total_size_bytes)
            if multi_disc and total_install_size_bytes > 0:
                item["install_size_bytes"] = total_install_size_bytes
                item["install_size_text"] = _format_size(total_install_size_bytes)
            item["_sort_index"] = group_order.get(group_key, _safe_int(getattr(representative, "catalog_index", 0)))
            groups.append(item)

        if sort_mode == "size_desc":
            groups.sort(key=lambda item: (-_safe_int(item.get("size_bytes", 0)), _safe_int(item.get("_sort_index", 0))))
        elif sort_mode == "size_asc":
            groups.sort(key=lambda item: (_safe_int(item.get("size_bytes", 0)), _safe_int(item.get("_sort_index", 0))))
        elif sort_mode == "title":
            groups.sort(
                key=lambda item: (
                    _title_sort_key(str(item.get("title", "") or "")),
                    _safe_int(item.get("_sort_index", 0)),
                )
            )

        for item in groups:
            item.pop("_sort_index", None)
        return groups

    def _list_entries(
        self,
        *,
        allowed_platforms: List[str],
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        self.ensure_loaded()
        normalized_page = max(1, int(page))
        normalized_size = max(1, min(200, int(page_size)))

        platform_set = {
            normalize_catalog_platform(value, "")
            for value in list(allowed_platforms or [])
            if str(value or "").strip()
        }
        if not platform_set:
            platform_set = {CATALOG_PLATFORM_PC}

        normalized_query = str(query or "").strip()
        base = self._entries_for_platforms(platform_set)

        cache_key = self._group_cache_key(list(platform_set), sort_mode)
        if not normalized_query:
            cached_groups = self._grouped_items_cache.get(cache_key)
            if cached_groups is None:
                cached_groups = self._build_grouped_items(base, sort_mode=sort_mode)
                self._grouped_items_cache[cache_key] = cached_groups
            groups = cached_groups
        else:
            matched = [item for item in base if self._entry_matches_query(item, normalized_query)]
            groups = self._build_grouped_items(matched, sort_mode=sort_mode)

        start = (normalized_page - 1) * normalized_size
        end = start + normalized_size
        items = self._clone_group_items(groups[start:end])

        return {
            "total": len(groups),
            "page": normalized_page,
            "page_size": normalized_size,
            "items": items,
        }

    def list(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        """按关键词分页检索普通游戏目录。"""
        return self._list_entries(
            allowed_platforms=[CATALOG_PLATFORM_PC],
            query=query,
            page=page,
            page_size=page_size,
            sort_mode=sort_mode,
        )

    def list_switch(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        """列出 Switch 模拟器资源（platform=ns）。"""
        return self._list_entries(
            allowed_platforms=[CATALOG_PLATFORM_NS],
            query=query,
            page=page,
            page_size=page_size,
            sort_mode=sort_mode,
        )

    def list_ps2(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        """列出 PS2 模拟器资源（platform=ps2）。"""
        return self._list_entries(
            allowed_platforms=[CATALOG_PLATFORM_PS2],
            query=query,
            page=page,
            page_size=page_size,
            sort_mode=sort_mode,
        )

    def list_ps3(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        """列出 PS3 模拟器资源（platform=ps3）。"""
        return self._list_entries(
            allowed_platforms=[CATALOG_PLATFORM_PS3],
            query=query,
            page=page,
            page_size=page_size,
            sort_mode=sort_mode,
        )

    def list_psp(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        """列出 PSP 模拟器资源（platform=psp）。"""
        return self._list_entries(
            allowed_platforms=[CATALOG_PLATFORM_PSP],
            query=query,
            page=page,
            page_size=page_size,
            sort_mode=sort_mode,
        )

    def list_nds(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        """列出 NDS 模拟器资源（platform=nds）。"""
        return self._list_entries(
            allowed_platforms=[CATALOG_PLATFORM_NDS],
            query=query,
            page=page,
            page_size=page_size,
            sort_mode=sort_mode,
        )

    def list_3ds(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        """列出 3DS 模拟器资源（platform=3ds）。"""
        return self._list_entries(
            allowed_platforms=[CATALOG_PLATFORM_3DS],
            query=query,
            page=page,
            page_size=page_size,
            sort_mode=sort_mode,
        )

    def list_fc(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        """列出 FC 模拟器资源（platform=fc）。"""
        return self._list_entries(
            allowed_platforms=[CATALOG_PLATFORM_FC],
            query=query,
            page=page,
            page_size=page_size,
            sort_mode=sort_mode,
        )

    def list_md(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        """列出 MD 模拟器资源（platform=md）。"""
        return self._list_entries(
            allowed_platforms=[CATALOG_PLATFORM_MD],
            query=query,
            page=page,
            page_size=page_size,
            sort_mode=sort_mode,
        )

    def list_arcade(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
        sort_mode: str = "default",
    ) -> Dict[str, object]:
        """列出街机模拟器资源（platform=arcade）。"""
        return self._list_entries(
            allowed_platforms=[CATALOG_PLATFORM_ARCADE],
            query=query,
            page=page,
            page_size=page_size,
            sort_mode=sort_mode,
        )

    def get_by_game_id(self, game_id: str) -> Optional[GameCatalogEntry]:
        """按 game_id 查找条目。"""
        self.ensure_loaded()
        target = (game_id or "").strip()
        if not target:
            return None
        hit = self.entries_by_game_id.get(target)
        return hit if isinstance(hit, GameCatalogEntry) else None

    def get_group_by_game_id(self, game_id: str) -> List[GameCatalogEntry]:
        """按当前分组规则返回 game_id 所属整组条目。"""
        self.ensure_loaded()
        matched = self.get_by_game_id(game_id)
        if matched is None:
            return []
        target_key = _catalog_group_key(matched)
        grouped = [entry for entry in self.entries if _catalog_group_key(entry) == target_key]
        return _sort_catalog_variants(grouped)


def _format_size(size_bytes: int) -> str:
    """格式化字节大小显示。"""
    value = float(size_bytes)
    units = ["B", "KB", "MB", "GB", "TB"]
    unit = units[0]
    for unit in units:
        if value < 1024.0 or unit == units[-1]:
            break
        value /= 1024.0
    if unit == "B":
        return f"{int(value)} {unit}"
    return f"{value:.2f} {unit}"
