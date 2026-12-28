"""Host-side writer for Steam-managed files.

This helper is executed as the real ``deck`` user so Steam configuration files
and grid assets are always written with the correct host ownership.
"""

from __future__ import annotations

import os
import shutil
import sys
import tempfile
import time


_PROTECTED_BASENAMES = {"shortcuts.vdf", "config.vdf"}


def _default_mode(path: str) -> int:
    normalized = os.path.realpath(os.path.expanduser(str(path or "").strip()))
    if normalized.endswith("shortcuts.vdf"):
        return 0o600
    return 0o644


def _backup_target(target_path: str) -> str:
    if not os.path.isfile(target_path):
        return ""
    basename = os.path.basename(target_path)
    if basename not in _PROTECTED_BASENAMES:
        return ""
    stamp = f"{time.strftime('%Y%m%d-%H%M%S')}-{time.time_ns() % 1_000_000_000:09d}"
    backup_path = f"{target_path}.freedeck-backup-{stamp}"
    shutil.copy2(target_path, backup_path)
    return backup_path


def _prune_backups(target_path: str, *, keep: int = 12) -> None:
    directory = os.path.dirname(target_path)
    prefix = f"{os.path.basename(target_path)}.freedeck-backup-"
    try:
        names = [
            name
            for name in os.listdir(directory)
            if name.startswith(prefix) and os.path.isfile(os.path.join(directory, name))
        ]
    except Exception:
        return
    names.sort(reverse=True)
    for name in names[keep:]:
        path = os.path.join(directory, name)
        try:
            os.remove(path)
        except Exception:
            continue


def _fsync_dir(path: str) -> None:
    try:
        fd = os.open(path, os.O_DIRECTORY)
    except Exception:
        return
    try:
        os.fsync(fd)
    except Exception:
        pass
    finally:
        os.close(fd)


def write_payload(target_path: str, payload: bytes, *, mode: int) -> str:
    normalized_target = os.path.realpath(os.path.expanduser(str(target_path or "").strip()))
    if not normalized_target:
        raise RuntimeError("target_path 为空")

    target_dir = os.path.dirname(normalized_target)
    os.makedirs(target_dir, exist_ok=True)
    backup_path = _backup_target(normalized_target)

    fd, temp_path = tempfile.mkstemp(prefix=".freedeck_", suffix=".tmp", dir=target_dir)
    try:
        with os.fdopen(fd, "wb") as fp:
            fp.write(payload)
            fp.flush()
            os.fsync(fp.fileno())
        os.chmod(temp_path, int(mode) & 0o777)
        os.replace(temp_path, normalized_target)
        _fsync_dir(target_dir)
    except Exception:
        try:
            os.remove(temp_path)
        except Exception:
            pass
        raise

    _prune_backups(normalized_target)
    return backup_path


def main(argv: list[str]) -> int:
    if len(argv) < 3 or argv[1] != "write":
        print("usage: steam_host_writer.py write <target> [mode]", file=sys.stderr)
        return 2

    target = str(argv[2] or "").strip()
    if not target:
        print("target 不能为空", file=sys.stderr)
        return 2

    raw_mode = str(argv[3] or "").strip() if len(argv) >= 4 else ""
    try:
        mode = int(raw_mode, 8) if raw_mode else _default_mode(target)
    except Exception:
        print(f"无效 mode: {raw_mode}", file=sys.stderr)
        return 2

    data = sys.stdin.buffer.read()
    try:
        backup = write_payload(target, data, mode=mode)
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        return 1

    if backup:
        print(backup)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
