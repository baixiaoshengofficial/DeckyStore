from __future__ import annotations

import hashlib
import os
import subprocess
import tempfile
from pathlib import Path

from classic import emulator_adapters


def test_3ds_launcher_remembers_cia_install_target() -> None:
    adapter = emulator_adapters.ThreeDsEmulatorAdapter()

    with tempfile.TemporaryDirectory() as tmpdir:
        root = Path(tmpdir)
        portable_root = root / ".freedeck-3ds"
        config_root = portable_root / "config" / "lime3ds-emu"
        data_root = portable_root / "share" / "citra-emu"
        state_root = portable_root / "state" / "cia-map"
        installed_app = data_root / "Nintendo 3DS" / "00000000000000000000000000000000" / "00000000000000000000000000000000" / "title" / "00040000" / "0008f900" / "content" / "00000000.app"
        cia_path = root / "b-zeldaoot3dc.cia"
        last_arg_path = root / "last_arg.txt"
        app_path = root / "fake-lime3ds.sh"

        installed_app.parent.mkdir(parents=True, exist_ok=True)
        config_root.mkdir(parents=True, exist_ok=True)
        state_root.mkdir(parents=True, exist_ok=True)
        installed_app.write_bytes(b"installed-app")
        cia_path.write_bytes(b"cia-payload")

        app_script = "\n".join(
            [
                "#!/usr/bin/env bash",
                "set -eu",
                f'LAST_ARG_PATH="{last_arg_path}"',
                f'CONFIG_PATH="{config_root / "qt-config.ini"}"',
                f'INSTALLED_APP="{installed_app}"',
                'printf "%s\\n" "${1:-}" > "$LAST_ARG_PATH"',
                'if [ "${1:-}" != "$INSTALLED_APP" ]; then',
                '  printf "%s\\n" "Paths\\\\recentFiles=$INSTALLED_APP, " > "$CONFIG_PATH"',
                "fi",
                "exit 0",
                "",
            ]
        )
        app_path.write_text(app_script, encoding="utf-8")
        os.chmod(app_path, 0o755)

        launcher_path = Path(adapter._write_launcher(str(root), str(app_path)))
        assert launcher_path.is_file()

        first_run = subprocess.run([str(launcher_path), str(cia_path)], capture_output=True, text=True, check=False)
        assert first_run.returncode == 0
        assert last_arg_path.read_text(encoding="utf-8").strip() == str(cia_path)

        map_key = hashlib.sha256(str(cia_path).encode("utf-8")).hexdigest()
        map_path = state_root / f"{map_key}.txt"
        assert map_path.is_file()
        assert map_path.read_text(encoding="utf-8").strip() == str(installed_app)

        second_run = subprocess.run([str(launcher_path), str(cia_path)], capture_output=True, text=True, check=False)
        assert second_run.returncode == 0
        assert last_arg_path.read_text(encoding="utf-8").strip() == str(installed_app)
