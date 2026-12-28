# quark_client.py - 夸克网盘登录态校验辅助
#
# 当前阶段只实现 Cookie 校验与账号信息读取，
# 后续分享解析/下载能力再继续扩展到同一 provider 模块。

from __future__ import annotations

import re
from typing import Any, Dict, Optional, Tuple

import aiohttp


class QuarkApiError(RuntimeError):
    """夸克网盘相关异常。"""

    def __init__(self, message: str, *, diagnostics: Optional[Dict[str, Any]] = None):
        super().__init__(message)
        self.diagnostics = diagnostics or {}


_ACCOUNT_INFO_URL = "https://pan.quark.cn/account/info"
_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) quark-cloud-drive/2.5.20 Chrome/100.0.4896.160 "
    "Electron/18.3.5.4-b478491100 Safari/537.36 Channel/pckk_other_ch"
)


def sanitize_quark_cookie(raw: str) -> str:
    """归一化用户粘贴的 Cookie 文本。"""
    text = str(raw or "").strip()
    if not text:
        return ""
    text = re.sub(r"(?i)^\s*cookie\s*:\s*", "", text).strip()
    text = text.replace("\r", ";").replace("\n", ";")
    parts = []
    seen = set()
    for part in text.split(";"):
        piece = str(part or "").strip()
        if not piece or "=" not in piece:
            continue
        name, value = piece.split("=", 1)
        name = name.strip()
        value = value.strip()
        if not name:
            continue
        key = name.lower()
        if key in seen:
            continue
        seen.add(key)
        parts.append(f"{name}={value}")
    return "; ".join(parts)


def _parse_cookie_dict(cookie: str) -> Dict[str, str]:
    result: Dict[str, str] = {}
    for part in str(cookie or "").split(";"):
        piece = str(part or "").strip()
        if not piece or "=" not in piece:
            continue
        name, value = piece.split("=", 1)
        name = name.strip()
        value = value.strip()
        if not name:
            continue
        result[name] = value
    return result


async def fetch_quark_account_info(cookie: str) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """读取夸克网页账号信息。"""
    normalized_cookie = sanitize_quark_cookie(cookie)
    if not normalized_cookie:
        raise QuarkApiError("夸克 Cookie 为空", diagnostics={"stage": "login"})

    headers = {
        "Accept": "application/json, text/plain, */*",
        "Origin": "https://pan.quark.cn",
        "Referer": "https://pan.quark.cn/",
        "User-Agent": _UA,
        "Cookie": normalized_cookie,
    }
    params = {"fr": "pc", "platform": "pc"}
    timeout = aiohttp.ClientTimeout(total=20, connect=10)

    async with aiohttp.ClientSession(timeout=timeout, cookie_jar=aiohttp.DummyCookieJar()) as session:
        async with session.get(_ACCOUNT_INFO_URL, params=params, headers=headers) as response:
            status = int(response.status or 0)
            text = await response.text()
            diagnostics: Dict[str, Any] = {
                "stage": "login",
                "status": status,
                "body_head": text[:240],
            }
            if status < 200 or status >= 300:
                raise QuarkApiError("夸克账号信息请求失败", diagnostics=diagnostics)
            try:
                payload = await response.json(content_type=None)
            except Exception as exc:
                diagnostics["json_error"] = str(exc)
                raise QuarkApiError("夸克账号信息解析失败", diagnostics=diagnostics) from exc
            if not isinstance(payload, dict):
                diagnostics["payload_type"] = type(payload).__name__
                raise QuarkApiError("夸克账号信息格式异常", diagnostics=diagnostics)
            return payload, diagnostics


async def validate_quark_cookie(cookie: str) -> Tuple[str, str, Dict[str, Any]]:
    """校验夸克 Cookie，并返回规范化 Cookie 与账号名。"""
    normalized_cookie = sanitize_quark_cookie(cookie)
    payload, diagnostics = await fetch_quark_account_info(normalized_cookie)
    data = payload.get("data") if isinstance(payload, dict) else None
    if not isinstance(data, dict) or not data:
        raise QuarkApiError("夸克 Cookie 无效或已过期，请重新登录", diagnostics=diagnostics)

    nickname = str(data.get("nickname", "") or "").strip()
    mobile = str(data.get("mobile", "") or "").strip()
    uid = str(data.get("uid", "") or "").strip()
    account = nickname or mobile or uid
    if not account:
        account = str(_parse_cookie_dict(normalized_cookie).get("__uid", "") or "").strip()
    if not account:
        account = "夸克账号"
    return normalized_cookie, account, diagnostics
