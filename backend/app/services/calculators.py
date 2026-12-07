"""Калькуляторы: чтение, сохранение с проверкой и историей версий, публичная часть конфига."""
from __future__ import annotations

import copy
import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import APP_DIR
from ..engine.validate import ensure_valid
from ..models import Calculator, CalculatorVersion, utcnow

DEMOS_DIR = APP_DIR / "demos"
DEMO_SLUGS = ("metal", "repair", "vat")


def load_demo(slug: str) -> dict:
    return json.loads((DEMOS_DIR / f"{slug}.json").read_text(encoding="utf-8"))


async def by_slug(s: AsyncSession, slug: str, active_only: bool = True) -> Calculator | None:
    q = select(Calculator).where(Calculator.slug == slug)
    if active_only:
        q = q.where(Calculator.is_active.is_(True))
    return await s.scalar(q)


async def create(s: AsyncSession, cfg: dict, author: str = "system", comment: str = "Создан") -> Calculator:
    ensure_valid(cfg)
    calc = Calculator(slug=cfg["slug"], title=cfg["title"], config=cfg, version=1)
    s.add(calc)
    await s.flush()
    s.add(CalculatorVersion(calculator_id=calc.id, version=1, config=copy.deepcopy(cfg), comment=comment,
                            author=author))
    await s.flush()
    return calc


async def save(s: AsyncSession, calc: Calculator, cfg: dict, author: str, comment: str = "") -> Calculator:
    ensure_valid(cfg)
    calc.version += 1
    calc.config = copy.deepcopy(cfg)
    calc.slug = cfg["slug"]
    calc.title = cfg["title"]
    calc.updated_at = utcnow()
    s.add(CalculatorVersion(calculator_id=calc.id, version=calc.version, config=copy.deepcopy(cfg),
                            comment=comment or "Изменения в редакторе", author=author))
    await s.flush()
    return calc


def public_config(calc: Calculator) -> dict:
    """То, что нужно браузеру для живого расчёта. Цены всё равно перепроверяет сервер."""
    cfg = copy.deepcopy(calc.config)
    q = cfg.get("quote") or {}
    cfg["quote"] = {"enabled": bool(q.get("enabled", True)), "valid_days": q.get("valid_days", 14),
                    "title": q.get("title", "")}
    cfg["id"] = calc.id
    cfg["version"] = calc.version
    return cfg


def demo_path(slug: str) -> Path:
    return DEMOS_DIR / f"{slug}.json"
