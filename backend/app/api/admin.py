"""API админки: дашборд, редактор калькуляторов, заявки, воронка, настройки."""
from __future__ import annotations

import copy
import csv
import io
import secrets
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..db import get_session
from ..engine.compute import compute
from ..engine.expr import ExprError
from ..engine.validate import ConfigError, validate_config
from ..models import Calculator, CalculatorVersion, Lead, utcnow
from ..services import calculators as calc_svc
from ..services import notify, quotes, stats
from ..services.settings_store import get_setting, put_setting
from .deps import Admin, check_password, make_token

router = APIRouter(tags=["admin"])
STATUSES = {"new": "Новая", "work": "В работе", "won": "Сделка", "lost": "Отказ"}


class LoginIn(BaseModel):
    login: str
    password: str


@router.post("/api/auth/login")
async def login(body: LoginIn):
    if not check_password(body.login, body.password):
        raise HTTPException(401, "Неверный логин или пароль")
    return {"token": make_token(body.login), "login": body.login}


@router.get("/api/admin/me")
async def me(user: str = Admin):
    return {"login": user, "demo_password": settings.admin_password == "admin123",
            "public_url": settings.base_url, "quote_ttl_days": settings.quote_ttl_days}


@router.get("/api/admin/dashboard")
async def dashboard(days: int = Query(30, ge=1, le=365), s: AsyncSession = Depends(get_session), _: str = Admin):
    data = await stats.dashboard(s, days)
    recent = (await s.execute(select(Lead).order_by(Lead.id.desc()).limit(6))).scalars().all()
    titles = dict((await s.execute(select(Calculator.id, Calculator.title))).all())
    data["recent"] = [_lead_row(x, titles) for x in recent]
    return data


# ------------------------------------------------------------------ калькуляторы
def _calc_row(c: Calculator) -> dict:
    cfg = c.config
    return {"id": c.id, "slug": c.slug, "title": c.title, "subtitle": cfg.get("subtitle", ""),
            "kind": cfg.get("kind", "wizard"), "is_active": c.is_active, "version": c.version,
            "accent": (cfg.get("theme") or {}).get("accent"), "steps": len(cfg.get("steps", [])),
            "params": len(cfg.get("params", [])), "lines": len(cfg.get("lines", [])),
            "fields": sum(len(st.get("fields", [])) for st in cfg.get("steps", [])), "calc": len(cfg.get("calc", [])),
            "updated_at": c.updated_at.isoformat() + "Z", "is_demo": c.slug in calc_svc.DEMO_SLUGS}


@router.get("/api/admin/calculators")
async def calculators(s: AsyncSession = Depends(get_session), _: str = Admin):
    rows = (await s.execute(select(Calculator).order_by(Calculator.id))).scalars().all()
    return [_calc_row(c) for c in rows]


async def _get_calc(s: AsyncSession, cid: int) -> Calculator:
    c = await s.get(Calculator, cid)
    if not c:
        raise HTTPException(404, "Калькулятор не найден")
    return c


@router.get("/api/admin/calculators/{cid}")
async def calculator(cid: int, s: AsyncSession = Depends(get_session), _: str = Admin):
    c = await _get_calc(s, cid)
    return {**_calc_row(c), "config": c.config}


class CreateIn(BaseModel):
    from_slug: str = "metal"
    slug: str = Field(min_length=2, max_length=41)
    title: str = Field(min_length=2, max_length=200)


@router.post("/api/admin/calculators")
async def create_calculator(body: CreateIn, s: AsyncSession = Depends(get_session), user: str = Admin):
    src = await s.scalar(select(Calculator).where(Calculator.slug == body.from_slug))
    cfg = copy.deepcopy(src.config) if src else calc_svc.load_demo("metal")
    cfg["slug"], cfg["title"] = body.slug.strip().lower(), body.title.strip()
    if await s.scalar(select(Calculator.id).where(Calculator.slug == cfg["slug"])):
        raise HTTPException(409, "Такой адрес уже занят")
    try:
        c = await calc_svc.create(s, cfg, author=user, comment=f"Копия «{src.title if src else 'metal'}»")
    except ConfigError as e:
        raise HTTPException(422, {"message": "Конфиг с ошибками", "errors": e.errors}) from None
    return _calc_row(c)


