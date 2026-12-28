# config.py - Freedeck 配置与日志

import logging
import os
from pathlib import Path
from classic.runtime_user import resolve_runtime_home_dir

def _resolve_runtime_home_dir() -> str:
    """root 插件模式下优先使用真实桌面用户目录，而不是 /root。"""
    resolved = str(resolve_runtime_home_dir() or "").strip()
    if resolved and os.path.isdir(resolved):
        return resolved
    try:
        fallback = str(Path.home().expanduser().resolve())
    except Exception:
        fallback = os.path.realpath(os.path.expanduser("~"))
    if fallback and os.path.isdir(fallback):
        return fallback
    return "/home/deck"


logger = logging.getLogger("DeckyStore.classic")

# 路径配置
HOME_DIR = _resolve_runtime_home_dir()
DOWNLOADS_DIR = str(Path(HOME_DIR) / "Downloads")
SHARE_DIR = str(Path(HOME_DIR) / ".local" / "share")
DECKY_SEND_DIR = os.path.join(SHARE_DIR, "Freedeck")

# 服务配置
# 仅监听回环地址，禁止局域网访问。
DEFAULT_SERVER_HOST = "127.0.0.1"
DEFAULT_SERVER_PORT = 20064
PORT_CHECK_RETRIES = 5
PORT_CHECK_RETRY_DELAY = 0.3
PORT_RELEASE_TIMEOUT = 5.0

# 设置键
SETTINGS_KEY = "freedeck_settings"
SETTING_RUNNING = "running"
SETTING_PORT = "port"
SETTING_DOWNLOAD_DIR = "download_dir"
