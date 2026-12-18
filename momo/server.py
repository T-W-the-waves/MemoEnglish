"""FastAPI 本地服务：JSON API + 静态前端，仅监听 127.0.0.1。

启动：python MomoEnglish.py
接口文档（FastAPI 自带 Swagger）：http://127.0.0.1:8765/api/docs
"""
from __future__ import annotations

import os
import socket
import sys
import threading
import webbrowser
from contextlib import asynccontextmanager
from typing import Any, List, Optional

import uvicorn
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import __version__, config, db, service
from .maimemo import MomoError


# ------------------------------------------------------------------ 请求模型
class PlanRequest(BaseModel):
    mode: str = Field(default="dictation", description="dictation / context / quiz / sticky")
    size: int = Field(default=10, description="本组题量，服务端会裁剪到合理范围")


class AnswerItem(BaseModel):
    voc_id: str = ""
    spelling: str = ""
    correct: bool = False
    error_type: str = ""
    question_type: str = ""
    elapsed_ms: int = 0


class FinishRequest(BaseModel):
    mode: str = ""
    action: str = "none"
    duration_ms: int = 0
    total: int = 0
    answers: List[AnswerItem] = Field(default_factory=list)


class ForecastRequest(BaseModel):
    force: bool = True


class SkipWriteRequest(BaseModel):
    spelling: str = ""
    voc_id: str = ""
    action: str = "add"  # add / remove


# ------------------------------------------------------------------ 应用
@asynccontextmanager
async def lifespan(_: FastAPI):
    db.ensure_schema()
    yield


app = FastAPI(
    title="MomoEnglish 默写台 API",
    description="墨墨开放 API 之上的输出训练层：今日队列、四种题型组题、结果记录与错词提前复习。",
    version=__version__,
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)


def ok(data: Any) -> JSONResponse:
    return JSONResponse({"ok": True, "data": data})


def fail(message: str, status_code: int) -> JSONResponse:
    return JSONResponse({"ok": False, "error": message}, status_code=status_code)


# ------------------------------------------------------------------ 异常处理（统一为 {ok:false,error}）
@app.exception_handler(MomoError)
async def _handle_momo(_: Request, exc: MomoError) -> JSONResponse:
    return fail(exc.message, 502)


@app.exception_handler(RequestValidationError)
async def _handle_validation(_: Request, exc: RequestValidationError) -> JSONResponse:
    parts = []
    for err in (exc.errors() or [])[:3]:
        loc = ".".join(str(x) for x in (err.get("loc") or []) if x != "body")
        parts.append(f"{loc or 'body'}: {err.get('msg')}")
    return fail("请求参数不合法：" + ("; ".join(parts) or "未知字段错误"), 400)


@app.exception_handler(ValueError)
async def _handle_value(_: Request, exc: ValueError) -> JSONResponse:
    return fail(str(exc) or "请求不合法", 400)


@app.exception_handler(RuntimeError)
async def _handle_runtime(_: Request, exc: RuntimeError) -> JSONResponse:
    return fail(str(exc) or "服务暂时不可用", 400)


@app.exception_handler(Exception)
async def _handle_any(_: Request, exc: Exception) -> JSONResponse:
    return fail(f"服务器内部错误：{type(exc).__name__}: {exc}", 500)


# ------------------------------------------------------------------ 接口
@app.get("/api/ping", summary="健康检查")
def ping() -> JSONResponse:
    return ok({"version": __version__})


@app.get("/api/overview", summary="总览：今日队列摘要、词池统计、错词与配置状态")
def overview() -> JSONResponse:
    return ok(service.overview())


@app.post("/api/sync", summary="同步今日队列、待复习与顽固词（4 次墨墨 API 调用）")
def sync() -> JSONResponse:
    service.sync_today()
    today = service.today_summary(service.get_today())
    return ok({
        "date": today.get("date"),
        "fetched_at": today.get("fetched_at"),
        "progress": today.get("progress"),
        "initialized": today.get("initialized"),
        "note": today.get("note"),
        "count": today.get("count", 0),
        "weak": today.get("weak", 0),
        "done": today.get("done", 0),
        "pool": len(service._pool_raw()),
    })


