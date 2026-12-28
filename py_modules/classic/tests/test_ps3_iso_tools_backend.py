from __future__ import annotations

from pathlib import Path

from classic import ps3_iso_tools_backend


def test_resolve_extract_binary_prefers_bundled_linux_x64(monkeypatch, tmp_path: Path) -> None:
    bundled = tmp_path / "defaults" / "ps3iso" / "linux-x64" / "extractps3iso"
    bundled.parent.mkdir(parents=True)
    bundled.write_text("bin", encoding="utf-8")

    backend = ps3_iso_tools_backend.Ps3IsoToolsBackend(plugin_dir=str(tmp_path))

    monkeypatch.setattr(ps3_iso_tools_backend.platform, "machine", lambda: "x86_64")

    resolved = backend.resolve_extract_binary_path()

    assert resolved == str(bundled)
