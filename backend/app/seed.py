"""Демо-данные: три калькулятора, заявки за 30 дней и события воронки.

Запуск: python -m app.seed (или scripts/run --reset). Данные вымышленные:
имена, телефоны и компании не принадлежат реальным людям и организациям.
"""
from __future__ import annotations

import asyncio
import random
import secrets
import shutil
from datetime import timedelta

from sqlalchemy import insert

from .config import settings
from .db import Base, engine, init_db, session_scope
from .engine.compute import compute, describe_inputs
from .models import Event, Lead, utcnow
from .services import calculators as calc_svc
from .services.settings_store import DEFAULTS, company_for

FIRST = ["Алексей", "Дмитрий", "Сергей", "Андрей", "Михаил", "Иван", "Николай", "Павел", "Роман", "Олег",
         "Елена", "Ольга", "Наталья", "Анна", "Мария", "Татьяна", "Ирина", "Юлия", "Светлана", "Виктор"]
LAST_M = ["Смирнов", "Кузнецов", "Попов", "Соколов", "Лебедев", "Козлов", "Новиков", "Морозов", "Волков",
          "Белов", "Тихонов", "Ершов", "Комаров", "Орлов", "Зайцев"]
FEMALE = {"Елена", "Ольга", "Наталья", "Анна", "Мария", "Татьяна", "Ирина", "Юлия", "Светлана"}
COMPANIES = ["ООО «АгроСевер»", "ИП Лапин", "ООО «ЛесТорг»", "КФХ «Заречье»", "ООО «ТрансЛогистик»",
             "ООО «ВологдаМолПром»", "ИП Гусев", "ООО «СтройРесурс»", "ООО «Автоцентр 35»"]
METAL_COMMENTS = ["Нужен склад под зерно, сроки до весны", "Есть свой фундамент", "Интересует рассрочка",
                  "Пришлите, пожалуйста, варианты с профлистом", "Участок за городом, 80 км по трассе",
                  "Нужна кран-балка 3,2 т", "Сравниваем три предложения, важна цена", "", "", "", ""]
REPAIR_COMMENTS = ["Квартира в новостройке, ключи в марте", "Хотим начать после праздников",
                   "Нужна перепланировка санузла", "Есть дизайн-проект", "Интересует ремонт под сдачу", "", "", ""]

# вероятность перейти на следующий этап воронки (после открытия)
FUNNELS = {
    "metal": {"views": (19, 31), "steps": [0.81, 0.66, 0.88], "result": 0.93, "form": 0.36, "lead": 0.61},
    "repair": {"views": (15, 26), "steps": [0.86, 0.79, 0.74], "result": 0.9, "form": 0.31, "lead": 0.58},
    "vat": {"views": (48, 77), "steps": [], "result": 0.94, "form": 0, "lead": 0},
}


def _phone(rnd: random.Random) -> str:
    return f"+7 (9{rnd.randint(10, 99)}) 000-{rnd.randint(10, 99)}-{rnd.randint(10, 99)}"


def _contact(rnd: random.Random, name: str) -> tuple[str, str]:
    m = rnd.choices(["phone", "telegram", "whatsapp", "email"], [5, 3, 2, 1])[0]
    if m == "telegram":
        tail = rnd.choice(["_stroy", "35", "_vlg", "_pro", "2026", "_biz"])
        return m, "@" + rnd.choice(["alex", "dmitry", "serg", "ivan", "olga", "anna", "pavel", "roma"]) + tail
    if m == "email":
        return m, rnd.choice(["zakaz", "snab", "info", "office"]) + f"{rnd.randint(1, 99)}@mail.example"
    return m, _phone(rnd)


def _name(rnd: random.Random) -> str:
    first = rnd.choice(FIRST)
    last = rnd.choice(LAST_M) + ("а" if first in FEMALE else "")
    if rnd.random() < 0.25:
        return f"{first} {last}, {rnd.choice(COMPANIES)}"
    return f"{first} {last}" if rnd.random() < 0.7 else first


def _metal_inputs(rnd: random.Random) -> dict:
    ctype = rnd.choices(["warehouse", "arch", "canopy", "workshop"], [5, 3, 3, 2])[0]
    w = rnd.choice([12, 15, 18, 18, 20, 24, 24, 30])
    return {"ctype": ctype, "width": w, "length": rnd.choice([24, 30, 36, 42, 48, 60, 72]),
            "height": rnd.choice([4.5, 5, 6, 6, 7, 8]), "snow": rnd.choice(["3", "4", "4", "4", "5"]),
            "frame": rnd.choices(["primer", "paint", "zinc"], [2, 5, 2])[0],
            "cover": rnd.choices(["profile", "sandwich100", "sandwich150", "tent"], [4, 4, 2, 1 if ctype == "arch" else 0])[0],
            "mount": rnd.random() < 0.75, "foundation": rnd.random() < 0.35, "project": rnd.random() < 0.6,
            "gates": rnd.choice([0, 1, 1, 2]), "delivery": rnd.random() < 0.85,
            "distance": rnd.choice([20, 45, 80, 120, 150, 230, 400])}


