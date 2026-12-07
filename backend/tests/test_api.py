"""Публичное API и админка: заявка с КП, защита цены, воронка, редактор, настройки."""
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.db import session_scope
from app.models import Lead
from app.services import quotes

LEAD = {"name": "Тест Тестов", "contact": "+7 900 000-00-00", "contact_method": "phone", "consent": True,
        "session_id": "test-session-1"}


async def test_public_list_and_config(client):
    r = await client.get("/api/v1/calculators")
    assert r.status_code == 200
    assert {x["slug"] for x in r.json()} >= {"metal", "repair", "vat"}
    cfg = (await client.get("/api/v1/calculators/metal")).json()
    assert cfg["steps"][0]["fields"][0]["id"] == "ctype"
    assert "notes" not in cfg["quote"]          # внутренние тексты КП наружу не отдаём
    assert (await client.get("/api/v1/calculators/nope")).status_code == 404


async def test_calculate_endpoint(client):
    r = await client.post("/api/v1/calculators/metal/calculate", json={"inputs": {"width": 24}})
    assert r.status_code == 200
    body = r.json()
    assert body["inputs"]["width"] == 24 and body["total"] > 0


async def test_lead_price_is_recalculated_on_server(client):
    """Клиент прислал «свою» цену и чужие параметры: в КП попадает серверный расчёт."""
    honest = (await client.post("/api/v1/calculators/metal/calculate", json={"inputs": {}})).json()["total"]
    r = await client.post("/api/v1/calculators/metal/leads", json={
        **LEAD, "inputs": {"steel_price": 1, "total": 10, "frame": "free"}, "total": 1})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["total"] == honest
    assert data["number"].startswith("КП-")
    assert data["pdf_path"].startswith("/q/") and data["pdf_url"].startswith("http://test/q/")
    pdf = await client.get(data["pdf_path"])
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content[:5] == b"%PDF-"


@pytest.mark.parametrize("patch,code", [
    ({"consent": False}, 422),
    ({"contact": "12"}, 422),
    ({"contact_method": "email", "contact": "not-an-email"}, 422),
    ({"contact_method": "pigeon"}, 422),
    ({"website": "http://spam"}, 400),
    ({"name": "A"}, 422),
])
async def test_lead_validation(client, patch, code):
    r = await client.post("/api/v1/calculators/metal/leads", json={**LEAD, "inputs": {}, **patch})
    assert r.status_code == code


async def test_telegram_username_normalized(client):
    r = await client.post("/api/v1/calculators/repair/leads", json={
        **LEAD, "contact_method": "telegram", "contact": "test_user", "inputs": {}})
    assert r.status_code == 200
    async with session_scope() as s:
        lead = await s.get(Lead, r.json()["id"])
        assert lead.contact == "@test_user"


async def test_vat_calculator_has_no_quote(client):
    r = await client.post("/api/v1/calculators/vat/leads", json={**LEAD, "inputs": {}})
    assert r.status_code == 400


async def test_expired_quote_returns_410(client):
    r = await client.post("/api/v1/calculators/metal/leads", json={**LEAD, "inputs": {}})
    token = r.json()["pdf_path"][3:-4]
    async with session_scope() as s:
        lead = await s.scalar(select(Lead).where(Lead.pdf_token == token))
        lead.expires_at = lead.expires_at - timedelta(days=60)
    resp = await client.get(f"/q/{token}.pdf")
    assert resp.status_code == 410
    assert "Срок действия" in resp.text and "/c/metal?s=" in resp.text
    assert await quotes.cleanup_expired() >= 1
    assert not quotes.pdf_path(token).exists()


async def test_online_link_roundtrip():
    inputs = {"width": 24, "ctype": "arch", "mount": True}
    url = quotes.online_url("metal", inputs)
    assert quotes.decode_inputs(url.split("s=")[1]) == inputs
    assert quotes.decode_inputs("@@garbage") == {}


