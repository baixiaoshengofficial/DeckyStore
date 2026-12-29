"""Build the ABI3 extension for local tests and release packaging."""
from pathlib import Path
import tempfile
import subprocess
import shutil

ROOT = Path(__file__).resolve().parents[1]


def build_native():
    cargo = shutil.which("cargo") or Path.home() / ".cargo/bin/cargo"
    target = ROOT / "native/target"
    subprocess.run([cargo, "build", "--release", "--locked", "--features", "extension",
                    "--target-dir", target], cwd=ROOT / "native", check=True)
    dest = ROOT / "py_modules/deckystore_native.so"
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        binary = Path(tmp) / dest.name
        shutil.copy2(target / "release/libdeckystore_native.so", binary)
        binary.replace(dest)


if __name__ == "__main__":
    build_native()
