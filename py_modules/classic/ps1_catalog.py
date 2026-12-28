# ps1_catalog.py - PS1 模拟器目录（静态 CSV）
#
# 该模块负责读取 PS1 资源 CSV 并提供搜索/分页能力。

from __future__ import annotations

import csv
import json
import os
import re
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Dict, List, Optional

import decky

from classic import config


@dataclass
class Ps1CatalogEntry:
    """单条 PS1 目录记录。"""

    game_id: str
    title: str
    platform: str = "ps1"
    category_parent: str = "ps1"
    categories: str = "PS1"
    down_url: str = ""
    pwd: str = ""
    openpath: str = ""
    size_bytes: int = 0
    size_text: str = ""
    app_id: int = 0
    cover_url: str = ""
    square_cover_url: str = ""
    title_zh: str = ""
    title_en: str = ""
    version: str = ""
    file_name: str = ""
    validity: str = ""

    def to_dict(self) -> Dict[str, object]:
        return asdict(self)


def _safe_int(value: object, default: int = 0) -> int:
    try:
        return int(str(value).strip())
    except Exception:
        return default


def _normalize_text(raw: object) -> str:
    return " ".join(str(raw or "").replace("\u3000", " ").strip().split())


def _format_size_bytes(size_bytes: int) -> str:
    value = float(max(0, int(size_bytes or 0)))
    units = ["B", "KB", "MB", "GB", "TB"]
    unit = units[0]
    for unit in units:
        if value < 1024.0 or unit == units[-1]:
            break
        value /= 1024.0
    if unit == "B":
        return f"{int(value)} {unit}"
    return f"{value:.2f} {unit}"


_SIZE_RE = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*([KMGTP]?)(?:i?B?|B)?\s*$", re.IGNORECASE)
_SIZE_FACTORS = {
    "": 1,
    "K": 1024,
    "M": 1024**2,
    "G": 1024**3,
    "T": 1024**4,
    "P": 1024**5,
}


def _parse_size_bytes(text: object) -> int:
    raw = _normalize_text(text)
    if not raw:
        return 0
    match = _SIZE_RE.match(raw)
    if not match:
        return 0
    try:
        value = float(match.group(1))
    except Exception:
        return 0
    unit = str(match.group(2) or "").upper()
    return int(round(value * _SIZE_FACTORS.get(unit, 1)))


def _normalize_group_text(raw: object) -> str:
    return _normalize_text(raw).casefold()


def _safe_disc_sort_key(raw: object) -> tuple[int, str]:
    text = _normalize_text(raw)
    match = re.search(r"(\d+)$", text)
    if match:
        try:
            return (int(match.group(1)), text)
        except Exception:
            pass
    return (10**9, text)


def resolve_default_ps1_catalog_path(*, prefer_unified: bool = True) -> str:
    """解析默认 PS1 目录 CSV 路径。"""
    candidates: List[Path] = []

    env_path = (os.getenv("FRIENDECK_PS1_CATALOG_CSV") or "").strip()
    if env_path:
        candidates.append(Path(env_path))

    plugin_dir = getattr(decky, "DECKY_PLUGIN_DIR", None)
    if plugin_dir:
        root = Path(plugin_dir)
        if prefer_unified:
            candidates.append(root / "defaults" / "tianyi_catalog" / "freedeck_catalog.csv")
            candidates.append(root / "defaults" / "freedeck_catalog.csv")
        candidates.append(root / "defaults" / "tianyi_catalog" / "ps1_catalog.csv")
        candidates.append(root / "defaults" / "ps1_catalog.csv")

    cwd = Path.cwd()
    if prefer_unified:
        candidates.append(cwd / "exports" / "freedeck_catalog.csv")
        candidates.append(cwd / "freedeck_catalog.csv")
    candidates.append(cwd / "exports" / "ps1_catalog.csv")
    candidates.append(cwd / "ps1_catalog.csv")

    for path in candidates:
        try:
            resolved = path.expanduser().resolve()
        except Exception:
            continue
        if resolved.is_file():
            return str(resolved)

    return ""


def resolve_default_ps1_cover_map_path() -> str:
    """解析默认 PS1 封面映射 JSON 路径。"""
    candidates: List[Path] = []

    plugin_dir = getattr(decky, "DECKY_PLUGIN_DIR", None)
    if plugin_dir:
        root = Path(plugin_dir)
        candidates.append(root / "defaults" / "tianyi_catalog" / "ps1_cover_map.json")
        candidates.append(root / "defaults" / "ps1_cover_map.json")

    cwd = Path.cwd()
    candidates.append(cwd / "exports" / "ps1_cover_map.json")
    candidates.append(cwd / "ps1_cover_map.json")

    for path in candidates:
        try:
            resolved = path.expanduser().resolve()
        except Exception:
            continue
        if resolved.is_file():
            return str(resolved)

    return ""


