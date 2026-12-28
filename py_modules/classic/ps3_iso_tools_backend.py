from __future__ import annotations

import os
import platform
import shutil
import stat
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Optional


@dataclass
class Ps3IsoToolResult:
    ok: bool
    error_code: str
    message: str
    command: List[str] = field(default_factory=list)
    stdout: str = ""
    stderr: str = ""
    tool_path: str = ""
    output_dir: str = ""


class Ps3IsoToolsBackend:
    def __init__(self, plugin_dir: str = ""):
        self._plugin_dir = str(plugin_dir or "").strip()

    def _resolve_extract_binary_candidates(self) -> List[Path]:
        root = Path(self._plugin_dir).expanduser()
        candidates: List[Path] = []
        env_candidate = str(os.getenv("FREEDECK_PS3_EXTRACT_ISO_BIN") or "").strip()
        if env_candidate:
            candidates.append(Path(env_candidate).expanduser())

        if self._plugin_dir:
            machine = platform.machine().strip().lower()
            if machine in {"x86_64", "amd64"}:
                candidates.extend(
                    [
                        root / "defaults" / "ps3iso" / "linux-x64" / "extractps3iso",
                        root / "defaults" / "ps3iso" / "linux-x86_64" / "extractps3iso",
                    ]
                )
            candidates.extend(
                [
                    root / "defaults" / "ps3iso" / "extractps3iso",
                    root / "defaults" / "ps3iso" / "extractps3iso.exe",
                    root / "defaults" / "ps3_iso_tools" / "extractps3iso",
                    root / "defaults" / "ps3_iso_tools" / "extractps3iso.exe",
                ]
            )
        return candidates

    def resolve_extract_binary_path(self) -> str:
        for candidate in self._resolve_extract_binary_candidates():
            if candidate.is_file():
                return str(candidate)

        for command in ("extractps3iso", "extractps3iso.exe"):
            resolved = shutil.which(command)
            if resolved:
                return resolved
        return ""

    def extract_iso(self, iso_path: str, output_dir: str) -> Ps3IsoToolResult:
        source = Path(str(iso_path or "").strip()).expanduser().resolve()
        target = Path(str(output_dir or "").strip()).expanduser().resolve()
        if not source.is_file():
            return Ps3IsoToolResult(
                ok=False,
                error_code="ps3_iso_source_missing",
                message=f"PS3 ISO 不存在: {source}",
            )

        binary = self.resolve_extract_binary_path()
        if not binary:
            return Ps3IsoToolResult(
                ok=False,
                error_code="ps3_iso_tool_missing",
                message="未找到 extractps3iso / PS3 ISO Tools 兼容命令，无法处理 PS3 ISO",
            )

        target.mkdir(parents=True, exist_ok=True)
        try:
            mode = os.stat(binary).st_mode
            if mode & stat.S_IXUSR == 0:
                os.chmod(binary, mode | 0o755)
        except Exception:
            pass

        command = [binary, str(source), str(target)]
        try:
            completed = subprocess.run(
                command,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="ignore",
                check=False,
            )
        except Exception as exc:
            return Ps3IsoToolResult(
                ok=False,
                error_code="ps3_iso_extract_failed",
                message=f"启动 PS3 ISO 提取工具失败: {exc}",
                command=command,
                tool_path=binary,
                output_dir=str(target),
            )

        stdout = str(completed.stdout or "")
        stderr = str(completed.stderr or "")
        if completed.returncode != 0:
            output = "\n".join([stdout.strip(), stderr.strip()]).strip()
            reason = output.splitlines()[-1] if output else f"退出码 {completed.returncode}"
            return Ps3IsoToolResult(
                ok=False,
                error_code="ps3_iso_extract_failed",
                message=f"PS3 ISO 提取失败: {reason}",
                command=command,
                stdout=stdout,
                stderr=stderr,
                tool_path=binary,
                output_dir=str(target),
            )

        return Ps3IsoToolResult(
            ok=True,
            error_code="",
            message="PS3 ISO 提取成功",
            command=command,
            stdout=stdout,
            stderr=stderr,
            tool_path=binary,
            output_dir=str(target),
        )
