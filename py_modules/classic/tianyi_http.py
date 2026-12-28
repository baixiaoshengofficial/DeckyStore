# tianyi_http.py - 天翼下载 HTTP 接口与页面路由
#
# 该模块只处理 HTTP 请求与响应格式。

from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Dict, Optional

import decky
from aiohttp import web

from classic import config
from classic.tianyi_service import LocalWebNotReadyError


def _json_ok(data: Optional[Dict[str, Any]] = None) -> web.Response:
    """返回统一成功响应。"""
    payload: Dict[str, Any] = {"status": "success"}
    if data:
        payload.update(data)
    return web.json_response(payload)


def _json_error(message: str, status: int = 400, *, reason: str = "", diagnostics: Optional[Dict[str, Any]] = None) -> web.Response:
    """返回统一错误响应。"""
    payload: Dict[str, Any] = {"status": "error", "message": str(message)}
    if reason:
        payload["reason"] = str(reason)
    if diagnostics is not None:
        payload["diagnostics"] = diagnostics
    return web.json_response(payload, status=status)


def _json_error_from_exception(exc: Exception, status: int = 400) -> web.Response:
    """把异常转换为统一错误响应，并尽量透传诊断信息。"""
    diagnostics = getattr(exc, "diagnostics", None)
    if not isinstance(diagnostics, dict):
        diagnostics = None
    try:
        config.logger.exception("Tianyi HTTP error status=%s exc=%s diagnostics=%s", status, exc, diagnostics)
    except Exception:
        pass
    return _json_error(str(exc), status=status, diagnostics=diagnostics)


def _no_cache_headers(resp: web.StreamResponse) -> web.StreamResponse:
    """禁用静态页面缓存，避免 Steam 浏览器缓存导致页面不更新。"""
    try:
        resp.headers["Cache-Control"] = "no-store"
        resp.headers["Pragma"] = "no-cache"
        resp.headers["Expires"] = "0"
    except Exception:
        pass
    return resp


def _ui_root() -> Optional[Path]:
    """解析游戏库页面静态目录。"""
    plugin_dir = getattr(decky, "DECKY_PLUGIN_DIR", None)
    if not plugin_dir:
        return None
    root = Path(plugin_dir).resolve() / "defaults" / "classic_ui"
    if root.is_dir():
        return root
    return None


def _safe_asset_path(root: Path, req_path: str) -> Optional[Path]:
    """安全解析静态资源路径，防止越界读取。"""
    normalized = (req_path or "").replace("\\", "/").strip("/")
    if not normalized:
        normalized = "index.html"
    target = (root / normalized).resolve()
    try:
        if os.path.commonpath([str(root), str(target)]) != str(root):
            return None
    except Exception:
        return None
    if not target.is_file():
        return None
    return target


def _service(plugin: Any):
    service = getattr(plugin, "tianyi_service", None)
    if service is None:
        raise RuntimeError("天翼服务未初始化")
    return service


async def _serve_ui_file(filename: str) -> web.StreamResponse:
    root = _ui_root()
    if root is None:
        return _json_error("未找到游戏库页面资源，请确认 defaults/tianyi_library_ui", 503)
    target = _safe_asset_path(root, filename)
    if target is None:
        return _json_error(f"页面资源缺失: {filename}", 503)
    return _no_cache_headers(web.FileResponse(target))


async def handle_library_index(request: web.Request, plugin: Any) -> web.StreamResponse:
    """返回游戏库首页。"""
    return await _serve_ui_file("index.html")


async def handle_login_bridge_index(request: web.Request, plugin: Any) -> web.StreamResponse:
    """返回登录桥接页。"""
    return await _serve_ui_file("login_bridge.html")


async def handle_library_static(request: web.Request, plugin: Any) -> web.StreamResponse:
    """返回游戏库静态资源。"""
    root = _ui_root()
    if root is None:
        return _json_error("未找到游戏库静态资源", 503)
    req_path = request.match_info.get("path", "")
    target = _safe_asset_path(root, req_path)
    if target is None:
        # 前端路由回退到 index.html
        target = _safe_asset_path(root, "index.html")
        if target is None:
            return _json_error("页面资源不存在", 404)
    return _no_cache_headers(web.FileResponse(target))


