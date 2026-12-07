"""Публичное API калькулятора: конфиг, пересчёт, заявка с КП, события воронки, сумма прописью."""
from __future__ import annotations

import re
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..db import get_session
from ..engine.compute import compute
from ..engine.expr import ExprError, round_half_up
from ..models import Calculator, Event, Lead, utcnow
from ..services import calculators as calc_svc
from ..services import quotes
from ..services.settings_store import get_setting
from ..services.words import rubles_in_words
from .deps import client_ip

router = APIRouter(tags=["public"])

CONTACT_METHODS = ("phone", "telegram", "whatsapp", "email")
EVENT_KINDS = ("view", "step", "result", "form", "lead")
_hits: dict[str, deque] = defaultdict(deque)


def _rate_limit(key: str, limit: int, window: float = 60.0) -> None:
    now = time.monotonic()
    q = _hits[key]
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(429, "Слишком много заявок, попробуйте через минуту")
    q.append(now)


async def _calc(s: AsyncSession, slug: str) -> Calculator:
    calc = await calc_svc.by_slug(s, slug)
    if not calc:
        raise HTTPException(404, "Калькулятор не найден")
    return calc


@router.get("/api/health", include_in_schema=False)
async def health():
    return {"ok": True}


@router.get("/api/v1/calculators")
async def list_public(s: AsyncSession = Depends(get_session)):
    rows = (await s.execute(select(Calculator).where(Calculator.is_active.is_(True))
                            .order_by(Calculator.id))).scalars().all()
    return [{"slug": c.slug, "title": c.title, "subtitle": c.config.get("subtitle", ""),
             "kind": c.config.get("kind", "wizard"), "accent": (c.config.get("theme") or {}).get("accent")}
            for c in rows]


@router.get("/api/v1/calculators/{slug}")
async def get_public(slug: str, s: AsyncSession = Depends(get_session)):
    calc = await _calc(s, slug)
    cfg = calc_svc.public_config(calc)
    company = await get_setting(s, "company")
    cfg["privacy_url"] = company.get("privacy_url", "")
    return cfg


class CalcIn(BaseModel):
    inputs: dict = Field(default_factory=dict)


@router.post("/api/v1/calculators/{slug}/calculate")
async def calculate(slug: str, body: CalcIn, s: AsyncSession = Depends(get_session)):
    calc = await _calc(s, slug)
    try:
        return compute(calc.config, body.inputs)
    except ExprError as e:
        raise HTTPException(500, f"Ошибка в формулах калькулятора: {e}") from None


class LeadIn(BaseModel):
    inputs: dict = Field(default_factory=dict)
    name: str = Field(min_length=2, max_length=120)
    contact: str = Field(min_length=3, max_length=160)
    contact_method: str = "phone"
    comment: str = Field("", max_length=1000)
    consent: bool = False
    session_id: str = Field("", max_length=64)
    source_url: str = Field("", max_length=500)
    utm: dict = Field(default_factory=dict)
    website: str = ""  # ловушка для ботов: люди это поле не видят


def _check_contact(method: str, contact: str) -> str:
    c = contact.strip()
    digits = re.sub(r"\D", "", c)
    if method in ("phone", "whatsapp"):
        if not 10 <= len(digits) <= 15:
            raise HTTPException(422, "Проверьте номер телефона")
    elif method == "email":
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]{2,}", c):
            raise HTTPException(422, "Проверьте e-mail")
    elif method == "telegram":
        ok = re.fullmatch(r"@?[A-Za-z0-9_]{4,32}", c) or "t.me/" in c or 10 <= len(digits) <= 15
        if not ok:
            raise HTTPException(422, "Укажите @username или телефон в Telegram")
        if re.fullmatch(r"[A-Za-z0-9_]{4,32}", c):
            c = "@" + c
    return c