class SaveIn(BaseModel):
    config: dict
    comment: str = ""


@router.put("/api/admin/calculators/{cid}")
async def save_calculator(cid: int, body: SaveIn, s: AsyncSession = Depends(get_session), user: str = Admin):
    c = await _get_calc(s, cid)
    slug = str(body.config.get("slug", ""))
    if slug != c.slug and await s.scalar(select(Calculator.id).where(Calculator.slug == slug)):
        raise HTTPException(409, "Такой адрес уже занят")
    try:
        await calc_svc.save(s, c, body.config, author=user, comment=body.comment)
    except ConfigError as e:
        raise HTTPException(422, {"message": "Конфиг с ошибками", "errors": e.errors}) from None
    return {**_calc_row(c), "config": c.config}


class ValidateIn(BaseModel):
    config: dict
    inputs: dict = Field(default_factory=dict)


@router.post("/api/admin/calculators/validate")
async def validate(body: ValidateIn, _: str = Admin):
    """Проверка без сохранения + пробный расчёт: редактор показывает ошибки и итог сразу."""
    errors = validate_config(body.config)
    result = None
    if not errors:
        try:
            result = compute(body.config, body.inputs)
        except ExprError as e:
            errors = [{"path": "test", "message": str(e)}]
    return {"ok": not errors, "errors": errors, "result": result}


class ActiveIn(BaseModel):
    is_active: bool


@router.patch("/api/admin/calculators/{cid}")
async def toggle(cid: int, body: ActiveIn, s: AsyncSession = Depends(get_session), _: str = Admin):
    c = await _get_calc(s, cid)
    c.is_active = body.is_active
    return _calc_row(c)


@router.delete("/api/admin/calculators/{cid}", status_code=204)
async def delete_calculator(cid: int, s: AsyncSession = Depends(get_session), _: str = Admin):
    c = await _get_calc(s, cid)
    await s.delete(c)


@router.get("/api/admin/calculators/{cid}/versions")
async def versions(cid: int, s: AsyncSession = Depends(get_session), _: str = Admin):
    rows = (await s.execute(select(CalculatorVersion).where(CalculatorVersion.calculator_id == cid)
                            .order_by(CalculatorVersion.id.desc()).limit(50))).scalars().all()
    return [{"id": v.id, "version": v.version, "comment": v.comment, "author": v.author,
             "created_at": v.created_at.isoformat() + "Z"} for v in rows]


@router.post("/api/admin/calculators/{cid}/versions/{vid}/restore")
async def restore(cid: int, vid: int, s: AsyncSession = Depends(get_session), user: str = Admin):
    c = await _get_calc(s, cid)
    v = await s.get(CalculatorVersion, vid)
    if not v or v.calculator_id != cid:
        raise HTTPException(404, "Версия не найдена")
    cfg = copy.deepcopy(v.config)
    cfg["slug"] = c.slug
    try:
        await calc_svc.save(s, c, cfg, author=user, comment=f"Откат к версии {v.version}")
    except ConfigError as e:
        raise HTTPException(422, {"message": "Версия не проходит проверку", "errors": e.errors}) from None
    return {**_calc_row(c), "config": c.config}


@router.post("/api/admin/calculators/{cid}/reset")
async def reset_to_demo(cid: int, s: AsyncSession = Depends(get_session), user: str = Admin):
    c = await _get_calc(s, cid)
    if c.slug not in calc_svc.DEMO_SLUGS:
        raise HTTPException(400, "Сбросить можно только демо-калькулятор")
    await calc_svc.save(s, c, calc_svc.load_demo(c.slug), author=user, comment="Сброс к демо-настройкам")
    return {**_calc_row(c), "config": c.config}


# ------------------------------------------------------------------ заявки
def _lead_row(x: Lead, titles: dict) -> dict:
    return {"id": x.id, "number": x.number, "calculator_id": x.calculator_id,
            "calculator": titles.get(x.calculator_id, ""), "name": x.name, "contact": x.contact,
            "contact_method": x.contact_method, "total": x.total, "status": x.status,
            "created_at": x.created_at.isoformat() + "Z", "expires_at": x.expires_at.isoformat() + "Z",
            "expired": x.expires_at < utcnow(), "comment": x.comment}


