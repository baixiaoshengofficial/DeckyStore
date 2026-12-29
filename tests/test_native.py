"""Upgrade and compatibility tests at the Python/Rust boundary."""
import hashlib
import json
import sqlite3

import pytest

from deckystore_native import Library, Transfer, digest, index_path, sync_index


def test_legacy_scope_and_untrusted_fields(tmp_path):
    db = index_path(tmp_path, "百度")
    with sqlite3.connect(db) as conn:
        conn.executescript("CREATE TABLE scope(session TEXT,folder TEXT);"
                           "CREATE TABLE games(gid TEXT PRIMARY KEY,entry TEXT);")
        conn.execute("INSERT INTO scope VALUES (?,?)", (b"old".hex(), "/Games"))
        conn.execute("INSERT INTO games VALUES (?,?)",
                     ("G", json.dumps(dict(title="A", cookie="secret", url="private"))))
    assert sync_index(tmp_path, "百度", b"old", "/Games") == {"G": {"title": "A"}}
    with pytest.raises(ValueError):
        sync_index(tmp_path, "百度", b"old", "/New")
    sync_index(tmp_path, "百度", b"new", "/New", {"B": {"title": "B"}})
    with pytest.raises(ValueError):
        sync_index(tmp_path, "百度", b"old", "/Games")


def test_exact_size_tiebreak_and_replacement():
    library = Library()
    rows = [dict(game_id=str(i), title="Demo", filesize_z=str(i)) for i in [1, 2]]
    original = library.search([("官方", rows)])
    replacement = [dict(row, size_bytes=int(row["game_id"])) for row in rows]
    updated = library.search([("官方", replacement)])
    assert original.page(1, 1)[0][0]["game_id"] == "1"
    assert updated.page(1, 1)[0][0]["game_id"] == "2"


def test_disc_install_only_includes_same_share():
    library = Library()
    rows = [dict(game_id=str(i), title="游戏", version=f"Disc {i}", down_url=url)
            for i, url in [(2, "A"), (1, "A"), (3, "B")]]
    assert [r["game_id"] for r in library.discs(rows, "2", "A")] == ["1", "2"]
    assert library.discs(rows, "3", "A") == []


def test_transfer_stream_and_cancel(tmp_path):
    source, target = tmp_path / "source", tmp_path / "target"
    data = b"abc" * 800000
    source.write_bytes(data)
    expected = hashlib.sha256(data).hexdigest()
    job = Transfer("demo")
    assert job.stream(source, target) == job.stream(target) == digest(source) == expected
    assert job.snapshot()["done"] == 2 * len(data)
    with pytest.raises(FileExistsError):
        job.stream(source, target)
    job.cancel()
    with pytest.raises(ValueError):
        job.commit()
    assert source.read_bytes() == target.read_bytes() == data
