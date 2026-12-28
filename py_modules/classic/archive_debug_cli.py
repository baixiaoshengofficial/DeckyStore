from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path
from typing import Any, Dict, List

from classic.archive_detector import build_archive_set_for_path, check_parts_continuity, detect_archive_sets
from classic.archive_models import ArchiveSet
from classic.archive_validator import precheck_archive_inputs, test_archive


def _resolve_default_7z() -> str:
    for candidate in ("7zz", "7z", "7za"):
        resolved = shutil.which(candidate)
        if resolved:
            return resolved
    return "7zz"


def _resolve_scope(target: Path, *, recursive: bool) -> List[Path]:
    if target.is_dir():
        iterator = target.rglob("*") if recursive else target.iterdir()
    else:
        parent = target.parent if target.parent.exists() else Path.cwd()
        iterator = parent.rglob("*") if recursive else parent.iterdir()
    return [path for path in iterator if path.is_file()]


def _resolve_archive_sets(target: Path, files: List[Path]) -> List[ArchiveSet]:
    if target.is_file():
        return [build_archive_set_for_path(target, files=files)]
    archive_sets = detect_archive_sets(files)
    return archive_sets


def _serialize_archive_set(archive_set: ArchiveSet) -> Dict[str, Any]:
    continuity = check_parts_continuity(archive_set)
    return {
        "archive_type": archive_set.archive_type,
        "base_name": archive_set.base_name,
        "detected_rule": archive_set.detected_rule,
        "entry_file": str(archive_set.entry_file) if archive_set.entry_file else "",
        "is_complete": bool(archive_set.is_complete),
        "missing_parts": list(archive_set.missing_parts),
        "continuity_ok": bool(continuity.is_continuous),
        "parts": [
            {
                "path": str(part.path),
                "name": part.path.name,
                "part_index": int(part.part_index),
            }
            for part in list(archive_set.parts or [])
        ],
    }


def _build_report(
    archive_set: ArchiveSet,
    *,
    validate: bool,
    seven_zip_path: str,
    password: str,
    unrar_path: str,
) -> Dict[str, Any]:
    report = _serialize_archive_set(archive_set)
    precheck = precheck_archive_inputs(archive_set)
    report["precheck"] = {
        "ok": bool(precheck.ok),
        "error_code": precheck.error_code,
        "message": precheck.message,
        "tool": precheck.tool,
    }
    if validate:
        validation = test_archive(
            archive_set,
            seven_zip_path,
            password=password,
            unrar_path=unrar_path,
        )
        report["validation"] = {
            "ok": bool(validation.ok),
            "error_code": validation.error_code,
            "message": validation.message,
            "return_code": int(validation.return_code),
            "tool": validation.tool,
            "command": list(validation.command or []),
        }
    return report


def _print_text_report(target: Path, reports: List[Dict[str, Any]]) -> None:
    print(f"目标: {target}")
    print(f"归档集合数: {len(reports)}")
    for index, report in enumerate(reports, start=1):
        print("")
        print(f"[{index}] {report['base_name']}")
        print(f"  类型: {report['archive_type']} ({report['detected_rule']})")
        print(f"  入口卷: {report['entry_file'] or '未识别'}")
        print(f"  完整性: {'完整' if report['is_complete'] else '不完整'}")
        if report["missing_parts"]:
            print(f"  缺失分卷: {', '.join(report['missing_parts'])}")
        print(f"  预检: {'通过' if report['precheck']['ok'] else '失败'} | {report['precheck']['message']}")
        validation = report.get("validation")
        if validation is not None:
            print(f"  校验: {'通过' if validation['ok'] else '失败'} | {validation['message']}")
        print("  分卷:")
        for part in report["parts"]:
            print(f"    - [{part['part_index']}] {part['name']}")


def main(argv: List[str]) -> int:
    parser = argparse.ArgumentParser(description="Freedeck 归档分卷诊断工具")
    parser.add_argument("target", help="待诊断的目录或入口卷路径")
    parser.add_argument("--recursive", action="store_true", help="递归扫描子目录")
    parser.add_argument("--json", action="store_true", help="以 JSON 输出")
    parser.add_argument("--validate", action="store_true", help="额外执行 7z t 正式归档校验")
    parser.add_argument("--password", default="", help="归档密码")
    parser.add_argument("--7z", dest="seven_zip_path", default=_resolve_default_7z(), help="7z/7zz 可执行文件路径")
    parser.add_argument("--unrar", dest="unrar_path", default="", help="unrar 可执行文件路径")
    args = parser.parse_args(argv[1:])

    target = Path(args.target).expanduser().resolve()
    if not target.exists():
        print(f"目标不存在: {target}", file=sys.stderr)
        return 2

    files = _resolve_scope(target, recursive=bool(args.recursive))
    archive_sets = _resolve_archive_sets(target, files)
    if not archive_sets:
        print(f"未识别到任何归档集合: {target}", file=sys.stderr)
        return 1

    reports = [
        _build_report(
            archive_set,
            validate=bool(args.validate),
            seven_zip_path=str(args.seven_zip_path or "").strip() or _resolve_default_7z(),
            password=str(args.password or ""),
            unrar_path=str(args.unrar_path or ""),
        )
        for archive_set in archive_sets
    ]

    if args.json:
        print(
            json.dumps(
                {
                    "target": str(target),
                    "archive_set_count": len(reports),
                    "reports": reports,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
    else:
        _print_text_report(target, reports)

    failed = False
    for report in reports:
        precheck = report.get("precheck") or {}
        validation = report.get("validation") or {}
        if not bool(precheck.get("ok", False)):
            failed = True
            break
        if validation and not bool(validation.get("ok", False)):
            failed = True
            break
    return 2 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