async def test_events_and_funnel(client, admin):
    sid = "funnel-test-0001"
    ev = [{"calculator": "metal", "session_id": sid, "kind": k, "step": st}
          for k, st in [("view", 0), ("step", 1), ("step", 2), ("bogus", 0)]]
    assert (await client.post("/api/v1/events", json={"events": ev})).status_code == 204
    f = (await admin.get("/api/admin/funnel?days=30")).json()
    titles = [x["title"] for x in f["stages"]]
    assert titles[0] == "Шаг 1. Тип конструкции"
    assert titles[-2:] == ["Открыли форму КП", "Получили КП"]
    counts = [x["count"] for x in f["stages"]]
    assert counts == sorted(counts, reverse=True)       # воронка не расширяется
    assert f["worst"] is not None


async def test_words_and_vat_endpoints(client):
    assert (await client.get("/api/v1/words?amount=1121")).json()["text"].startswith("Одна тысяча сто")
    v = (await client.get("/api/v1/vat?amount=122000&rate=22&mode=extract")).json()
    assert v["vat"] == 22000 and v["net"] == 100000
    assert (await client.get("/api/v1/vat?amount=1&rate=18")).status_code == 422


async def test_admin_requires_auth(client):
    assert (await client.get("/api/admin/dashboard")).status_code == 401
    r = await client.post("/api/auth/login", json={"login": "admin", "password": "wrong"})
    assert r.status_code == 401


async def test_dashboard(admin):
    d = (await admin.get("/api/admin/dashboard?days=30")).json()
    assert d["leads"] > 20 and d["views"] > d["leads"]
    assert len(d["series"]) == 30
    assert {x["slug"] for x in d["by_calc"]} >= {"metal", "repair", "vat"}
    assert d["recent"]


async def test_leads_list_detail_status_csv(admin):
    page = (await admin.get("/api/admin/leads?size=5")).json()
    assert len(page["items"]) == 5 and page["total"] > 5
    lid = page["items"][0]["id"]
    detail = (await admin.get(f"/api/admin/leads/{lid}")).json()
    assert detail["result"]["lines"] and detail["params"]
    r = await admin.patch(f"/api/admin/leads/{lid}", json={"status": "won", "manager_note": "Договор"})
    assert r.json()["status"] == "won"
    assert (await admin.patch(f"/api/admin/leads/{lid}", json={"status": "zzz"})).status_code == 422
    pdf = await admin.get(f"/api/admin/leads/{lid}/pdf")
    assert pdf.content[:5] == b"%PDF-"
    csv = await admin.get("/api/admin/leads.csv?status=won")
    assert csv.status_code == 200 and "Ссылка на КП" in csv.text
    found = (await admin.get("/api/admin/leads", params={"q": "Тест"})).json()
    assert found["total"] >= 1


async def test_editor_validate_save_version_restore(admin, client):
    calcs = (await admin.get("/api/admin/calculators")).json()
    metal = next(c for c in calcs if c["slug"] == "metal")
    full = (await admin.get(f"/api/admin/calculators/{metal['id']}")).json()
    cfg = full["config"]
    before = (await client.post("/api/v1/calculators/metal/calculate", json={"inputs": {}})).json()["total"]

    # ошибка в формуле не сохраняется
    bad = {**cfg, "lines": [{**cfg["lines"][0], "price": "steel_price *"}] + cfg["lines"][1:]}
    v = (await admin.post("/api/admin/calculators/validate", json={"config": bad})).json()
    assert not v["ok"] and v["errors"][0]["path"] == "lines.0.price"
    assert (await admin.put(f"/api/admin/calculators/{metal['id']}", json={"config": bad})).status_code == 422

    # меняем цену металла без программиста
    cfg["params"][0]["value"] = 140
    v = (await admin.post("/api/admin/calculators/validate", json={"config": cfg})).json()
    assert v["ok"] and v["result"]["total"] > before
    r = await admin.put(f"/api/admin/calculators/{metal['id']}", json={"config": cfg, "comment": "Металл подорожал"})
    assert r.status_code == 200 and r.json()["version"] == metal["version"] + 1
    after = (await client.post("/api/v1/calculators/metal/calculate", json={"inputs": {}})).json()["total"]
    assert after > before

    versions = (await admin.get(f"/api/admin/calculators/{metal['id']}/versions")).json()
    assert versions[0]["comment"] == "Металл подорожал"
    old = versions[1]["id"]
    await admin.post(f"/api/admin/calculators/{metal['id']}/versions/{old}/restore")
    again = (await client.post("/api/v1/calculators/metal/calculate", json={"inputs": {}})).json()["total"]
    assert again == before