@app.post("/api/plan", summary="按模式出题：dictation / context / quiz / sticky")
def plan(payload: PlanRequest) -> JSONResponse:
    return ok(service.plan(payload.mode, payload.size))


@app.post("/api/finish", summary="保存本组作答记录；action=advance 时把错词提前回墨墨")
def finish(payload: FinishRequest) -> JSONResponse:
    return ok(service.finish_session(payload.model_dump()))


@app.get("/api/forecast", summary="未来 7 天复习量预测")
def forecast(force: bool = False) -> JSONResponse:
    return ok(service.forecast(force=force))


@app.post("/api/forecast", summary="未来 7 天复习量预测（强制刷新）")
def forecast_post(payload: ForecastRequest) -> JSONResponse:
    return ok(service.forecast(force=payload.force))


@app.get("/api/stats", summary="本地训练统计")
def stats() -> JSONResponse:
    return ok(db.stats_summary())


@app.get("/api/skip-write", summary="免默写词列表")
def skip_write_list() -> JSONResponse:
    return ok(list(db.skip_write_map().values()))


@app.post("/api/skip-write", summary="标记或取消「免默写」")
def skip_write(payload: SkipWriteRequest) -> JSONResponse:
    spelling = (payload.spelling or "").strip().lower()
    if not spelling:
        return fail("缺少单词", 400)
    if payload.action == "remove":
        removed = db.skip_write_remove(spelling)
        return ok({"spelling": spelling, "skipped": not removed, "removed": removed})
    db.skip_write_add(spelling, payload.voc_id)
    return ok({"spelling": spelling, "skipped": True, "removed": False})


# ------------------------------------------------------------------ 静态前端
@app.middleware("http")
async def no_cache_static(request: Request, call_next):
    response = await call_next(request)
    if not request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
def index() -> FileResponse:
    return FileResponse(str(config.WEB_DIR / "index.html"), media_type="text/html; charset=utf-8",
                        headers={"Cache-Control": "no-store"})


@app.get("/favicon.ico", include_in_schema=False)
def favicon() -> Response:
    return Response(status_code=204)


app.mount("/static", StaticFiles(directory=str(config.WEB_DIR)), name="static")


# ------------------------------------------------------------------ 启动入口
def _pick_port(host: str, start: int, tries: int = 20) -> int:
    for port in range(start, start + tries):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((host, port))
                return port
            except OSError:
                continue
    raise RuntimeError(f"找不到可用端口（{start}-{start + tries - 1} 都被占用）")


def main(argv: Optional[List[str]] = None) -> None:
    argv = list(sys.argv[1:] if argv is None else argv)
    no_browser = "--no-browser" in argv
    host = "127.0.0.1"
    start_port = 8765
    if "--port" in argv:
        try:
            start_port = int(argv[argv.index("--port") + 1])
        except (IndexError, ValueError):
            start_port = 8765
    try:
        db.ensure_schema()
    except Exception as exc:  # noqa: BLE001
        print("初始化本地数据库失败：", exc)
    port = _pick_port(host, start_port)
    url = f"http://{host}:{port}/"
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:  # noqa: BLE001
            pass
    print("")
    print("  MomoEnglish 默写台 已启动（FastAPI + uvicorn）")
    print(f"  界面地址：{url}")
    print(f"  接口文档：{url}api/docs")
    print("  按 Ctrl+C 停止服务")
    print("")
    if not no_browser and os.environ.get("MOMO_NO_BROWSER") != "1":
        threading.Timer(1.2, lambda: webbrowser.open(url)).start()
    try:
        uvicorn.run(app, host=host, port=port, log_level="warning", access_log=False)
    except KeyboardInterrupt:
        print("\n已停止。")