@router.post("/api/v1/calculators/{slug}/leads")
async def create_lead(slug: str, body: LeadIn, request: Request, s: AsyncSession = Depends(get_session)):
    calc = await _calc(s, slug)
    if not (calc.config.get("quote") or {}).get("enabled", True):
        raise HTTPException(400, "Для этого калькулятора КП не формируется")
    if body.website:
        raise HTTPException(400, "Заявка отклонена")
    if not body.consent:
        raise HTTPException(422, "Нужно согласие на обработку персональных данных")
    if body.contact_method not in CONTACT_METHODS:
        raise HTTPException(422, "Неизвестный способ связи")
    contact = _check_contact(body.contact_method, body.contact)
    ip = client_ip(request)
    _rate_limit(f"lead:{ip}", settings.leads_per_minute)
    try:
        lead = await quotes.create_lead(
            s, calc, inputs=body.inputs, name=body.name, contact=contact, contact_method=body.contact_method,
            comment=body.comment, session_id=body.session_id,
            source_url=body.source_url or request.headers.get("referer", ""),
            utm={k: str(v)[:100] for k, v in list(body.utm.items())[:8]}, ip=ip)
    except ExprError as e:
        raise HTTPException(500, f"Ошибка в формулах калькулятора: {e}") from None
    if body.session_id:
        s.add(Event(calculator_id=calc.id, session_id=body.session_id, kind="lead", step=0))
    await s.commit()
    quotes.ensure_pdf(lead)
    quotes.notify_in_background(lead.id)
    return {"id": lead.id, "number": lead.number, "total": lead.total, "pdf_url": quotes.pdf_url(lead),
            "pdf_path": f"/q/{lead.pdf_token}.pdf", "expires_at": lead.expires_at.isoformat() + "Z",
            "result": {k: v for k, v in lead.result.items() if k != "meta"}}


class EventIn(BaseModel):
    calculator: str = Field(max_length=64)
    session_id: str = Field(min_length=6, max_length=64)
    kind: str
    step: int = Field(0, ge=0, le=50)


class EventsIn(BaseModel):
    events: list[EventIn] = Field(max_length=50)


@router.post("/api/v1/events", status_code=204)
async def track(body: EventsIn, request: Request, s: AsyncSession = Depends(get_session)):
    _rate_limit(f"ev:{client_ip(request)}", 300)
    slugs = {e.calculator for e in body.events}
    ids = dict((await s.execute(select(Calculator.slug, Calculator.id).where(Calculator.slug.in_(slugs)))).all())
    for e in body.events:
        if e.kind in EVENT_KINDS and e.kind != "lead" and e.calculator in ids:
            s.add(Event(calculator_id=ids[e.calculator], session_id=e.session_id, kind=e.kind, step=e.step))


@router.get("/api/v1/words")
async def words(amount: float):
    if abs(amount) >= 1e15:
        raise HTTPException(422, "Слишком большая сумма")
    return {"amount": amount, "text": rubles_in_words(amount)}


@router.get("/api/v1/vat")
async def vat(amount: float, rate: float = 22, mode: str = "extract"):
    """НДС одной строкой для интеграций: mode=extract (выделить) или add (начислить)."""
    if rate not in (0, 5, 7, 10, 20, 22):
        raise HTTPException(422, "Ставка: 22, 10, 7, 5, 20 или 0")
    if mode == "add":
        vat_sum = round_half_up(amount * rate / 100, 2)
        net, gross = amount, round_half_up(amount + vat_sum, 2)
    elif mode == "extract":
        vat_sum = round_half_up(amount * rate / (100 + rate), 2)
        net, gross = round_half_up(amount - vat_sum, 2), amount
    else:
        raise HTTPException(422, "mode: extract или add")
    return {"rate": rate, "mode": mode, "net": net, "vat": vat_sum, "gross": gross,
            "net_words": rubles_in_words(net), "vat_words": rubles_in_words(vat_sum),
            "gross_words": rubles_in_words(gross)}


EXPIRED_HTML = """<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Срок действия КП истёк</title>
<style>body{{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:grid;place-items:center;
min-height:100vh;margin:0}}.c{{background:#fff;border:1px solid #e2e8f0;border-radius:20px;padding:36px;max-width:420px;
text-align:center}}a{{display:inline-block;margin-top:18px;background:#0f172a;color:#fff;padding:12px 20px;
border-radius:12px;text-decoration:none}}p{{color:#64748b}}</style></head><body><div class="c">
<h2>Срок действия предложения истёк</h2><p>Цены могли измениться. Пересчитайте стоимость онлайн и получите
новое коммерческое предложение за минуту.</p><a href="{url}">Открыть калькулятор</a></div></body></html>"""


@router.get("/q/{token}.pdf", include_in_schema=False)
async def quote_pdf(token: str, s: AsyncSession = Depends(get_session)):
    lead = await s.scalar(select(Lead).where(Lead.pdf_token == token))
    if not lead:
        raise HTTPException(404, "КП не найдено")
    if lead.expires_at < utcnow():
        slug = lead.result.get("meta", {}).get("slug", "")
        return HTMLResponse(EXPIRED_HTML.format(url=quotes.online_url(slug, lead.inputs)), status_code=410)
    p = quotes.ensure_pdf(lead)
    return FileResponse(p, media_type="application/pdf", filename=f"KP-{lead.id:05d}.pdf",
                        content_disposition_type="inline", headers={"Cache-Control": "private, max-age=300"})
