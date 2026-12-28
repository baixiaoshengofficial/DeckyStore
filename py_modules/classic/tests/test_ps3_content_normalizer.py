from __future__ import annotations

import threading
from pathlib import Path

from classic.ps3_content_normalizer import Ps3ContentNormalizer
from classic.ps3_iso_tools_backend import Ps3IsoToolResult


class _FakeIsoBackend:
    def __init__(self, *, should_fail: bool = False):
        self.should_fail = should_fail

    def extract_iso(self, iso_path: str, output_dir: str) -> Ps3IsoToolResult:
        target = Path(output_dir)
        if self.should_fail:
            return Ps3IsoToolResult(ok=False, error_code="ps3_iso_extract_failed", message="iso fail")
        (target / "PS3_GAME" / "USRDIR").mkdir(parents=True, exist_ok=True)
        (target / "PS3_GAME" / "USRDIR" / "EBOOT.BIN").write_text("bin", encoding="utf-8")
        return Ps3IsoToolResult(ok=True, error_code="", message="ok", output_dir=str(target))


def _fake_archive_extractor(
    archive_path: str,
    output_dir: str,
    password: str,
    progress_cb,
    cancel_event: threading.Event | None,
):
    target = Path(output_dir)
    (target / "game.iso").write_bytes(b"ISO")
    return True, ""


def test_normalizer_passes_through_jb_folder(tmp_path: Path) -> None:
    game_dir = tmp_path / "game"
    (game_dir / "PS3_GAME" / "USRDIR").mkdir(parents=True)
    (game_dir / "PS3_GAME" / "USRDIR" / "EBOOT.BIN").write_text("bin", encoding="utf-8")

    normalizer = Ps3ContentNormalizer(
        iso_backend=_FakeIsoBackend(),
        archive_extractor=_fake_archive_extractor,
    )

    result = normalizer.normalize_install_root(str(tmp_path))

    assert result.ok is True
    assert result.final_path.endswith("game")


def test_normalizer_extracts_iso_to_jb_folder(tmp_path: Path) -> None:
    (tmp_path / "game.iso").write_bytes(b"ISO")
    normalizer = Ps3ContentNormalizer(
        iso_backend=_FakeIsoBackend(),
        archive_extractor=_fake_archive_extractor,
    )

    result = normalizer.normalize_install_root(str(tmp_path))

    assert result.ok is True
    assert result.final_path.endswith("__ps3iso_extracted__")


def test_normalizer_blocks_pkg(tmp_path: Path) -> None:
    (tmp_path / "game.pkg").write_bytes(b"PKG")
    normalizer = Ps3ContentNormalizer(
        iso_backend=_FakeIsoBackend(),
        archive_extractor=_fake_archive_extractor,
    )

    result = normalizer.normalize_install_root(str(tmp_path))

    assert result.ok is False
    assert result.requires_pkg_install is True
    assert result.error_code == "ps3_pkg_requires_install"


def test_normalizer_handles_nested_archive_then_iso(tmp_path: Path) -> None:
    (tmp_path / "nested.7z").write_bytes(b"7z\xbc\xaf\x27\x1c" + b"\x00" * 8)
    normalizer = Ps3ContentNormalizer(
        iso_backend=_FakeIsoBackend(),
        archive_extractor=_fake_archive_extractor,
    )

    result = normalizer.normalize_install_root(str(tmp_path))

    assert result.ok is True
    assert "__ps3iso_extracted__" in result.final_path


def test_normalizer_reports_iso_extract_failure(tmp_path: Path) -> None:
    (tmp_path / "game.iso").write_bytes(b"ISO")
    normalizer = Ps3ContentNormalizer(
        iso_backend=_FakeIsoBackend(should_fail=True),
        archive_extractor=_fake_archive_extractor,
    )

    result = normalizer.normalize_install_root(str(tmp_path))

    assert result.ok is False
    assert result.error_code == "ps3_iso_extract_failed"


def test_normalizer_blocks_incomplete_nested_archive_before_extract(tmp_path: Path) -> None:
    (tmp_path / "game.7z.001").write_bytes(b"7z\xbc\xaf\x27\x1c" + b"\x00" * 8)

    calls = {"count": 0}

    def _should_not_run(*args, **kwargs):
        calls["count"] += 1
        return False, "should not run"

    normalizer = Ps3ContentNormalizer(
        iso_backend=_FakeIsoBackend(),
        archive_extractor=_should_not_run,
    )

    result = normalizer.normalize_install_root(str(tmp_path))

    assert result.ok is False
    assert result.error_code == "ps3_nested_archive_incomplete"
    assert calls["count"] == 0
