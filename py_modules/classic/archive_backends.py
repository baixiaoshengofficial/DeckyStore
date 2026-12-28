from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable, Optional, Protocol, Sequence

from classic.seven_zip_manager import SevenZipManager


class ArchiveExtractionBackend(Protocol):
    name: str

    def extract(
        self,
        *,
        archive_path: str,
        output_dir: str,
        password: str = "",
        progress_cb: Optional[Callable[[float], None]] = None,
        cancel_event: Any = None,
    ) -> None:
        ...


@dataclass
class SevenZipArchiveBackend:
    manager: SevenZipManager
    name: str = "7z"

    def extract(
        self,
        *,
        archive_path: str,
        output_dir: str,
        password: str = "",
        progress_cb: Optional[Callable[[float], None]] = None,
        cancel_event: Any = None,
    ) -> None:
        self.manager.extract_archive(
            archive_path,
            output_dir,
            password=password,
            progress_cb=progress_cb,
            cancel_event=cancel_event,
        )


@dataclass
class RarFallbackArchiveBackend:
    extractor: Callable[..., tuple[bool, str]]
    name: str = "unrar"

    def extract(
        self,
        *,
        archive_path: str,
        output_dir: str,
        password: str = "",
        progress_cb: Optional[Callable[[float], None]] = None,
        cancel_event: Any = None,
    ) -> None:
        ok, reason = self.extractor(
            archive_path=archive_path,
            output_dir=output_dir,
            password=password,
            progress_cb=progress_cb,
            cancel_event=cancel_event,
        )
        if not ok:
            raise RuntimeError(str(reason or "unrar fallback failed").strip() or "unrar fallback failed")


def build_archive_extract_backends(
    *,
    seven_zip: SevenZipManager,
    use_rar_fallback: bool = False,
    rar_fallback_extractor: Optional[Callable[..., tuple[bool, str]]] = None,
) -> Sequence[ArchiveExtractionBackend]:
    backends: list[ArchiveExtractionBackend] = [SevenZipArchiveBackend(manager=seven_zip)]
    if use_rar_fallback and callable(rar_fallback_extractor):
        backends.append(RarFallbackArchiveBackend(extractor=rar_fallback_extractor))
    return backends