async def handle_state(request: web.Request, plugin: Any) -> web.Response:
    """获取面板状态。"""
    try:
        data = await _service(plugin).get_panel_state()
        tasks = data.get("tasks", []) if isinstance(data, dict) else []
        plan = data.get("plan", {}) if isinstance(data, dict) else {}
        return _json_ok({"data": {"tasks": tasks, "plan": plan}})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_debug_log(request: web.Request, plugin: Any) -> web.Response:
    """接收网页端调试日志（用于定位 OSK/焦点等问题）。"""
    try:
        body = {}
        try:
            body = await request.json()
        except Exception:
            body = {}
        if not isinstance(body, dict):
            body = {}

        message = str(body.get("message", "") or "").strip() or "debug"
        details = body.get("details", None)

        safe_details = details
        try:
            if safe_details is not None and not isinstance(
                safe_details,
                (str, int, float, bool, list, dict),
            ):
                safe_details = str(safe_details)
        except Exception:
            safe_details = str(details)

        try:
            decky.logger.info("[ui] %s | %s", message, safe_details)
        except Exception:
            pass
        try:
            config.logger.info("[ui] %s | %s", message, safe_details)
        except Exception:
            pass

        return _json_ok({"message": "ok"})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_keyboard_request(request: web.Request, plugin: Any) -> web.Response:
    """网页端键盘输入桥接：把请求转给 Decky 容器并等待结果。"""
    try:
        try:
            body = await request.json()
        except Exception:
            body = {}
        if not isinstance(body, dict):
            body = {}
        data = await plugin.request_tianyi_keyboard_input(body)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_login_check(request: web.Request, plugin: Any) -> web.Response:
    """校验登录态。"""
    try:
        ok, account, message = await _service(plugin).check_login_state()
        return _json_ok({"data": {"logged_in": ok, "user_account": account, "message": message}})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_login_manual(request: web.Request, plugin: Any) -> web.Response:
    """手动保存 cookie。"""
    try:
        body = await request.json()
        cookie = str(body.get("cookie", "")).strip()
        user_account = str(body.get("user_account", "")).strip()
        data = await _service(plugin).save_manual_cookie(cookie, user_account)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_login_clear(request: web.Request, plugin: Any) -> web.Response:
    """清理登录态。"""
    try:
        data = await _service(plugin).clear_login()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_login_capture_start(request: web.Request, plugin: Any) -> web.Response:
    """启动登录态自动采集。"""
    try:
        body = await request.json()
    except Exception:
        body = {}

    try:
        timeout_seconds = int(body.get("timeout_seconds", 240))
    except Exception:
        timeout_seconds = 240

    try:
        data = await _service(plugin).start_login_capture(timeout_seconds=timeout_seconds)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_login_capture_status(request: web.Request, plugin: Any) -> web.Response:
    """查询登录态自动采集状态。"""
    try:
        data = await _service(plugin).get_login_capture_status()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_login_capture_stop(request: web.Request, plugin: Any) -> web.Response:
    """停止登录态自动采集。"""
    try:
        data = await _service(plugin).stop_login_capture()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_login_qr_start(request: web.Request, plugin: Any) -> web.Response:
    """启动二维码登录。"""
    try:
        data = await _service(plugin).start_qr_login()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_login_qr_status(request: web.Request, plugin: Any) -> web.Response:
    """轮询二维码登录状态。"""
    session_id = str(request.query.get("session_id", "")).strip()
    poll_flag = str(request.query.get("poll", "1")).strip().lower()
    try:
        if poll_flag in {"0", "false", "no"}:
            data = await _service(plugin).get_qr_login_state()
        else:
            data = await _service(plugin).poll_qr_login(session_id=session_id)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_login_qr_stop(request: web.Request, plugin: Any) -> web.Response:
    """停止二维码登录。"""
    try:
        body = await request.json()
    except Exception:
        body = {}
    session_id = str(body.get("session_id", "")).strip()

    try:
        data = await _service(plugin).stop_qr_login(session_id=session_id)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_login_qr_image(request: web.Request, plugin: Any) -> web.Response:
    """返回二维码图片。"""
    session_id = str(request.query.get("session_id", "")).strip()
    try:
        data, content_type = await _service(plugin).get_qr_login_image(session_id=session_id)
        return web.Response(body=data, content_type=content_type)
    except Exception as exc:
        return _json_error_from_exception(exc, 400)