def resolve_default_ps1_cover_map_extra_paths(primary_path: str = "") -> List[str]:
    """解析补充 PS1 封面映射 JSON 路径列表。"""
    candidates: List[Path] = []
    seen: set[str] = set()

    primary = str(primary_path or "").strip()
    if primary:
        try:
            primary_resolved = Path(primary).expanduser().resolve()
            candidates.append(primary_resolved.with_name("ps1_cover_map_extra.json"))
        except Exception:
            pass

    plugin_dir = getattr(decky, "DECKY_PLUGIN_DIR", None)
    if plugin_dir:
        root = Path(plugin_dir)
        candidates.append(root / "defaults" / "tianyi_catalog" / "ps1_cover_map_extra.json")
        candidates.append(root / "defaults" / "ps1_cover_map_extra.json")

    cwd = Path.cwd()
    candidates.append(cwd / "exports" / "ps1_cover_map_extra.json")
    candidates.append(cwd / "ps1_cover_map_extra.json")

    resolved_paths: List[str] = []
    for path in candidates:
        try:
            resolved = str(path.expanduser().resolve())
        except Exception:
            continue
        if resolved in seen or not os.path.isfile(resolved):
            continue
        seen.add(resolved)
        resolved_paths.append(resolved)

    return resolved_paths


