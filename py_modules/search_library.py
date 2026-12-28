"""Paginate after matching across platforms, independent of the visible shelves."""
from functools import lru_cache
import re
import unicodedata
from install_pipeline import normalize_platform


def fold(value):
    return "".join(unicodedata.normalize("NFKC", str(value or "")).casefold().split())


def download_bytes(item):
    if item.get("multi_disc"):
        parts = [download_bytes(row) for row in item.get("variants", [])]
        return sum(parts) if all(parts) else 0
    for field in ("size_bytes", "filesize_z", "size_text"):
        raw = item.get(field)
        if isinstance(raw, int) and raw > 0:
            return raw
        match = re.fullmatch(r"(\d+(?:\.\d+)?)\s*([KMGTP]?)(?:I?B)?", str(raw or "").strip().upper())
        if match:
            number, unit = match.groups()
            size = float(number) * (1024 ** " KMGTP".index(unit))
            if 1 <= size < 2**63:
                return int(size)
    return 0


def display_size(item):
    text = str(item.get("size_text") or "").strip()
    if text and not text.isdecimal() and not item.get("multi_disc"):
        return text
    size = download_bytes(item)
    if not size:
        return ""
    for unit in ("B", "KiB", "MiB", "GiB", "TiB"):
        if size < 1024 or unit == "TiB":
            return f"{size:.2f} {unit}" if unit != "B" else f"{size} B"
        size /= 1024


# Keep field boundaries when matching. Never retain personal filenames in the LRU.
_FIELDS = ("title", "title_zh", "title_en", "file_name", "version", "category_parent",
           "categories", "genre", "platform", "game_id", "server")
_SEPARATOR = re.compile(r"[-_·:‐–—]+")


def normalized(text):
    return _SEPARATOR.sub("", fold(text))


def searchable(values):
    return normalized("\0".join(str(v or "") for v in values))


public_text = lru_cache(maxsize=16384)(searchable)


def search(rows, query, platform, genre, group, limit=0):
    terms = [term for x in query.split() if (term := normalized(x))]
    matches, seen = [], set()
    aliases = {"射击游戏":"枪战射击","格斗游戏":"格斗清版"}
    genre = aliases.get(genre,genre)
    selected = normalize_platform(platform) if platform not in ("", "all") else ""
    for origin, entry in rows:
        item = entry if isinstance(entry, dict) else entry.to_dict()
        plat = normalize_platform(item.get("platform") or "pc")
        if selected and selected != plat:
            continue
        category = item.get("genre") or item.get("categories") or ""
        if isinstance(category, (list, tuple)):
            category = " · ".join(map(str, category))
        category = aliases.get(category, category)
        if genre and genre != "all" and genre not in category:
            continue
        if terms:
            values = tuple(item.get(k) for k in _FIELDS) + (plat, category, origin)
            try:
                text = public_text(values) if origin == "官方" else searchable(values)
            except TypeError:  # list-valued categories
                text = searchable(values)
            if not all(term in text for term in terms):
                continue
        key = (plat, str(item.get("game_id")), item.get("down_url"), item.get("file_name"))
        if key in seen:
            continue
        seen.add(key)
        matches.append(dict(item, platform=plat, origin=origin, genre=category))
    official = [x for x in matches if x["origin"] == "官方"]
    result = group(official) + [x for x in matches if x["origin"] != "官方"]
    if limit:
        result = [row for row in result if 0 < download_bytes(row) <= limit]
    if terms:
        needle = "".join(terms)
        def rank(item):
            names = [normalized(item.get(key)) for key in ("title","title_zh","title_en")]
            if needle in names:
                return 0
            if any(name.startswith(needle) for name in names):
                return 1
            if any(needle in name for name in names):
                return 2
            return 3
        result.sort(key=rank)
    return result


class PageCache:
    """Freeze a result set while advancing through it. New searches get fresh data."""
    def __init__(self):
        self.generation = 0
        self.pages = {}

    def put(self, key, items, warning=""):
        self.pages.pop(key,None)
        self.pages[key] = items, warning
        while len(self.pages) > 8:
            del self.pages[next(iter(self.pages))]

    def get(self, key, page):
        return self.pages.get(key) if page > 1 else None

    def clear(self):
        self.generation += 1
        self.pages.clear()
