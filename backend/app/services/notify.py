"""Уведомления менеджеру о новой заявке: Telegram (Bot API) и вебхук для CRM.

Работают в фоне и никогда не мешают клиенту получить КП: ошибки только логируются.
"""
from __future__ import annotations

import html
import logging

import httpx

from ..engine.compute import fmt_num

log = logging.getLogger("calcpro.notify")
TG_API = "https://api.telegram.org"

METHOD_LABELS = {"phone": "Телефон", "telegram": "Telegram", "whatsapp": "WhatsApp", "email": "E-mail"}


def lead_text(info: dict) -> str:
    e = html.escape
    lines = [
        f"<b>Новая заявка {e(info['number'])}</b>",
        f"Калькулятор: {e(info['calculator'])}",
        f"Клиент: {e(info['name'])}",
        f"{METHOD_LABELS.get(info['contact_method'], 'Контакт')}: {e(info['contact'])}",
        f"Сумма: <b>{fmt_num(info['total'], 0)} {e(info.get('currency', '₽'))}</b>",
    ]
    if info.get("comment"):
        lines.append(f"Комментарий: {e(info['comment'][:300])}")
    if info.get("params"):
        lines.append("")
        lines += [f"• {e(p['label'])}: {e(str(p['value']))}" for p in info["params"][:8]]
    lines += ["", f"КП: {e(info['pdf_url'])}"]
    return "\n".join(lines)


async def send_telegram(token: str, chat_id: str, text: str, pdf: bytes | None = None,
                        filename: str = "quote.pdf", client: httpx.AsyncClient | None = None) -> bool:
    own = client is None
    client = client or httpx.AsyncClient(timeout=20)
    try:
        if pdf and len(text) <= 1000:
            r = await client.post(f"{TG_API}/bot{token}/sendDocument",
                                  data={"chat_id": chat_id, "caption": text, "parse_mode": "HTML"},
                                  files={"document": (filename, pdf, "application/pdf")})
        else:
            r = await client.post(f"{TG_API}/bot{token}/sendMessage",
                                  json={"chat_id": chat_id, "text": text, "parse_mode": "HTML",
                                        "disable_web_page_preview": True})
        ok = r.status_code == 200 and r.json().get("ok")
        if not ok:
            log.warning("Telegram ответил %s: %s", r.status_code, r.text[:300])
        return bool(ok)
    except Exception as exc:  # noqa: BLE001
        log.warning("Не удалось отправить в Telegram: %s", exc)
        return False
    finally:
        if own:
            await client.aclose()


async def send_webhook(url: str, payload: dict) -> bool:
    try:
        async with httpx.AsyncClient(timeout=15) as c:
            r = await c.post(url, json=payload)
        if r.status_code >= 400:
            log.warning("Вебхук ответил %s", r.status_code)
        return r.status_code < 400
    except Exception as exc:  # noqa: BLE001
        log.warning("Вебхук недоступен: %s", exc)
        return False
