"""Общие фикстуры: временная база с демо-данными и клиент API."""
from __future__ import annotations

import os
import shutil
import tempfile

_TMP = tempfile.mkdtemp(prefix="calcpro-test-")
os.environ["DATA_DIR"] = _TMP
# Тесты никогда не берут DATABASE_URL из .env: только TEST_DATABASE_URL (в CI это PostgreSQL)
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "")
os.environ["SEED_DEMO"] = "0"
os.environ["BACKGROUND_TASKS"] = "0"
os.environ["TG_BOT_TOKEN"] = ""
os.environ["TG_CHAT_ID"] = ""
os.environ["LEAD_WEBHOOK_URL"] = ""
os.environ["JWT_SECRET"] = "test-secret-test-secret-test-secret"
os.environ["PUBLIC_URL"] = "http://test"
os.environ["LEADS_PER_MINUTE"] = "1000"

import httpx  # noqa: E402
import pytest  # noqa: E402

from app.main import app  # noqa: E402
from app.seed import reset_demo  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
async def application():
    async with app.router.lifespan_context(app):
        await reset_demo()
        yield app
    shutil.rmtree(_TMP, ignore_errors=True)


@pytest.fixture
async def client():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        yield c


@pytest.fixture
async def admin(client):
    r = await client.post("/api/auth/login", json={"login": "admin", "password": "admin123"})
    assert r.status_code == 200
    client.headers["Authorization"] = f"Bearer {r.json()['token']}"
    return client
