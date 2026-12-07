"""Сводка для дашборда и воронка по шагам калькулятора."""
from __future__ import annotations

from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import Calculator, Event, Lead, utcnow
from .quotes import local_dt


def _since(days: int) -> datetime:
    return utcnow() - timedelta(days=max(1, min(days, 365)))


async def funnel(s: AsyncSession, calc: Calculator, days: int = 30) -> dict:
    since = _since(days)
    rows = (await s.execute(
        select(Event.kind, Event.step, func.count(func.distinct(Event.session_id)))
        .where(Event.calculator_id == calc.id, Event.created_at >= since)
        .group_by(Event.kind, Event.step))).all()
    counts: dict[tuple[str, int], int] = {(k, st): n for k, st, n in rows}
    steps = calc.config.get("steps", [])
    wizard = calc.config.get("kind", "wizard") == "wizard"
    first = f"Шаг 1. {steps[0]['title']}" if wizard and steps else "Открыли калькулятор"
    stages = [{"key": "view", "title": first, "count": counts.get(("view", 0), 0)}]
    if wizard:
        for i, st in enumerate(steps[1:], start=1):
            stages.append({"key": f"step{i}", "title": f"Шаг {i + 1}. {st['title']}",
                           "count": counts.get(("step", i), 0)})
        stages.append({"key": "result", "title": "Дошли до итога", "count": counts.get(("result", 0), 0)})
    else:
        stages.append({"key": "result", "title": "Посчитали", "count": counts.get(("result", 0), 0)})
    if (calc.config.get("quote") or {}).get("enabled", True):
        stages.append({"key": "form", "title": "Открыли форму КП", "count": counts.get(("form", 0), 0)})
        leads = await s.scalar(select(func.count(Lead.id)).where(Lead.calculator_id == calc.id,
                                                                  Lead.created_at >= since)) or 0
        stages.append({"key": "lead", "title": "Получили КП", "count": max(leads, counts.get(("lead", 0), 0))})
    top = stages[0]["count"] or 0
    worst = None
    prev = None
    for st in stages:
        st["pct"] = round(st["count"] * 100 / top, 1) if top else 0
        if prev is not None:
            drop = prev["count"] - st["count"]
            st["drop"] = drop
            st["drop_pct"] = round(drop * 100 / prev["count"], 1) if prev["count"] else 0
            if worst is None or st["drop_pct"] > worst["drop_pct"]:
                worst = st
        else:
            st["drop"] = 0
            st["drop_pct"] = 0
        prev = st
    return {"calculator": {"id": calc.id, "slug": calc.slug, "title": calc.title}, "days": days,
            "stages": stages, "worst": worst["key"] if worst and worst["drop"] > 0 else None,
            "conversion": stages[-1]["pct"] if stages else 0}


async def dashboard(s: AsyncSession, days: int = 30) -> dict:
    since = _since(days)
    calcs = (await s.execute(select(Calculator).order_by(Calculator.id))).scalars().all()
    views = dict((await s.execute(
        select(Event.calculator_id, func.count(func.distinct(Event.session_id)))
        .where(Event.kind == "view", Event.created_at >= since).group_by(Event.calculator_id))).all())
    lead_rows = (await s.execute(
        select(Lead.calculator_id, func.count(Lead.id), func.coalesce(func.sum(Lead.total), 0))
        .where(Lead.created_at >= since).group_by(Lead.calculator_id))).all()
    leads = {cid: (n, total) for cid, n, total in lead_rows}
    by_calc = []
    for c in calcs:
        v = views.get(c.id, 0)
        n, total = leads.get(c.id, (0, 0))
        by_calc.append({"id": c.id, "slug": c.slug, "title": c.title, "views": v, "leads": n,
                        "total": float(total), "conversion": round(n * 100 / v, 1) if v else 0,
                        "quote": bool((c.config.get("quote") or {}).get("enabled", True))})
    total_views = sum(x["views"] for x in by_calc)
    total_leads = sum(x["leads"] for x in by_calc)
    total_sum = sum(x["total"] for x in by_calc)

    # по дням (в часовом поясе проекта)
    series: dict[str, dict] = {}
    today = local_dt(utcnow()).date()
    for i in range(days - 1, -1, -1):
        d = today - timedelta(days=i)
        series[d.isoformat()] = {"date": d.isoformat(), "views": 0, "leads": 0}
    ev = (await s.execute(select(Event.created_at, Event.session_id)
                          .where(Event.kind == "view", Event.created_at >= since))).all()
    seen: set[tuple[str, str]] = set()
    for created, sid in ev:
        d = local_dt(created).date().isoformat()
        if d in series and (d, sid) not in seen:
            seen.add((d, sid))
            series[d]["views"] += 1
    for (created,) in (await s.execute(select(Lead.created_at).where(Lead.created_at >= since))).all():
        d = local_dt(created).date().isoformat()
        if d in series:
            series[d]["leads"] += 1

    status_rows = dict((await s.execute(select(Lead.status, func.count(Lead.id))
                                         .where(Lead.created_at >= since).group_by(Lead.status))).all())
    won_sum = await s.scalar(select(func.coalesce(func.sum(Lead.total), 0))
                             .where(Lead.created_at >= since, Lead.status == "won")) or 0
    return {
        "days": days,
        "views": total_views,
        "leads": total_leads,
        "sum": total_sum,
        "avg": round(total_sum / total_leads) if total_leads else 0,
        "conversion": round(total_leads * 100 / total_views, 1) if total_views else 0,
        "won_sum": float(won_sum),
        "statuses": {k: status_rows.get(k, 0) for k in ("new", "work", "won", "lost")},
        "series": list(series.values()),
        "by_calc": by_calc,
    }
