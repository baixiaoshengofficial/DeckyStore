"""Private task metadata. Direct URLs and credentials belong to the transport only."""
import json
import logging
import os
from pathlib import Path
import tempfile

log = logging.getLogger(__name__)


def atomic_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as f:
        try:
            json.dump(data, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
            os.replace(f.name, path)
        finally:
            Path(f.name).unlink(missing_ok=True)


_FIELDS = frozenset("""task_id gids gid game_id game_title file_names file_name file_sizes file_size
status progress completed total file_path personal_dir platform game_type multi_disc disc_variant_index
extract_status extract_output rom_path import_status steam_appid steam_exe start_dir launch_options
compat_tool crt_wrapper cancel_pending external_source verified_files install_root install_size_bytes""".split())


class TaskJournal:
    def __init__(self, state_dir):
        self.path = Path(state_dir) / "deckystore_tasks.json"
        self.last = None

    def save(self, tasks):
        rows = [{k: v for k, v in t.items() if k in _FIELDS}
                for t in tasks.values() if t.get("import_status") != "complete"]
        # Progress is reconstructed from aria2. Avoid writes on each poll.
        stamp = json.dumps([{k:v for k,v in row.items() if k not in ("progress","completed","total")}
                            for row in rows], sort_keys=True)
        if stamp != self.last:
            atomic_json(self.path, rows)
            self.last = stamp

    def load(self):
        if not self.path.exists():
            return {}
        rows = json.loads(self.path.read_text(encoding="utf-8"))
        tasks = {}
        for row in rows:
            task = {k:v for k,v in row.items() if k in _FIELDS}
            task.update(speed=0, recovered=True)
            if task.get("cancel_pending"):
                task.update(status="failed", error="部分文件未取消，请再次取消任务")
            elif task.get("extract_status") == "running":
                task.update(extract_status="failed", extract_error="上次解压中断，文件已保留，请重新解压")
            elif task.get("extract_status") == "complete" and task.get("import_status") != "complete":
                task.update(import_status="failed", import_error="上次导入中断，请核对 Steam 库后重试")
            elif task.get("status") == "failed":
                task["error"] = "上次下载失败，部分文件已保留"
            tasks[task["task_id"]] = task
        return tasks


async def reconcile(task, rpc):
    """Match saved GIDs against the actual aria2 session before resuming."""
    if task.get("status") not in {"downloading", "paused", "waiting"}:
        return
    directory = Path(task["file_path"]).parent
    remaining = []
    for gid, name in zip(task["gids"], task["file_names"], strict=True):
        expected = directory / name
        try:
            data = await rpc.tell_status(gid)
        except RuntimeError as exc:
            if "not found" not in str(exc).lower():
                raise
            size = task.get("verified_files", {}).get(gid)
            if size and expected.is_file() and expected.stat().st_size == size and not Path(str(expected)+".aria2").exists():
                continue
            raise ValueError("未找到原下载会话，请保留文件并重新创建下载") from exc
        files = data.get("files", [])
        if len(files) != 1 or Path(files[0]["path"]).resolve() != expected.resolve():
            raise ValueError("下载路径发生变化，请核对任务")
        if task["status"] == "paused" and data["status"] in ("active","waiting"):
            await rpc.pause(gid)
        remaining.append(gid)
    if not remaining:
        task.update(status="complete",progress=100)
