"""Rebuild DeckyStore from source plus pinned x86-64 upstream runtime data."""
import hashlib
import os
from pathlib import Path
import shutil
import stat
import subprocess
from urllib.request import urlopen
import zipfile
from build_native import build_native

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.getenv("DECKYSTORE_CACHE", ROOT / ".cache")).resolve()
SOURCES = {
    "0.6": ("0.6/freedeck.v.0.6.zip", "04329d07761c42cc481e97ddd4fc180fa51eb1d0388761424a8c90a18a822c62"),
    "N03": ("N03/NewFreedeck.v.0.3.zip", "b33bc4c9170b1758c9ffbbced41650811f769934e0740885a41384d36b35756e"),
}


def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def assets(tag):
    name, checksum = SOURCES[tag]
    file = CACHE / (tag + ".zip")
    CACHE.mkdir(parents=True, exist_ok=True)
    if not file.exists():
        url = "https://github.com/panyiwei-home/Freedeck/releases/download/" + name
        with urlopen(url, timeout=90) as src, file.with_suffix(".part").open("wb") as target:
            shutil.copyfileobj(src, target)
        file.with_suffix(".part").replace(file)
    if digest(file) != checksum:
        raise ValueError(f"SHA-256 mismatch: {file}")
    with zipfile.ZipFile(file) as z:
        for info in z.infolist():
            if info.is_dir() or "/defaults/" not in info.filename:
                continue
            part = info.filename.split("/defaults/", 1)[1]
            if tag == "0.6":
                if not part.startswith(("node/linux-x64/", "7z/linux-x86_64/", "aria2/linux-x64/",
                                        "ps3iso/", "tianyi_library_ui/", "tianyi_catalog/",
                                        "enable_auto_suspend_", "disable_auto_suspend_")):
                    continue
                if any(term in part for term in ("backup", "with_duplicates", "steam_appid_report")):
                    continue
                part = part.replace("tianyi_library_ui/", "classic_ui/")
            dest = ROOT / "defaults" / part
            if not dest.resolve().is_relative_to(ROOT / "defaults"):
                raise ValueError(part)
            dest.parent.mkdir(parents=True, exist_ok=True)
            with z.open(info) as src, dest.open("wb") as target:
                shutil.copyfileobj(src, target)
            if dest.name in ("node", "aria2c", "7zz", "makeps3iso", "extractps3iso") or dest.suffix == ".sh":
                dest.chmod(0o755)


def package():
    os.chdir(ROOT)
    for tag in SOURCES:
        assets(tag)
    subprocess.run(["npm", "run", "typecheck"], check=True)
    shutil.rmtree("dist", ignore_errors=True)
    subprocess.run(["npm", "run", "build"], check=True)
    subprocess.run(["node", "tests/frontend.mjs"], check=True)
    subprocess.run(["cargo", "build", "--release", "--locked"], cwd="newfreedeck_core", check=True)
    shutil.copy2("newfreedeck_core/target/release/libnewfreedeck_core.so", "py_modules")
    build_native()
    output = Path("release/DeckyStore.zip")
    output.parent.mkdir(exist_ok=True)
    files = [Path(f) for f in ("main.py", "plugin.json", "package.json", "LICENSE", "native/THIRD_PARTY.txt")]
    for folder in ("defaults", "dist", "py_modules", "assets", "backend"):
        for file in sorted(Path(folder).rglob("*")):
            if not file.is_file() or {"tests", "__pycache__", "emulator_assets"} & set(file.parts):
                continue
            if folder == "py_modules" and file.suffix not in (".py", ".so") and file.name != "LICENSE":
                continue
            if file.suffix not in (".pyc", ".map"):
                files.append(file)
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as z:
        for file in files:
            entry = zipfile.ZipInfo("DeckyStore/" + file.as_posix())
            entry.external_attr = (stat.S_IFREG | (0o755 if file.stat().st_mode & 0o111 else 0o644)) << 16
            entry.compress_type = zipfile.ZIP_DEFLATED
            with z.open(entry, "w") as target, file.open("rb") as src:
                shutil.copyfileobj(src, target)
    with zipfile.ZipFile(output) as z:
        if z.testzip():
            raise ValueError("Invalid archive")
    print(output, digest(output))


if __name__ == "__main__":
    package()
