"""Send a shortcut to Steam's UI and wait for its actual app ID."""
import asyncio
import json
import os
from pathlib import Path
import uuid

import decky

_pending = {}
_records = None


def records():
    global _records
    from classic import config
    path = Path(config.DECKY_SEND_DIR) / "live_shortcuts.json"
    if _records is None:
        try:
            _records = json.loads(path.read_text())
            if not isinstance(_records, dict):
                _records = {}
        except (OSError, ValueError):
            _records = {}
    return path, _records


def lookup(item):
    key = str(int(item.get("appid") or 0) & 0xFFFFFFFF)
    record = records()[1].get(key)
    exe = str(item.get("Exe") or item.get("exe") or "").strip('"')
    return record["token"] if record and record["exe"] == exe else ""


def acknowledge(payload):
    future = _pending.get(payload.get("request"))
    if not future or future.done():
        return False
    future.set_result(payload)
    return True


async def create(title, exe, options, tool, existing, token):
    request = uuid.uuid4().hex
    future = asyncio.get_running_loop().create_future()
    _pending[request] = future
    try:
        await decky.emit("deckystore_shortcut", dict(request=request, title=title, exe=exe,
                         start=os.path.dirname(exe), options=options, tool=tool, existing=existing))
        result = await asyncio.wait_for(future, 20)
        appid = int(result.get("appid") or 0)
        if not 0x80000000 <= appid <= 0xFFFFFFFF:
            raise RuntimeError(result.get("error") or "Steam 未确认快捷方式")
        path, mapping = records()
        mapping[str(appid)] = {"token": token, "exe": exe}
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(mapping))
        tmp.replace(path)
        return appid
    finally:
        _pending.pop(request, None)