def _lead_filters(q, calculator_id, status, search):
    if calculator_id:
        q = q.where(Lead.calculator_id == calculator_id)
    if status:
        q = q.where(Lead.status == status)
    if search:
        like = f"%{search.strip()}%"
        q = q.where(or_(Lead.name.ilike(like), Lead.contact.ilike(like), Lead.comment.ilike(like)))
    return q


@router.get("/api/admin/leads")
async def leads(calculator_id: int | None = None, status: str | None = None, q: str = "",
                page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=100),
                s: AsyncSession = Depends(get_session), _: str = Admin):
    base = _lead_filters(select(Lead), calculator_id, status, q)
    total = await s.scalar(_lead_filters(select(func.count(Lead.id)), calculator_id, status, q))
    rows = (await s.execute(base.order_by(Lead.id.desc()).offset((page - 1) * size).limit(size))).scalars().all()
    titles = dict((await s.execute(select(Calculator.id, Calculator.title))).all())
    counts = dict((await s.execute(select(Lead.status, func.count(Lead.id)).group_by(Lead.status))).all())
    return {"items": [_lead_row(x, titles) for x in rows], "total": total or 0, "page": page, "size": size,
            "statuses": {k: counts.get(k, 0) for k in STATUSES}}


@router.get("/api/admin/leads.csv")
async def leads_csv(calculator_id: int | None = None, status: str | None = None, q: str = "",
                    s: AsyncSession = Depends(get_session), _: str = Admin):
    rows = (await s.execute(_lead_filters(select(Lead), calculator_id, status, q).order_by(Lead.id.desc()))
            ).scalars().all()
    titles = dict((await s.execute(select(Calculator.id, Calculator.title))).all())
    buf = io.StringIO()
    buf.write("\ufeff")
    w = csv.writer(buf, delimiter=";")
    w.writerow(["Номер", "Дата", "Калькулятор", "Имя", "Контакт", "Способ связи", "Сумма", "Статус",
                "Комментарий", "Ссылка на КП"])
    for x in rows:
        w.writerow([x.number, quotes.local_dt(x.created_at).strftime("%d.%m.%Y %H:%M"),
                    titles.get(x.calculator_id, ""), x.name, x.contact, x.contact_method,
                    f"{x.total:.0f}", STATUSES.get(x.status, x.status), x.comment, quotes.pdf_url(x)])
    data = buf.getvalue().encode("utf-8")
    return StreamingResponse(iter([data]), media_type="text/csv; charset=utf-8",
                             headers={"Content-Disposition": 'attachment; filename="leads.csv"'})


@router.get("/api/admin/leads/{lid}")
async def lead(lid: int, s: AsyncSession = Depends(get_session), _: str = Admin):
    x = await s.get(Lead, lid)
    if not x:
        raise HTTPException(404, "Заявка не найдена")
    titles = dict((await s.execute(select(Calculator.id, Calculator.title))).all())
    meta = x.result.get("meta", {})
    return {**_lead_row(x, titles), "manager_note": x.manager_note, "inputs": x.inputs,
            "result": {k: v for k, v in x.result.items() if k != "meta"}, "params": meta.get("params", []),
            "pdf_url": quotes.pdf_url(x), "online_url": quotes.online_url(meta.get("slug", ""), x.inputs),
            "source_url": x.source_url, "utm": x.utm, "config_version": x.config_version,
            "notified": x.notified}


class LeadPatch(BaseModel):
    status: str | None = None
    manager_note: str | None = Field(None, max_length=3000)


@router.patch("/api/admin/leads/{lid}")
async def patch_lead(lid: int, body: LeadPatch, s: AsyncSession = Depends(get_session), _: str = Admin):
    x = await s.get(Lead, lid)
    if not x:
        raise HTTPException(404, "Заявка не найдена")
    if body.status is not None:
        if body.status not in STATUSES:
            raise HTTPException(422, "Неизвестный статус")
        x.status = body.status
    if body.manager_note is not None:
        x.manager_note = body.manager_note
    return {"ok": True, "status": x.status}


@router.get("/api/admin/leads/{lid}/pdf")
async def lead_pdf(lid: int, s: AsyncSession = Depends(get_session), _: str = Admin):
    """Менеджер может открыть КП и после истечения срока ссылки для клиента."""
    x = await s.get(Lead, lid)
    if not x:
        raise HTTPException(404, "Заявка не найдена")
    data = quotes.render_pdf(x)
    return StreamingResponse(iter([data]), media_type="application/pdf",
                             headers={"Content-Disposition": f'inline; filename="KP-{x.id:05d}.pdf"'})


