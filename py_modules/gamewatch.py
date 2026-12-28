"""v0.34.2 gamewatch —— 后端游戏进程检测（云存档自动同步的主通道）。

背景：前端 SteamClient 事件（RegisterForGameActionStart/End）与 GetActiveGameActions
在 Decky webview 中对 shortcut 游戏均不可靠 → 改为后端直接检测进程：
  - installed_games.json 每个游戏取 install_dir
  - pgrep -f <install_dir> 检测进程是否运行（Steam 启动 shortcut 后进程命令行含 exe 路径）
  - 状态机：not_running → running 触发 on_start；running → not_running 触发 on_end

不依赖前端、不依赖 SteamClient、不依赖 shortcuts.vdf 解析。
"""

from __future__ import annotations

import asyncio
import os
import subprocess


def _is_proc_running(install_dir: str) -> bool:
    """检测 install_dir 路径下是否有进程在运行（命令行含该路径）。"""
    if not install_dir:
        return False
    try:
        r = subprocess.run(
            ["pgrep", "-f", install_dir],
            capture_output=True,
            text=True,
            timeout=5,
        )
        return bool(r.stdout.strip())
    except Exception:
        return False


class GameWatch:
    """轮询 installed_games 进程状态，触发云存档同步。"""

    def __init__(self, on_start=None, on_end=None, interval: float = 10.0):
        # on_start(game_id, appid, install_dir) / on_end(...) 均为 async callable
        self._on_start = on_start
        self._on_end = on_end
        self._interval = interval
        self._prev: dict[str, dict] = {}  # game_id -> {"running": bool, "appid": int}
        self._task: asyncio.Task | None = None

    async def start(self):
        if self._task is None:
            self._task = asyncio.create_task(self._loop())

    async def stop(self):
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    async def _loop(self):
        while True:
            try:
                await asyncio.sleep(self._interval)
                await self._tick()
            except asyncio.CancelledError:
                raise
            except Exception:
                # 单次轮询失败不中断循环
                pass

    async def _tick(self):
        try:
            from installed_games import load_installed_games
        except Exception:
            return

        games = load_installed_games()
        now: dict[str, dict] = {}
        for g in games:
            gid = str(g.get("game_id", ""))
            install_dir = str(g.get("install_dir", ""))
            appid = int(g.get("steam_appid", 0) or 0)
            if not gid or not install_dir or not os.path.isdir(install_dir):
                continue
            now[gid] = {
                "running": _is_proc_running(install_dir),
                "appid": appid,
                "install_dir": install_dir,
            }

        for gid, st in now.items():
            prev = self._prev.get(gid)
            if st["running"] and not (prev and prev["running"]):
                # 启动 → on_start
                if self._on_start:
                    try:
                        await self._on_start(gid, st["appid"], st["install_dir"])
                    except Exception:
                        pass
            elif not st["running"] and prev and prev["running"]:
                # 退出 → on_end
                if self._on_end:
                    try:
                        await self._on_end(gid, st["appid"], st["install_dir"])
                    except Exception:
                        pass

        self._prev = now