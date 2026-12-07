"""Настройки, которые владелец меняет в админке: реквизиты для КП и уведомления."""
from __future__ import annotations

from copy import deepcopy

from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models import Setting

DEFAULTS: dict[str, dict] = {
    "company": {
        "name": "ПромКаркас",
        "legal": "ООО «ПромКаркас» (демо-компания)",
        "inn": "",
        "address": "Вологодская область",
        "phone": "+7 (800) 000-00-00",
        "email": "sales@promkarkas.example",
        "site": "promkarkas.example",
        "manager": "Иван Петров",
        "manager_title": "Менеджер проектов",
        "accent": "",
        "logo": "",
        "privacy_url": "",
    },
    "notify": {
        "tg_bot_token": "",
        "tg_chat_id": "",
        "webhook_url": "",
        "notify_on_lead": True,
    },
}


async def get_setting(s: AsyncSession, key: str) -> dict:
    row = await s.get(Setting, key)
    data = deepcopy(DEFAULTS.get(key, {}))
    if row and isinstance(row.value, dict):
        data.update(row.value)
    if key == "notify":
        # переменные окружения работают как значения по умолчанию
        data["tg_bot_token"] = data.get("tg_bot_token") or settings.tg_bot_token
        data["tg_chat_id"] = data.get("tg_chat_id") or settings.tg_chat_id
        data["webhook_url"] = data.get("webhook_url") or settings.lead_webhook_url
    return data


async def put_setting(s: AsyncSession, key: str, value: dict) -> dict:
    allowed = set(DEFAULTS.get(key, {}).keys())
    clean = {k: v for k, v in value.items() if k in allowed}
    row = await s.get(Setting, key)
    if row:
        row.value = {**(row.value or {}), **clean}
    else:
        s.add(Setting(key=key, value=clean))
    await s.flush()
    return await get_setting(s, key)


def company_for(cfg: dict, company: dict) -> dict:
    """Реквизиты для конкретного калькулятора: общие + переопределения из quote.company."""
    over = ((cfg.get("quote") or {}).get("company") or {})
    out = {**company, **{k: v for k, v in over.items() if v not in (None, "")}}
    if not out.get("accent"):
        out["accent"] = (cfg.get("theme") or {}).get("accent", "#f97316")
    return out