# ------------------------------------------------------------------ воронка
@router.get("/api/admin/funnel")
async def funnel(calculator_id: int | None = None, days: int = Query(30, ge=1, le=365),
                 s: AsyncSession = Depends(get_session), _: str = Admin):
    calcs = (await s.execute(select(Calculator).order_by(Calculator.id))).scalars().all()
    if not calcs:
        return {"items": [], "calculators": []}
    selected = [c for c in calcs if c.id == calculator_id] or calcs[:1]
    return {"calculators": [{"id": c.id, "title": c.title} for c in calcs],
            **await stats.funnel(s, selected[0], days)}


# ------------------------------------------------------------------ настройки
def _mask(t: str) -> str:
    return (t[:6] + "…" + t[-4:]) if t and len(t) > 12 else ("" if not t else "…")


@router.get("/api/admin/settings")
async def get_settings(s: AsyncSession = Depends(get_session), _: str = Admin):
    n = await get_setting(s, "notify")
    return {"company": await get_setting(s, "company"),
            "notify": {**n, "tg_bot_token": _mask(n.get("tg_bot_token", "")),
                       "has_token": bool(n.get("tg_bot_token"))},
            "embed": {"public_url": settings.base_url, "quote_ttl_days": settings.quote_ttl_days}}


class SettingsIn(BaseModel):
    company: dict | None = None
    notify: dict | None = None


@router.put("/api/admin/settings")
async def put_settings(body: SettingsIn, s: AsyncSession = Depends(get_session), _: str = Admin):
    if body.company is not None:
        body.company.pop("logo", None)
        await put_setting(s, "company", body.company)
    if body.notify is not None:
        n = dict(body.notify)
        if "…" in str(n.get("tg_bot_token", "")):
            n.pop("tg_bot_token")  # маска не перезаписывает настоящий токен
        await put_setting(s, "notify", n)
    return await get_settings(s, _)


@router.post("/api/admin/settings/logo")
async def upload_logo(file: UploadFile = File(...), s: AsyncSession = Depends(get_session), _: str = Admin):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in (".png", ".jpg", ".jpeg"):
        raise HTTPException(422, "Логотип: PNG или JPG")
    data = await file.read()
    if len(data) > 2 * 1024 * 1024:
        raise HTTPException(422, "Файл больше 2 МБ")
    try:
        from PIL import Image

        Image.open(io.BytesIO(data)).verify()
    except Exception:  # noqa: BLE001
        raise HTTPException(422, "Не удалось прочитать изображение") from None
    settings.media_dir.mkdir(parents=True, exist_ok=True)
    name = f"logo-{secrets.token_hex(4)}{ext}"
    (settings.media_dir / name).write_bytes(data)
    await put_setting(s, "company", {"logo": name})
    return {"logo": name}


@router.delete("/api/admin/settings/logo")
async def delete_logo(s: AsyncSession = Depends(get_session), _: str = Admin):
    await put_setting(s, "company", {"logo": ""})
    return {"logo": ""}


@router.get("/api/admin/media/{name}", include_in_schema=False)
async def media(name: str, _: str = Admin):
    p = settings.media_dir / Path(name).name
    if not p.is_file():
        raise HTTPException(404)
    return FileResponse(p)


@router.post("/api/admin/settings/test-telegram")
async def test_telegram(s: AsyncSession = Depends(get_session), _: str = Admin):
    n = await get_setting(s, "notify")
    if not n.get("tg_bot_token") or not n.get("tg_chat_id"):
        raise HTTPException(422, "Укажите токен бота и chat_id")
    ok = await notify.send_telegram(n["tg_bot_token"], str(n["tg_chat_id"]),
                                    "<b>CalcPro</b>: уведомления о заявках подключены.")
    if not ok:
        raise HTTPException(502, "Telegram не принял сообщение: проверьте токен и chat_id, напишите боту /start")
    return {"ok": True}


@router.post("/api/admin/demo/reset")
async def demo_reset(_: str = Admin):
    from ..seed import reset_demo

    await reset_demo()
    return {"ok": True}