def _repair_inputs(rnd: random.Random) -> dict:
    return {"object": rnd.choices(["new", "old", "house", "office"], [5, 4, 2, 1])[0],
            "area": rnd.choice([34, 38, 42, 46, 54, 58, 62, 68, 74, 86, 98, 120]),
            "rooms": rnd.choice([1, 1, 2, 2, 3, 4]), "baths": rnd.choice([1, 1, 1, 2]),
            "ceiling": rnd.choice([2.5, 2.6, 2.7, 2.75, 3.0]),
            "level": rnd.choices(["cosmetic", "capital", "design"], [3, 5, 2])[0],
            "electric": rnd.random() < 0.7, "warm_floor": rnd.random() < 0.4, "ceilings": rnd.random() < 0.7,
            "rough": rnd.random() < 0.8, "trash": rnd.random() < 0.85}


async def seed(days: int = 30, rnd_seed: int = 35) -> dict:
    rnd = random.Random(rnd_seed)
    now = utcnow()
    calcs = {}
    async with session_scope() as s:
        for slug in calc_svc.DEMO_SLUGS:
            calcs[slug] = await calc_svc.create(s, calc_svc.load_demo(slug), comment="Демо-настройки")
        await s.flush()
        ids = {k: v.id for k, v in calcs.items()}
        cfgs = {k: v.config for k, v in calcs.items()}

    events: list[dict] = []
    leads: list[tuple[str, str, object]] = []  # (slug, session_id, created_at)
    for slug, f in FUNNELS.items():
        for d in range(days, -1, -1):
            day = now - timedelta(days=d)
            weekday = day.weekday()
            lo, hi = f["views"]
            n = rnd.randint(lo, hi)
            if weekday >= 5:
                n = int(n * 0.6)
            if d == 0:
                n = int(n * min(1.0, (now.hour + 3) / 24))
            for _ in range(n):
                sid = secrets.token_hex(8)
                t = day.replace(hour=rnd.choices(range(5, 20), [1, 2, 4, 6, 7, 7, 6, 6, 7, 7, 6, 5, 4, 3, 2])[0],
                                minute=rnd.randint(0, 59), second=rnd.randint(0, 59), microsecond=0)
                if t > now:
                    t = now - timedelta(minutes=rnd.randint(1, 90))
                cid = ids[slug]
                events.append({"calculator_id": cid, "session_id": sid, "kind": "view", "step": 0, "created_at": t})
                alive = True
                for i, p in enumerate(f["steps"], start=1):
                    if rnd.random() > p:
                        alive = False
                        break
                    t += timedelta(seconds=rnd.randint(8, 70))
                    events.append({"calculator_id": cid, "session_id": sid, "kind": "step", "step": i, "created_at": t})
                if not alive or rnd.random() > f["result"]:
                    continue
                t += timedelta(seconds=rnd.randint(5, 40))
                events.append({"calculator_id": cid, "session_id": sid, "kind": "result", "step": 0, "created_at": t})
                if rnd.random() > f["form"]:
                    continue
                t += timedelta(seconds=rnd.randint(5, 60))
                events.append({"calculator_id": cid, "session_id": sid, "kind": "form", "step": 0, "created_at": t})
                if rnd.random() > f["lead"]:
                    continue
                t += timedelta(seconds=rnd.randint(20, 120))
                events.append({"calculator_id": cid, "session_id": sid, "kind": "lead", "step": 0, "created_at": t})
                leads.append((slug, sid, t))

    async with session_scope() as s:
        for i in range(0, len(events), 2000):
            await s.execute(insert(Event), events[i:i + 2000])
        leads.sort(key=lambda x: x[2])
        company = dict(DEFAULTS["company"])
        for slug, sid, t in leads:
            cfg = cfgs[slug]
            inputs = _metal_inputs(rnd) if slug == "metal" else _repair_inputs(rnd)
            result = compute(cfg, inputs)
            q = cfg.get("quote") or {}
            result["meta"] = {"slug": slug, "title": cfg["title"], "currency": cfg.get("currency", "₽"),
                              "theme": cfg.get("theme", {}),
                              "quote": {k: q.get(k) for k in ("title", "valid_days", "intro", "notes") if k in q},
                              "company": company_for(cfg, company), "params": describe_inputs(cfg, result["inputs"])}
            name = _name(rnd)
            method, contact = _contact(rnd, name)
            age = (now - t).days
            if age < 2:
                status = rnd.choices(["new", "work"], [4, 1])[0]
            elif age < 8:
                status = rnd.choices(["new", "work", "won", "lost"], [2, 5, 1, 1])[0]
            else:
                status = rnd.choices(["work", "won", "lost"], [2, 3, 3])[0]
            comment = rnd.choice(METAL_COMMENTS if slug == "metal" else REPAIR_COMMENTS)
            s.add(Lead(calculator_id=ids[slug], name=name, contact=contact, contact_method=method,
                       comment=comment, inputs=result["inputs"], result=result, total=result["total"],
                       status=status, pdf_token=secrets.token_urlsafe(24),
                       expires_at=t + timedelta(days=settings.quote_ttl_days), session_id=sid,
                       source_url={"metal": "https://promkarkas.example/angary",
                                   "repair": "https://remontpro.example/"}[slug],
                       utm={"utm_source": rnd.choice(["yandex", "yandex", "vk", "direct", "avito"])},
                       created_at=t, notified=True))
    return {"events": len(events), "leads": len(leads)}


async def reset_demo() -> dict:
    """Полный сброс базы к демо-состоянию."""
    from . import models  # noqa: F401

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    shutil.rmtree(settings.quotes_dir, ignore_errors=True)
    await init_db()
    return await seed()


if __name__ == "__main__":
    res = asyncio.run(reset_demo())
    print(f"Готово: демо-калькуляторы, {res['leads']} заявок, {res['events']} событий")
