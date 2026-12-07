"""Точка входа: API, публичный калькулятор, виджет для сайтов и собранная админка в одном процессе."""
from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select

from .api import admin, public
from .config import APP_DIR, settings
from .db import init_db, session_scope
from .models import Calculator
from .services import quotes

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("calcpro")
# fpdf2 подмножит шрифты через fontTools и пишет в лог каждую операцию
for noisy in ("fontTools", "fpdf"):
    logging.getLogger(noisy).setLevel(logging.WARNING)
WEB_DIR = APP_DIR / "web"


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.quotes_dir.mkdir(parents=True, exist_ok=True)
    settings.media_dir.mkdir(parents=True, exist_ok=True)
    await init_db()
    if settings.seed_demo:
        async with session_scope() as s:
            empty = not await s.scalar(select(func.count(Calculator.id)))
        if empty:
            from .seed import seed

            log.info("Пустая база: загружаю демо-калькуляторы и заявки…")
            await seed()
    if settings.admin_password == "admin123":
        log.warning("Стандартный пароль админки! Смените ADMIN_PASSWORD в .env перед публикацией")
    tasks: list[asyncio.Task] = []
    if settings.background_tasks:
        tasks.append(asyncio.create_task(quotes.cleanup_loop()))
    log.info("CalcPro: http://localhost:%s  админка: /admin (логин %s)", settings.port, settings.admin_login)
    yield
    for t in tasks:
        t.cancel()


app = FastAPI(title="CalcPro API", version="1.0.0", lifespan=lifespan,
              description="Калькулятор стоимости с КП в PDF. Публичное API: /api/v1, админка: /api/admin "
                          "(POST /api/auth/login → Bearer-токен).")

app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
                   allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

for r in (public.router, admin.router):
    app.include_router(r)

if (WEB_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=WEB_DIR / "assets"), name="assets")


@app.middleware("http")
async def frame_headers(request: Request, call_next):
    resp = await call_next(request)
    path = request.url.path
    if path.startswith("/admin"):
        resp.headers["X-Frame-Options"] = "SAMEORIGIN"
    elif path.startswith(("/embed", "/c/")):
        # калькулятор встраивается во фрейм на сайтах клиента
        resp.headers["Content-Security-Policy"] = f"frame-ancestors {settings.frame_ancestors}"
    if path == "/widget.js":
        resp.headers["Access-Control-Allow-Origin"] = "*"
        resp.headers["Cache-Control"] = "public, max-age=600"
    return resp


@app.get("/{path:path}", include_in_schema=False)
async def spa(path: str, request: Request):
    if path.startswith(("api/", "q/", "assets/")):
        return JSONResponse({"detail": "Not Found"}, status_code=404)
    f = WEB_DIR / path
    if path and f.is_file() and WEB_DIR in f.resolve().parents:
        return FileResponse(f)
    index = WEB_DIR / "index.html"
    if index.exists():
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
    return JSONResponse({"detail": "Фронтенд не собран: запустите scripts/run.sh --build"}, status_code=503)
