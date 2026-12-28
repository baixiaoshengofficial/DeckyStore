"""Paginate after matching across platforms, independent of the visible shelves."""
import unicodedata
from install_pipeline import normalize_platform


def fold(value):
    return "".join(unicodedata.normalize("NFKC", str(value or "")).casefold().split())


def search(rows, query, platform, genre, group):
    terms = [fold(x) for x in query.split()]
    matches, seen = [], set()
    aliases = {"射击游戏":"枪战射击","格斗游戏":"格斗清版"}
    genre = aliases.get(genre,genre)
    for origin, entry in rows:
        item = entry if isinstance(entry, dict) else entry.to_dict()
        plat = normalize_platform(item.get("platform") or "pc")
        if platform not in ("", "all") and normalize_platform(platform) != plat:
            continue
        category = item.get("genre") or item.get("categories") or ""
        category = aliases.get(category,category)
        if genre and genre != "all" and genre not in category:
            continue
        if terms:
            text = fold(" ".join(str(item.get(k) or "") for k in (
                "title", "title_zh", "title_en", "file_name", "version", "category_parent",
                "categories", "genre", "platform", "game_id", "server")) + " " + plat)
            if not all(term in text for term in terms):
                continue
        key = (plat, str(item.get("game_id")), item.get("down_url"), item.get("file_name"))
        if key in seen:
            continue
        seen.add(key)
        matches.append(dict(item, platform=plat, origin=origin, genre=category))
    official = [x for x in matches if x["origin"] == "官方"]
    result = group(official) + [x for x in matches if x["origin"] != "官方"]
    if terms:
        needle = "".join(terms)
        def rank(item):
            names = [fold(item.get(key)) for key in ("title","title_zh","title_en")]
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
        self.pages = {}

    def put(self, key, items, warning=""):
        self.pages.pop(key,None)
        self.pages[key] = items, warning
        while len(self.pages) > 8:
            del self.pages[next(iter(self.pages))]

    def get(self, key, page):
        return self.pages.get(key) if page > 1 else None

    def clear(self):
        self.pages.clear()
