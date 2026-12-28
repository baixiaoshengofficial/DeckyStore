from __future__ import annotations

from classic.archive_backends import build_archive_extract_backends
from classic.archive_service import (
    ArchiveExtractResult,
    extract_archive_with_backends,
    precheck_archive_payload_signature,
    should_extract_with_seven_zip,
)
from classic.seven_zip_manager import SevenZipError


def test_extract_archive_with_backends_returns_7z_success() -> None:
    events = []

    class FakeSevenZip:
        def extract_archive(self, archive_path, output_dir, password="", progress_cb=None, cancel_event=None) -> None:
            events.append((archive_path, output_dir, password))

    result = extract_archive_with_backends(
        archive_path="/tmp/demo.7z",
        output_dir="/tmp/out",
        seven_zip=FakeSevenZip(),  # type: ignore[arg-type]
        password="secret",
    )

    assert isinstance(result, ArchiveExtractResult)
    assert result.ok is True
    assert result.backend == "7z"
    assert events == [("/tmp/demo.7z", "/tmp/out", "secret")]


def test_extract_archive_with_backends_uses_rar_fallback() -> None:
    events = []

    class FakeSevenZip:
        def extract_archive(self, archive_path, output_dir, password="", progress_cb=None, cancel_event=None) -> None:
            raise SevenZipError("7z failed")

    def _rar_fallback_extractor(**kwargs):
        events.append(kwargs["archive_path"])
        return True, ""

    result = extract_archive_with_backends(
        archive_path="/tmp/demo.rar",
        output_dir="/tmp/out",
        seven_zip=FakeSevenZip(),  # type: ignore[arg-type]
        use_rar_fallback=True,
        rar_fallback_extractor=_rar_fallback_extractor,
    )

    assert result.ok is True
    assert result.backend == "unrar"
    assert events == ["/tmp/demo.rar"]


def test_should_extract_with_seven_zip_for_numbered_archive() -> None:
    assert should_extract_with_seven_zip("/tmp/demo.7z.001") is True


def test_precheck_archive_payload_signature_detects_html_payload(tmp_path) -> None:
    archive_path = tmp_path / "demo.7z"
    archive_path.write_bytes(b"<html><body>expired</body></html>")
    message = precheck_archive_payload_signature(str(archive_path))
    assert "HTML" in message


def test_build_archive_extract_backends_includes_rar_fallback() -> None:
    class FakeSevenZip:
        def extract_archive(self, archive_path, output_dir, password="", progress_cb=None, cancel_event=None) -> None:
            return None

    def _rar_fallback_extractor(**kwargs):
        return True, ""

    backends = list(
        build_archive_extract_backends(
            seven_zip=FakeSevenZip(),  # type: ignore[arg-type]
            use_rar_fallback=True,
            rar_fallback_extractor=_rar_fallback_extractor,
        )
    )

    assert [backend.name for backend in backends] == ["7z", "unrar"]