class Ps1Catalog:
    """PS1 目录仓库（从 CSV 读取）。"""

    def __init__(self, csv_path: str, fallback_csv_path: str = ""):
        self.csv_path = str(csv_path or "")
        self.fallback_csv_path = str(fallback_csv_path or "")
        self.cover_map_path = str(resolve_default_ps1_cover_map_path() or "")
        self.entries: List[Ps1CatalogEntry] = []
        self.invalid_rows = 0
        self.load_error = ""
        self._loaded_signature: tuple = ()
        self._grouped_items_cache: Optional[List[Dict[str, object]]] = None

    def _path_mtime_ns(self, path: str) -> int:
        normalized = str(path or "").strip()
        if not normalized or not os.path.isfile(normalized):
            return 0
        try:
            return int(os.stat(normalized).st_mtime_ns or 0)
        except Exception:
            return 0

    def _build_signature(self) -> tuple:
        paths = self._candidate_paths()
        extra_cover_paths = resolve_default_ps1_cover_map_extra_paths(self.cover_map_path)
        signature = []
        for path in [*paths, str(self.cover_map_path or "").strip(), *extra_cover_paths]:
            normalized = str(path or "").strip()
            if not normalized:
                continue
            signature.append((normalized, self._path_mtime_ns(normalized)))
        return tuple(signature)

    def ensure_loaded(self, force: bool = False) -> None:
        """目录或封面映射更新后自动重载，避免沿用旧的 PS1 数据。"""
        next_signature = self._build_signature()
        if force or not self.entries or self._loaded_signature != next_signature:
            self.load()

    def _candidate_paths(self) -> List[str]:
        candidates: List[str] = []
        seen: set[str] = set()
        for raw in [self.csv_path, self.fallback_csv_path]:
            normalized = str(raw or "").strip()
            if not normalized:
                continue
            try:
                resolved = str(Path(normalized).expanduser().resolve())
            except Exception:
                resolved = normalized
            if not resolved or resolved in seen:
                continue
            seen.add(resolved)
            candidates.append(resolved)
        return candidates

    def _load_entries_from_path(self, path: str, cover_map: Dict[str, Dict[str, object]]) -> List[Ps1CatalogEntry]:
        loaded: List[Ps1CatalogEntry] = []
        with open(path, "r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                if not isinstance(row, dict):
                    self.invalid_rows += 1
                    continue

                platform = str(row.get("platform", "") or "").strip().lower()
                if platform and platform != "ps1":
                    continue

                title = _normalize_text(row.get("title", row.get("中文游戏名", "")))
                if not title:
                    title_zh = _normalize_text(row.get("title_zh", row.get("中文游戏名", "")))
                    title_en = _normalize_text(row.get("title_en", row.get("英文游戏名", "")))
                    title = f"{title_zh}/{title_en}".strip("/") if (title_zh or title_en) else ""
                if not title:
                    self.invalid_rows += 1
                    continue

                title_zh = _normalize_text(row.get("title_zh", row.get("中文游戏名", "")))
                title_en = _normalize_text(row.get("title_en", row.get("英文游戏名", "")))
                version = _normalize_text(row.get("version", row.get("版本", "")))
                file_name = _normalize_text(row.get("file_name", row.get("文件名", "")))
                game_id = _normalize_text(row.get("game_id", "")) or Path(file_name).stem.strip() or title
                down_url = str(row.get("down_url", row.get("分享链接", "")) or "").strip()
                pwd = str(row.get("pwd", row.get("提取码", "")) or "").strip()
                openpath = _normalize_text(row.get("openpath", file_name))
                size_bytes = _safe_int(row.get("size_bytes", row.get("filesize_z", "0")), 0)
                if size_bytes <= 0:
                    size_bytes = _parse_size_bytes(
                        row.get("size_text", row.get("list_filesize", row.get("文件大小", "")))
                    )
                size_text = _normalize_text(row.get("size_text", row.get("list_filesize", row.get("文件大小", ""))))
                if not size_text and size_bytes > 0:
                    size_text = _format_size_bytes(size_bytes)

                cover_info = cover_map.get(game_id, {})
                cover_url = str(row.get("cover_url", "") or cover_info.get("cover_url") or "").strip()
                square_cover_url = str(row.get("square_cover_url", "") or cover_info.get("square_cover_url") or "").strip()
                if square_cover_url and not cover_url:
                    cover_url = square_cover_url

                loaded.append(
                    Ps1CatalogEntry(
                        game_id=game_id,
                        title=title,
                        platform="ps1",
                        category_parent=_normalize_text(row.get("category_parent", "")) or "ps1",
                        categories=_normalize_text(row.get("categories", "")) or "PS1",
                        down_url=down_url,
                        pwd=pwd,
                        openpath=openpath,
                        size_bytes=size_bytes,
                        size_text=size_text,
                        app_id=_safe_int(row.get("steam_appid", row.get("app_id", "0")), 0),
                        cover_url=cover_url,
                        square_cover_url=square_cover_url,
                        title_zh=title_zh,
                        title_en=title_en,
                        version=version,
                        file_name=file_name,
                        validity=_normalize_text(row.get("validity", row.get("有效期", ""))),
                    )
                )
        return loaded

    def _build_group_key(self, entry: Ps1CatalogEntry) -> tuple[str, str, str, str, str, str]:
        return (
            _normalize_group_text(entry.title),
            _normalize_group_text(entry.title_zh),
            _normalize_group_text(entry.title_en),
            _normalize_group_text(entry.version),
            str(entry.down_url or "").strip(),
            str(entry.pwd or "").strip(),
        )

    def _group_entries(self, entries: List[Ps1CatalogEntry]) -> List[Dict[str, object]]:
        grouped: Dict[tuple[str, str, str, str, str, str], List[Ps1CatalogEntry]] = {}
        order: List[tuple[str, str, str, str, str, str]] = []
        for entry in list(entries or []):
            key = self._build_group_key(entry)
            if key not in grouped:
                grouped[key] = []
                order.append(key)
            grouped[key].append(entry)

        items: List[Dict[str, object]] = []
        for key in order:
            group = list(grouped.get(key) or [])
            if not group:
                continue
            group.sort(key=lambda item: (_safe_disc_sort_key(item.game_id), _safe_disc_sort_key(item.file_name), item.title))
            primary = group[0]
            variants = [entry.to_dict() for entry in group]
            total_size_bytes = sum(max(0, int(getattr(entry, "size_bytes", 0) or 0)) for entry in group)
            payload = primary.to_dict()
            payload["group_key"] = f"ps1::{primary.game_id}"
            payload["variant_count"] = len(group)
            payload["disc_count"] = len(group)
            payload["multi_disc"] = len(group) > 1
            payload["variants"] = variants
            payload["related_game_ids"] = [str(entry.game_id or "").strip() for entry in group if str(entry.game_id or "").strip()]
            if total_size_bytes > 0:
                payload["size_bytes"] = total_size_bytes
                payload["size_text"] = _format_size_bytes(total_size_bytes)
            items.append(payload)
        return items

    def _clone_group_item(self, item: Dict[str, object]) -> Dict[str, object]:
        cloned = dict(item)
        variants = cloned.get("variants")
        if isinstance(variants, list):
            cloned["variants"] = [dict(variant) for variant in variants if isinstance(variant, dict)]
        related_game_ids = cloned.get("related_game_ids")
        if isinstance(related_game_ids, list):
            cloned["related_game_ids"] = list(related_game_ids)
        return cloned

    def _cached_grouped_items(self) -> List[Dict[str, object]]:
        if self._grouped_items_cache is None:
            self._grouped_items_cache = self._group_entries(self.entries)
        return self._grouped_items_cache

    def get_group_by_game_id(self, game_id: str) -> List[Ps1CatalogEntry]:
        self.ensure_loaded()
        normalized = _normalize_text(game_id)
        if not normalized:
            return []
        matched_entry = self.get_by_game_id(normalized)
        if matched_entry is None:
            return []
        target_key = self._build_group_key(matched_entry)
        group = [entry for entry in self.entries if self._build_group_key(entry) == target_key]
        group.sort(key=lambda item: (_safe_disc_sort_key(item.game_id), _safe_disc_sort_key(item.file_name), item.title))
        return group

    def _load_cover_map_file(self, path: str) -> Dict[str, Dict[str, object]]:
        path = str(path or "").strip()
        if not path or not os.path.isfile(path):
            return {}
        try:
            with open(path, "r", encoding="utf-8") as f:
                payload = json.load(f)
        except Exception as exc:
            config.logger.warning("读取 PS1 封面映射失败: %s (%s)", path, exc)
            return {}
        if not isinstance(payload, dict):
            return {}
        normalized: Dict[str, Dict[str, object]] = {}
        for raw_key, raw_value in payload.items():
            game_id = _normalize_text(raw_key)
            if not game_id or not isinstance(raw_value, dict):
                continue
            normalized[game_id] = raw_value
        return normalized

    def _load_cover_map(self) -> Dict[str, Dict[str, object]]:
        merged = self._load_cover_map_file(self.cover_map_path)
        for extra_path in resolve_default_ps1_cover_map_extra_paths(self.cover_map_path):
            merged.update(self._load_cover_map_file(extra_path))
        return merged

    def load(self) -> None:
        self.entries = []
        self.invalid_rows = 0
        self.load_error = ""
        self._grouped_items_cache = None
        self._loaded_signature = self._build_signature()
        cover_map = self._load_cover_map()

        candidate_paths = self._candidate_paths()
        if not candidate_paths:
            self.load_error = "未找到 PS1 目录 CSV 路径"
            config.logger.warning(self.load_error)
            return
        existing_paths = [path for path in candidate_paths if os.path.isfile(path)]
        if not existing_paths:
            self.load_error = f"PS1 目录 CSV 不存在: {candidate_paths[0]}"
            config.logger.warning(self.load_error)
            return

        source_path = ""
        for path in existing_paths:
            loaded = self._load_entries_from_path(path, cover_map)
            if loaded:
                self.entries = loaded
                source_path = path
                break

        if not self.entries:
            source_path = existing_paths[0]

        config.logger.info(
            "已加载 PS1 目录: total=%s invalid=%s file=%s",
            len(self.entries),
            self.invalid_rows,
            source_path or self.csv_path,
        )

    def list(
        self,
        query: str = "",
        page: int = 1,
        page_size: int = 50,
    ) -> Dict[str, object]:
        self.ensure_loaded()
        q = (query or "").strip().lower()
        normalized_page = max(1, int(page))
        normalized_size = max(1, min(200, int(page_size)))

        grouped_items = self._cached_grouped_items()

        if not q:
            matched = grouped_items
        else:
            matched = []
            for item in grouped_items:
                variants = item.get("variants") if isinstance(item, dict) else None
                variant_rows = variants if isinstance(variants, list) else []
                haystacks = [
                    str(item.get("title", "") or "").lower(),
                    str(item.get("categories", "") or "").lower(),
                    str(item.get("game_id", "") or "").lower(),
                    str(item.get("title_zh", "") or "").lower(),
                    str(item.get("title_en", "") or "").lower(),
                ]
                for variant in variant_rows:
                    if not isinstance(variant, dict):
                        continue
                    haystacks.extend(
                        [
                            str(variant.get("game_id", "") or "").lower(),
                            str(variant.get("file_name", "") or "").lower(),
                            str(variant.get("openpath", "") or "").lower(),
                        ]
                    )
                if any(q in text for text in haystacks if text):
                    matched.append(item)

        start = (normalized_page - 1) * normalized_size
        end = start + normalized_size
        items = [self._clone_group_item(item) for item in matched[start:end] if isinstance(item, dict)]

        return {
            "total": len(matched),
            "page": normalized_page,
            "page_size": normalized_size,
            "items": items,
        }

    def get_by_game_id(self, game_id: str) -> Optional[Ps1CatalogEntry]:
        self.ensure_loaded()
        normalized = _normalize_text(game_id)
        if not normalized:
            return None
        for entry in self.entries:
            if _normalize_text(entry.game_id) == normalized:
                return entry
        return None