async def test_create_copy_toggle_delete(admin, client):
    r = await admin.post("/api/admin/calculators", json={"from_slug": "repair", "slug": "remont-spb",
                                                         "title": "Ремонт СПб"})
    assert r.status_code == 200
    cid = r.json()["id"]
    assert (await client.get("/api/v1/calculators/remont-spb")).status_code == 200
    assert (await admin.post("/api/admin/calculators", json={"from_slug": "repair", "slug": "remont-spb",
                                                             "title": "Дубль"})).status_code == 409
    await admin.patch(f"/api/admin/calculators/{cid}", json={"is_active": False})
    assert (await client.get("/api/v1/calculators/remont-spb")).status_code == 404
    assert (await admin.delete(f"/api/admin/calculators/{cid}")).status_code == 204


async def test_settings_mask_token(admin):
    r = await admin.put("/api/admin/settings", json={
        "company": {"name": "Тест-Завод", "manager": "Пётр"},
        "notify": {"tg_bot_token": "123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZ", "tg_chat_id": "42"}})
    data = r.json()
    assert data["company"]["name"] == "Тест-Завод"
    assert "…" in data["notify"]["tg_bot_token"] and data["notify"]["has_token"]
    # повторное сохранение с маской не затирает токен
    await admin.put("/api/admin/settings", json={"notify": data["notify"]})
    from app.services.settings_store import get_setting
    async with session_scope() as s:
        n = await get_setting(s, "notify")
        assert n["tg_bot_token"].endswith("WXYZ") and n["tg_bot_token"].startswith("123456789")
        await __import__("app.services.settings_store", fromlist=["x"]).put_setting(
            s, "notify", {"tg_bot_token": "", "tg_chat_id": ""})
    await admin.put("/api/admin/settings", json={"company": {"name": "ПромКаркас", "manager": "Иван Петров"}})


async def test_telegram_notification_payload(monkeypatch, client):
    """Заявка уходит менеджеру в Telegram вместе с PDF (Bot API подменён)."""
    from app.services import notify
    sent = {}

    async def fake(token, chat_id, text, pdf=None, filename="", client=None):
        sent.update(token=token, chat=chat_id, text=text, pdf=pdf, filename=filename)
        return True

    monkeypatch.setattr(notify, "send_telegram", fake)
    from app.services.settings_store import put_setting
    async with session_scope() as s:
        await put_setting(s, "notify", {"tg_bot_token": "1:x", "tg_chat_id": "100"})
    r = await client.post("/api/v1/calculators/metal/leads", json={**LEAD, "inputs": {}, "comment": "Срочно"})
    await quotes.notify_lead(r.json()["id"])
    assert sent["chat"] == "100" and sent["pdf"][:5] == b"%PDF-"
    assert "Новая заявка" in sent["text"] and "Срочно" in sent["text"] and "/q/" in sent["text"]
    async with session_scope() as s:
        await put_setting(s, "notify", {"tg_bot_token": "", "tg_chat_id": ""})


async def test_spa_and_widget_routes(client):
    r = await client.get("/api/nope")
    assert r.status_code == 404
