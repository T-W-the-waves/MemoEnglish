"""墨墨开放 API 客户端：requests 会话、统一信封解包、错误归一化、滑动窗口限流。

限流规则：10 秒 20 次、60 秒 40 次、5 小时 2000 次（背单词）。
"""
from __future__ import annotations

import threading
import time
from collections import deque

import requests

from . import config

WINDOWS = ((10.0, 19), (60.0, 38), (18000.0, 1990))


class MomoError(Exception):
    """对外可直接展示给用户的错误（不含凭证等敏感信息）。"""

    def __init__(self, message: str, status: int | None = None, code: str = ""):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code


class MomoClient:
    def __init__(self, memo_cfg: dict):
        self.base = memo_cfg["base_url"]
        self.token = ""
        auth = memo_cfg["headers"].get("Authorization", "")
        if auth.lower().startswith("bearer "):
            self.token = auth[7:].strip()
        self.session = requests.Session()
        self.session.headers.update({
            "Accept": "application/json",
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.token}",
            "User-Agent": "MomoEnglish/0.2 (personal study tool)",
        })
        self._calls: deque[float] = deque()
        self._lock = threading.Lock()

    def _throttle(self) -> None:
        while True:
            with self._lock:
                now = time.time()
                while self._calls and now - self._calls[0] > WINDOWS[-1][0]:
                    self._calls.popleft()
                wait = 0.0
                for window, limit in WINDOWS:
                    hits = sum(1 for t in self._calls if now - t <= window)
                    if hits >= limit:
                        oldest = next(t for t in self._calls if now - t <= window)
                        wait = max(wait, window - (now - oldest) + 0.05)
                if wait <= 0.0:
                    self._calls.append(now)
                    return
            time.sleep(min(wait, 2.0))

    @staticmethod
    def _friendly(status: int, detail: str) -> str:
        text = (detail or "").strip().replace("\n", " ")
        if status in (401, 403):
            return "墨墨凭证无效或没有权限（401/403），请检查 memo.json 中的 Authorization"
        if status == 429:
            return "请求过于频繁，被墨墨限流了，稍等几十秒再试"
        if status >= 500:
            return f"墨墨服务器暂时不可用（{status}），稍后再试"
        return f"墨墨接口返回错误（{status}）：{text[:160]}" if text else f"墨墨接口返回错误（{status}）"

    def request(self, method: str, path: str, params: dict | None = None, body: dict | None = None,
                timeout: float = 25.0, retries: int = 1):
        url = self.base + path
        last_err: MomoError | None = None
        for attempt in range(retries + 1):
            self._throttle()
            try:
                resp = self.session.request(
                    method.upper(), url, params=params,
                    json=body if body is not None else None,
                    timeout=timeout,
                )
            except requests.RequestException as exc:
                last_err = MomoError(f"连接墨墨接口失败，请检查网络：{type(exc).__name__}")
                if attempt < retries:
                    time.sleep(1.2 * (attempt + 1))
                    continue
                raise last_err

            if resp.status_code >= 400:
                last_err = MomoError(self._friendly(resp.status_code, resp.text[:300]), status=resp.status_code)
                if resp.status_code in (429, 500, 502, 503, 504) and attempt < retries:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                raise last_err

            try:
                payload = resp.json() if resp.text else {}
            except ValueError:
                raise MomoError("墨墨接口返回了无法解析的内容", status=502)

            if isinstance(payload, dict) and payload.get("success") is False:
                errors = payload.get("errors") or []
                msg = "; ".join(str(e) for e in errors[:2]) if isinstance(errors, list) else str(errors)
                raise MomoError(f"墨墨接口拒绝了请求：{msg[:160]}", status=400)
            if isinstance(payload, dict) and "data" in payload:
                return payload.get("data") or {}
            return payload
        raise last_err or MomoError("请求失败")

    def post(self, path: str, body: dict | None = None, **kw):
        return self.request("POST", path, body=body or {}, **kw)

    def get(self, path: str, **kw):
        return self.request("GET", path, **kw)


_client: MomoClient | None = None
_client_lock = threading.Lock()


def get_client() -> MomoClient:
    global _client
    with _client_lock:
        if _client is None:
            _client = MomoClient(config.load_memo_config())
        return _client
