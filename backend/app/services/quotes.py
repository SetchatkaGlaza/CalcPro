"""Заявки и КП: пересчёт на сервере, сохранение, PDF с ограниченным сроком жизни, уведомления."""
from __future__ import annotations

import asyncio
import base64
import json
import logging
import secrets
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..db import session_scope
from ..engine.compute import compute, describe_inputs
from ..models import Calculator, Lead, utcnow
from . import notify
from .pdf import build_quote_pdf
from .settings_store import company_for, get_setting

log = logging.getLogger("calcpro.quotes")
_bg: set[asyncio.Task] = set()


def encode_inputs(inputs: dict) -> str:
    raw = json.dumps(inputs, ensure_ascii=False, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def decode_inputs(s: str) -> dict:
    try:
        pad = "=" * (-len(s) % 4)
        data = json.loads(base64.urlsafe_b64decode(s + pad))
        return data if isinstance(data, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


def online_url(slug: str, inputs: dict) -> str:
    return f"{settings.base_url}/c/{slug}?s={encode_inputs(inputs)}"


def pdf_url(lead: Lead) -> str:
    return f"{settings.base_url}/q/{lead.pdf_token}.pdf"


def pdf_path(token: str) -> Path:
    return settings.quotes_dir / f"{token}.pdf"


def local_dt(dt_utc: datetime) -> datetime:
    from datetime import timezone

    return dt_utc.replace(tzinfo=timezone.utc).astimezone(ZoneInfo(settings.timezone)).replace(tzinfo=None)


async def create_lead(s: AsyncSession, calc: Calculator, *, inputs: dict, name: str, contact: str,
                      contact_method: str, comment: str = "", session_id: str = "", source_url: str = "",
                      utm: dict | None = None, ip: str = "") -> Lead:
    cfg = calc.config
    result = compute(cfg, inputs)  # цена только из серверного конфига
    company = company_for(cfg, await get_setting(s, "company"))
    q = cfg.get("quote") or {}
    result["meta"] = {
        "slug": calc.slug,
        "title": cfg.get("title", ""),
        "currency": cfg.get("currency", "₽"),
        "theme": cfg.get("theme", {}),
        "quote": {k: q.get(k) for k in ("title", "valid_days", "intro", "notes") if k in q},
        "company": company,
        "params": describe_inputs(cfg, result["inputs"]),
    }
    now = utcnow()
    lead = Lead(calculator_id=calc.id, name=name.strip()[:120], contact=contact.strip()[:160],
                contact_method=contact_method, comment=(comment or "").strip()[:1000],
                inputs=result["inputs"], result=result, total=result["total"], config_version=calc.version,
                pdf_token=secrets.token_urlsafe(24), expires_at=now + timedelta(days=settings.quote_ttl_days),
                session_id=session_id[:64], source_url=(source_url or "")[:500], utm=utm or {}, ip=ip[:64],
                created_at=now)
    s.add(lead)
    await s.flush()
    return lead


def render_pdf(lead: Lead) -> bytes:
    meta = lead.result.get("meta", {})
    cfg = {"quote": meta.get("quote", {}), "currency": meta.get("currency", "₽"), "theme": meta.get("theme", {})}
    return build_quote_pdf(
        company=meta.get("company", {}), cfg=cfg, result=lead.result,
        lead={"number": lead.number, "name": lead.name, "contact": lead.contact, "comment": lead.comment},
        params=meta.get("params", []), online_url=online_url(meta.get("slug", ""), lead.inputs),
        created=local_dt(lead.created_at))


def ensure_pdf(lead: Lead) -> Path:
    """PDF создаётся при заявке и пересоздаётся из сохранённого расчёта, если файл удалили."""
    p = pdf_path(lead.pdf_token)
    if not p.is_file():
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(".tmp")
        tmp.write_bytes(render_pdf(lead))
        tmp.replace(p)
    return p


def lead_info(lead: Lead, calc_title: str) -> dict:
    return {
        "id": lead.id, "number": lead.number, "calculator": calc_title, "name": lead.name,
        "contact": lead.contact, "contact_method": lead.contact_method, "comment": lead.comment,
        "total": lead.total, "currency": lead.result.get("currency", "₽"),
        "params": lead.result.get("meta", {}).get("params", []), "pdf_url": pdf_url(lead),
        "created_at": lead.created_at.isoformat() + "Z", "source_url": lead.source_url, "utm": lead.utm,
        "lines": lead.result.get("lines", []),
    }


async def notify_lead(lead_id: int) -> None:
    async with session_scope() as s:
        lead = await s.get(Lead, lead_id)
        if not lead:
            return
        calc = await s.get(Calculator, lead.calculator_id)
        conf = await get_setting(s, "notify")
        info = lead_info(lead, calc.title if calc else "")
        sent = False
        if conf.get("notify_on_lead", True) and conf.get("tg_bot_token") and conf.get("tg_chat_id"):
            pdf = ensure_pdf(lead).read_bytes()
            sent = await notify.send_telegram(conf["tg_bot_token"], str(conf["tg_chat_id"]),
                                              notify.lead_text(info), pdf, f"KP-{lead.id:05d}.pdf")
        if conf.get("webhook_url"):
            sent = await notify.send_webhook(conf["webhook_url"], {"event": "lead.created", "lead": info}) or sent
        lead.notified = sent


def notify_in_background(lead_id: int) -> None:
    t = asyncio.create_task(notify_lead(lead_id))
    _bg.add(t)
    t.add_done_callback(_bg.discard)


async def cleanup_expired() -> int:
    """Удаляет PDF с истёкшим сроком. Запись о заявке остаётся в админке."""
    removed = 0
    async with session_scope() as s:
        rows = (await s.execute(select(Lead.pdf_token).where(Lead.expires_at < utcnow()))).scalars().all()
    for token in rows:
        p = pdf_path(token)
        if p.exists():
            p.unlink(missing_ok=True)
            removed += 1
    if removed:
        log.info("Удалено устаревших КП: %s", removed)
    return removed


async def cleanup_loop() -> None:
    while True:
        try:
            await cleanup_expired()
        except Exception:  # noqa: BLE001
            log.exception("Очистка КП")
        await asyncio.sleep(3600)
