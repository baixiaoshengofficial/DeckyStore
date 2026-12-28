"""A read-only view over both install records, preserving each owner's state."""
import json
from pathlib import Path
from classic import config


def merged_games(native, state_file=None):
    if state_file is None:
        state_file = Path(config.DECKY_SEND_DIR) / "tianyi" / "state.json"
    try:
        data = json.loads(state_file.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return native
    if not isinstance(data, dict) or not isinstance(data.get("installed_games"), list):
        return native
    games = list(native)
    seen = {str(Path(g["install_dir"]).resolve()) for g in native if g.get("install_dir")}
    for item in data["installed_games"]:
        if not isinstance(item, dict):
            continue
        game_id = str(item.get("game_id") or "")
        if not game_id or game_id.endswith("_emulator") or not item.get("install_path"):
            continue
        try:
            path = Path(item["install_path"]).expanduser()
            if not path.is_absolute() or not path.exists() or path.is_symlink():
                continue
            key = str(path.resolve())
            if key in seen:
                continue
            games.append({
                "game_id": "classic:" + game_id,
                "title": item.get("game_title") or game_id,
                "steam_appid": int(item.get("steam_app_id") or 0),
                "install_dir": key,
                "size_bytes": int(item.get("size_bytes") or 0),
                "platform": item.get("platform") or "pc",
                "cover_url": "",
                "installed_at": str(item.get("created_at") or ""),
                "classic": True,
            })
            seen.add(key)
        except (ValueError, TypeError, OSError, RuntimeError):
            continue
    return games