async def handle_login_redirect(request: web.Request, plugin: Any) -> web.Response:
    """重定向到本地登录桥接页。"""
    try:
        url = await _service(plugin).get_login_url()
        raise web.HTTPFound(url)
    except LocalWebNotReadyError as exc:
        return _json_error(str(exc), 503, reason=exc.reason, diagnostics=exc.diagnostics)
    except web.HTTPException:
        raise
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_catalog(request: web.Request, plugin: Any) -> web.Response:
    """查询目录列表。"""
    try:
        query = str(request.query.get("q", "")).strip()
        page = int(request.query.get("page", "1"))
        page_size = int(request.query.get("page_size", request.query.get("pageSize", "0")))
        sort_mode = str(request.query.get("sort_mode", request.query.get("sortMode", "default")) or "default").strip() or "default"
        data = await _service(plugin).list_catalog(query, page, page_size, sort_mode)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_switch_catalog(request: web.Request, plugin: Any) -> web.Response:
    """查询 Switch 模拟器资源目录列表。"""
    try:
        query = str(request.query.get("q", "")).strip()
        page = int(request.query.get("page", "1"))
        page_size = int(request.query.get("page_size", request.query.get("pageSize", "0")))
        sort_mode = str(request.query.get("sort_mode", request.query.get("sortMode", "default")) or "default").strip() or "default"
        data = await _service(plugin).list_switch_catalog(query, page, page_size, sort_mode)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_switch_emulator_status(request: web.Request, plugin: Any) -> web.Response:
    """读取 Switch 模拟器安装状态。"""
    try:
        data = await _service(plugin).get_switch_emulator_status()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_gba_catalog(request: web.Request, plugin: Any) -> web.Response:
    """查询 GBA 模拟器资源目录列表（静态 CSV）。"""
    try:
        query = str(request.query.get("q", "")).strip()
        page = int(request.query.get("page", "1"))
        page_size = int(request.query.get("page_size", request.query.get("pageSize", "0")))
        data = await _service(plugin).list_gba_catalog(query, page, page_size)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_ps1_catalog(request: web.Request, plugin: Any) -> web.Response:
    """查询 PS1 模拟器资源目录列表（静态 CSV）。"""
    try:
        query = str(request.query.get("q", "")).strip()
        page = int(request.query.get("page", "1"))
        page_size = int(request.query.get("page_size", request.query.get("pageSize", "0")))
        data = await _service(plugin).list_ps1_catalog(query, page, page_size)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_ps2_catalog(request: web.Request, plugin: Any) -> web.Response:
    """查询 PS2 模拟器资源目录列表（统一 CSV）。"""
    try:
        query = str(request.query.get("q", "")).strip()
        page = int(request.query.get("page", "1"))
        page_size = int(request.query.get("page_size", request.query.get("pageSize", "0")))
        sort_mode = str(request.query.get("sort_mode", request.query.get("sortMode", "default")) or "default").strip() or "default"
        data = await _service(plugin).list_ps2_catalog(query, page, page_size, sort_mode)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_ps3_catalog(request: web.Request, plugin: Any) -> web.Response:
    """查询 PS3 模拟器资源目录列表（统一 CSV）。"""
    try:
        query = str(request.query.get("q", "")).strip()
        page = int(request.query.get("page", "1"))
        page_size = int(request.query.get("page_size", request.query.get("pageSize", "0")))
        sort_mode = str(request.query.get("sort_mode", request.query.get("sortMode", "default")) or "default").strip() or "default"
        data = await _service(plugin).list_ps3_catalog(query, page, page_size, sort_mode)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_psp_catalog(request: web.Request, plugin: Any) -> web.Response:
    """查询 PSP 模拟器资源目录列表（统一 CSV）。"""
    try:
        query = str(request.query.get("q", "")).strip()
        page = int(request.query.get("page", "1"))
        page_size = int(request.query.get("page_size", request.query.get("pageSize", "0")))
        sort_mode = str(request.query.get("sort_mode", request.query.get("sortMode", "default")) or "default").strip() or "default"
        data = await _service(plugin).list_psp_catalog(query, page, page_size, sort_mode)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_nds_catalog(request: web.Request, plugin: Any) -> web.Response:
    """查询 NDS 模拟器资源目录列表（统一 CSV）。"""
    try:
        query = str(request.query.get("q", "")).strip()
        page = int(request.query.get("page", "1"))
        page_size = int(request.query.get("page_size", request.query.get("pageSize", "0")))
        sort_mode = str(request.query.get("sort_mode", request.query.get("sortMode", "default")) or "default").strip() or "default"
        data = await _service(plugin).list_nds_catalog(query, page, page_size, sort_mode)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_fc_catalog(request: web.Request, plugin: Any) -> web.Response:
    """查询 FC 模拟器资源目录列表（统一 CSV）。"""
    try:
        query = str(request.query.get("q", "")).strip()
        page = int(request.query.get("page", "1"))
        page_size = int(request.query.get("page_size", request.query.get("pageSize", "0")))
        sort_mode = str(request.query.get("sort_mode", request.query.get("sortMode", "default")) or "default").strip() or "default"
        data = await _service(plugin).list_fc_catalog(query, page, page_size, sort_mode)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_switch_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存 Switch 封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_switch_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_ps1_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存 PS1 封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_ps1_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_ps2_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存 PS2 封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_ps2_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_ps3_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存 PS3 封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_ps3_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_psp_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存 PSP 封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_psp_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_gba_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存 GBA 封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_gba_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_3ds_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存 3DS 封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_3ds_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_nds_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存 NDS 封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_nds_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_fc_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存 FC 封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_fc_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_md_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存 MD 封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_md_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_arcade_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理并缓存街机封面图片。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_arcade_cover_image(game_id)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_managed_emulator_cover_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """返回内置模拟器管理卡片静态封面。"""
    try:
        platform = str(request.query.get("platform", "")).strip()
        game_id = str(request.query.get("game_id", "")).strip()
        data, content_type = await _service(plugin).get_managed_emulator_static_cover_image(
            platform=platform,
            game_id=game_id,
        )
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_catalog_cover(request: web.Request, plugin: Any) -> web.Response:
    """按标题解析游戏封面。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        title = str(request.query.get("title", "")).strip()
        categories = str(request.query.get("categories", "")).strip()
        data = await _service(plugin).resolve_catalog_cover(game_id=game_id, title=title, categories=categories)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_steam_grid_image(request: web.Request, plugin: Any) -> web.StreamResponse:
    """代理已导入 Steam 的本地 grid 封面。"""
    try:
        game_id = str(request.query.get("game_id", "")).strip()
        kind = str(request.query.get("kind", "portrait")).strip()
        data, content_type = await _service(plugin).get_steam_grid_image(game_id=game_id, kind=kind)
        resp = web.Response(body=data, content_type=content_type)
        resp.headers["Cache-Control"] = "public, max-age=86400"
        return resp
    except Exception as exc:
        return _json_error_from_exception(exc, 404)


async def handle_settings_get(request: web.Request, plugin: Any) -> web.Response:
    """读取设置。"""
    try:
        data = await _service(plugin).get_settings()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_settings_set(request: web.Request, plugin: Any) -> web.Response:
    """保存设置。"""
    try:
        body = await request.json()
        aria2_fast_mode = body.get("aria2_fast_mode") if "aria2_fast_mode" in body else None
        force_ipv4 = body.get("force_ipv4") if "force_ipv4" in body else None
        auto_switch_line = body.get("auto_switch_line") if "auto_switch_line" in body else None
        steamgriddb_enabled = body.get("steamgriddb_enabled") if "steamgriddb_enabled" in body else None
        steamgriddb_api_key = body.get("steamgriddb_api_key") if "steamgriddb_api_key" in body else None
        lsfg_enabled = body.get("lsfg_enabled") if "lsfg_enabled" in body else None
        emulator_crt_enabled = body.get("emulator_crt_enabled") if "emulator_crt_enabled" in body else None
        show_playtime_widget = body.get("show_playtime_widget") if "show_playtime_widget" in body else None
        show_freedeck_library_entry = (
            body.get("show_freedeck_library_entry") if "show_freedeck_library_entry" in body else None
        )
        cloud_save_auto_upload = body.get("cloud_save_auto_upload") if "cloud_save_auto_upload" in body else None
        screen_off_download_auto_suspend = (
            body.get("screen_off_download_auto_suspend") if "screen_off_download_auto_suspend" in body else None
        )
        data = await _service(plugin).update_settings(
            download_dir=body.get("download_dir"),
            install_dir=body.get("install_dir"),
            emulator_dir=body.get("emulator_dir"),
            split_count=body.get("split_count"),
            aria2_fast_mode=aria2_fast_mode,
            force_ipv4=force_ipv4,
            auto_switch_line=auto_switch_line,
            page_size=body.get("page_size"),
            auto_delete_package=body.get("auto_delete_package"),
            auto_install=body.get("auto_install"),
            lsfg_enabled=lsfg_enabled,
            emulator_crt_enabled=emulator_crt_enabled,
            show_playtime_widget=show_playtime_widget,
            show_freedeck_library_entry=show_freedeck_library_entry,
            cloud_save_auto_upload=cloud_save_auto_upload,
            screen_off_download_auto_suspend=screen_off_download_auto_suspend,
            steamgriddb_enabled=steamgriddb_enabled,
            steamgriddb_api_key=steamgriddb_api_key,
        )
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_cloud_save_upload_start(request: web.Request, plugin: Any) -> web.Response:
    """启动云存档上传任务。"""
    try:
        data = await _service(plugin).start_cloud_save_upload()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_cloud_save_upload_status(request: web.Request, plugin: Any) -> web.Response:
    """查询云存档上传任务状态。"""
    try:
        data = await _service(plugin).get_cloud_save_upload_status()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_cloud_save_restore_list(request: web.Request, plugin: Any) -> web.Response:
    """查询可恢复云存档版本。"""
    try:
        data = await _service(plugin).list_cloud_save_restore_options()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_cloud_save_restore_entries(request: web.Request, plugin: Any) -> web.Response:
    """读取指定版本可选存档项。"""
    try:
        body = await request.json()
        data = await _service(plugin).list_cloud_save_restore_entries(
            game_id=str(body.get("game_id", "")).strip(),
            game_key=str(body.get("game_key", "")).strip(),
            game_title=str(body.get("game_title", "")).strip(),
            version_name=str(body.get("version_name", "")).strip(),
        )
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_cloud_save_restore_plan(request: web.Request, plugin: Any) -> web.Response:
    """生成云存档恢复计划（冲突探测）。"""
    try:
        body = await request.json()
        selected_entry_ids = body.get("selected_entry_ids", [])
        if not isinstance(selected_entry_ids, list):
            selected_entry_ids = []
        data = await _service(plugin).plan_cloud_save_restore(
            game_id=str(body.get("game_id", "")).strip(),
            game_key=str(body.get("game_key", "")).strip(),
            game_title=str(body.get("game_title", "")).strip(),
            version_name=str(body.get("version_name", "")).strip(),
            selected_entry_ids=[str(item) for item in selected_entry_ids if str(item).strip()],
            target_dir=str(body.get("target_dir", "")).strip(),
        )
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_cloud_save_restore_apply(request: web.Request, plugin: Any) -> web.Response:
    """执行云存档恢复计划。"""
    try:
        body = await request.json()
        data = await _service(plugin).apply_cloud_save_restore(
            plan_id=str(body.get("plan_id", "")).strip(),
            confirm_overwrite=bool(body.get("confirm_overwrite", False)),
        )
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_cloud_save_restore_status(request: web.Request, plugin: Any) -> web.Response:
    """读取云存档恢复任务状态。"""
    try:
        data = await _service(plugin).get_cloud_save_restore_status()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_local_save_import_candidates(request: web.Request, plugin: Any) -> web.Response:
    """列出可用于本地存档导入的已安装游戏。"""
    try:
        data = await _service(plugin).list_local_save_import_candidates()
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_local_save_import_plan(request: web.Request, plugin: Any) -> web.Response:
    """生成本地存档导入计划。"""
    try:
        body = await request.json()
        data = await _service(plugin).plan_local_save_import(
            game_id=str(body.get("game_id", "")).strip(),
            game_key=str(body.get("game_key", "")).strip(),
            game_title=str(body.get("game_title", "")).strip(),
            source_path=str(body.get("source_path", "")).strip(),
            target_dir=str(body.get("target_dir", "")).strip(),
        )
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_local_save_import_apply(request: web.Request, plugin: Any) -> web.Response:
    """执行本地存档导入计划。"""
    try:
        body = await request.json()
        data = await _service(plugin).apply_local_save_import(
            plan_id=str(body.get("plan_id", "")).strip(),
            confirm_overwrite=bool(body.get("confirm_overwrite", False)),
        )
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_create_download(request: web.Request, plugin: Any) -> web.Response:
    """创建下载任务。"""
    try:
        body = await request.json()
        game_id = str(body.get("game_id", "")).strip()
        share_url = str(body.get("share_url", "")).strip()
        file_ids = body.get("file_ids", [])
        if not isinstance(file_ids, list):
            file_ids = []
        data = await _service(plugin).start_install(
            game_id=game_id,
            share_url=share_url,
            file_ids=file_ids,
            split_count=body.get("split_count"),
            download_dir=body.get("download_dir"),
            install_dir=body.get("install_dir"),
        )
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_prepare_install(request: web.Request, plugin: Any) -> web.Response:
    """安装前探针与确认数据。"""
    try:
        body = await request.json()
        game_id = str(body.get("game_id", "")).strip()
        share_url = str(body.get("share_url", "")).strip()
        file_ids = body.get("file_ids", [])
        if not isinstance(file_ids, list):
            file_ids = []
        data = await _service(plugin).prepare_install(
            game_id=game_id,
            share_url=share_url,
            file_ids=file_ids,
            download_dir=body.get("download_dir"),
            install_dir=body.get("install_dir"),
        )
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_start_install(request: web.Request, plugin: Any) -> web.Response:
    """确认后开始下载与安装流程。"""
    try:
        body = await request.json()
        game_id = str(body.get("game_id", "")).strip()
        share_url = str(body.get("share_url", "")).strip()
        file_ids = body.get("file_ids", [])
        if not isinstance(file_ids, list):
            file_ids = []
        data = await _service(plugin).start_install(
            game_id=game_id,
            share_url=share_url,
            file_ids=file_ids,
            split_count=body.get("split_count"),
            download_dir=body.get("download_dir"),
            install_dir=body.get("install_dir"),
        )
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_tasks(request: web.Request, plugin: Any) -> web.Response:
    """查询任务状态。"""
    try:
        tasks = await _service(plugin).refresh_tasks(sync_aria2=True)
        return _json_ok({"data": {"tasks": tasks}})
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


async def handle_pause(request: web.Request, plugin: Any) -> web.Response:
    """暂停任务。"""
    try:
        body = await request.json()
        task_id = str(body.get("task_id", "")).strip()
        data = await _service(plugin).pause_task(task_id)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_resume(request: web.Request, plugin: Any) -> web.Response:
    """恢复任务。"""
    try:
        body = await request.json()
        task_id = str(body.get("task_id", "")).strip()
        data = await _service(plugin).resume_task(task_id)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_remove(request: web.Request, plugin: Any) -> web.Response:
    """移除任务。"""
    try:
        body = await request.json()
        task_id = str(body.get("task_id", "")).strip()
        data = await _service(plugin).remove_task(task_id)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_dismiss(request: web.Request, plugin: Any) -> web.Response:
    """清除已结束任务。"""
    try:
        body = await request.json()
        task_id = str(body.get("task_id", "")).strip()
        delete_files = bool(body.get("delete_files", False))
        data = await _service(plugin).dismiss_task(task_id, delete_files=delete_files)
        return _json_ok({"data": data})
    except Exception as exc:
        return _json_error_from_exception(exc)


async def handle_login_url(request: web.Request, plugin: Any) -> web.Response:
    """获取本地登录桥接地址。"""
    try:
        url = await _service(plugin).get_login_url()
        return _json_ok({"data": {"url": url}, "url": url})
    except LocalWebNotReadyError as exc:
        return _json_error(str(exc), 503, reason=exc.reason, diagnostics=exc.diagnostics)
    except Exception as exc:
        return _json_error_from_exception(exc, 500)


def setup_routes(app: web.Application, plugin: Any) -> None:
    """挂载天翼相关路由。"""
    def bind(handler):
        async def route(request):
            return await handler(request, plugin)
        return route

    # 本地网页与静态资源
    app.router.add_get("/tianyi/library", bind(handle_library_index))
    app.router.add_get("/tianyi/library/login-bridge", bind(handle_login_bridge_index))
    app.router.add_get("/tianyi/library/{path:.*}", bind(handle_library_static))

    # 业务 API
    app.router.add_get("/api/tianyi/state", bind(handle_state))
    app.router.add_post("/api/tianyi/debug/log", bind(handle_debug_log))
    app.router.add_post("/api/tianyi/keyboard/request", bind(handle_keyboard_request))
    app.router.add_get("/api/tianyi/login-url", bind(handle_login_url))
    app.router.add_get("/api/tianyi/login", bind(handle_login_redirect))
    app.router.add_post("/api/tianyi/login/check", bind(handle_login_check))
    app.router.add_post("/api/tianyi/login/manual", bind(handle_login_manual))
    app.router.add_post("/api/tianyi/login/clear", bind(handle_login_clear))

    app.router.add_post("/api/tianyi/login/capture/start", bind(handle_login_capture_start))
    app.router.add_get("/api/tianyi/login/capture/status", bind(handle_login_capture_status))
    app.router.add_post("/api/tianyi/login/capture/stop", bind(handle_login_capture_stop))
    app.router.add_post("/api/tianyi/login/qr/start", bind(handle_login_qr_start))
    app.router.add_get("/api/tianyi/login/qr/status", bind(handle_login_qr_status))
    app.router.add_post("/api/tianyi/login/qr/stop", bind(handle_login_qr_stop))
    app.router.add_get("/api/tianyi/login/qr/image", bind(handle_login_qr_image))

    app.router.add_get("/api/tianyi/catalog", bind(handle_catalog))
    app.router.add_get("/api/tianyi/emulator/switch/catalog", bind(handle_switch_catalog))
    app.router.add_get("/api/tianyi/emulator/switch/status", bind(handle_switch_emulator_status))
    app.router.add_get("/api/tianyi/emulator/gba/catalog", bind(handle_gba_catalog))
    app.router.add_get("/api/tianyi/emulator/nds/catalog", bind(handle_nds_catalog))
    app.router.add_get("/api/tianyi/emulator/fc/catalog", bind(handle_fc_catalog))
    app.router.add_get("/api/tianyi/emulator/ps1/catalog", bind(handle_ps1_catalog))
    app.router.add_get("/api/tianyi/emulator/ps2/catalog", bind(handle_ps2_catalog))
    app.router.add_get("/api/tianyi/emulator/ps3/catalog", bind(handle_ps3_catalog))
    app.router.add_get("/api/tianyi/emulator/psp/catalog", bind(handle_psp_catalog))
    app.router.add_get("/api/tianyi/emulator/switch/cover-image", bind(handle_switch_cover_image))
    app.router.add_get("/api/tianyi/emulator/ps1/cover-image", bind(handle_ps1_cover_image))
    app.router.add_get("/api/tianyi/emulator/ps2/cover-image", bind(handle_ps2_cover_image))
    app.router.add_get("/api/tianyi/emulator/ps3/cover-image", bind(handle_ps3_cover_image))
    app.router.add_get("/api/tianyi/emulator/psp/cover-image", bind(handle_psp_cover_image))
    app.router.add_get("/api/tianyi/emulator/3ds/cover-image", bind(handle_3ds_cover_image))
    app.router.add_get("/api/tianyi/emulator/gba/cover-image", bind(handle_gba_cover_image))
    app.router.add_get("/api/tianyi/emulator/nds/cover-image", bind(handle_nds_cover_image))
    app.router.add_get("/api/tianyi/emulator/fc/cover-image", bind(handle_fc_cover_image))
    app.router.add_get("/api/tianyi/emulator/md/cover-image", bind(handle_md_cover_image))
    app.router.add_get("/api/tianyi/emulator/arcade/cover-image", bind(handle_arcade_cover_image))
    app.router.add_get("/api/tianyi/emulator/manager-cover-image", bind(handle_managed_emulator_cover_image))
    app.router.add_get("/api/tianyi/catalog/cover", bind(handle_catalog_cover))
    app.router.add_get("/api/tianyi/steam/grid-image", bind(handle_steam_grid_image))
    app.router.add_get("/api/tianyi/settings", bind(handle_settings_get))
    app.router.add_post("/api/tianyi/settings", bind(handle_settings_set))
    app.router.add_post("/api/tianyi/cloud-save/upload/start", bind(handle_cloud_save_upload_start))
    app.router.add_get("/api/tianyi/cloud-save/upload/status", bind(handle_cloud_save_upload_status))
    app.router.add_get("/api/tianyi/cloud-save/restore/list", bind(handle_cloud_save_restore_list))
    app.router.add_post("/api/tianyi/cloud-save/restore/entries", bind(handle_cloud_save_restore_entries))
    app.router.add_post("/api/tianyi/cloud-save/restore/plan", bind(handle_cloud_save_restore_plan))
    app.router.add_post("/api/tianyi/cloud-save/restore/apply", bind(handle_cloud_save_restore_apply))
    app.router.add_get("/api/tianyi/cloud-save/restore/status", bind(handle_cloud_save_restore_status))
    app.router.add_get("/api/tianyi/cloud-save/local-import/list", bind(handle_local_save_import_candidates))
    app.router.add_post("/api/tianyi/cloud-save/local-import/plan", bind(handle_local_save_import_plan))
    app.router.add_post("/api/tianyi/cloud-save/local-import/apply", bind(handle_local_save_import_apply))

    app.router.add_post("/api/tianyi/install/prepare", bind(handle_prepare_install))
    app.router.add_post("/api/tianyi/install/start", bind(handle_start_install))
    app.router.add_post("/api/tianyi/download/create", bind(handle_create_download))
    app.router.add_get("/api/tianyi/download/tasks", bind(handle_tasks))
    app.router.add_post("/api/tianyi/download/pause", bind(handle_pause))
    app.router.add_post("/api/tianyi/download/resume", bind(handle_resume))
    app.router.add_post("/api/tianyi/download/remove", bind(handle_remove))
    app.router.add_post("/api/tianyi/download/dismiss", bind(handle_dismiss))
