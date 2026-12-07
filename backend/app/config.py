"""Настройки из переменных окружения и файла .env (см. .env.example в корне проекта)."""
from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
APP_DIR = BACKEND_DIR / "app"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(ROOT_DIR / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Публичный адрес сервиса: ссылки на КП в PDF, QR-код, код виджета
    public_url: str = "http://localhost:8030"

    # Админка
    admin_login: str = "admin"
    admin_password: str = "admin123"
    jwt_secret: str = ""
    jwt_ttl_hours: int = 72

    # База
    database_url: str = ""
    data_dir: Path = BACKEND_DIR / "data"

    # КП
    quote_ttl_days: int = 30          # сколько дней хранится PDF и работает ссылка
    leads_per_minute: int = 6         # антиспам: заявок с одного IP в минуту

    # Уведомления менеджеру (можно задать и в админке)
    tg_bot_token: str = ""
    tg_chat_id: str = ""
    lead_webhook_url: str = ""        # POST JSON с заявкой: CRM, Make, n8n

    # Встраивание: с каких доменов можно открывать калькулятор во фрейме (* = с любых)
    frame_ancestors: str = "*"
    cors_origins: str = "*"

    seed_demo: bool = True
    port: int = 8030
    timezone: str = "Europe/Moscow"
    background_tasks: bool = True

    @field_validator("data_dir", mode="before")
    @classmethod
    def _data_dir(cls, v):
        p = Path(v) if v else BACKEND_DIR / "data"
        if not p.is_absolute():
            p = (ROOT_DIR / p).resolve()
        return p

    @property
    def db_url(self) -> str:
        url = self.database_url.strip()
        if not url:
            return f"sqlite+aiosqlite:///{self.data_dir / 'calcpro.db'}"
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            url = "postgresql+asyncpg://" + url[len("postgresql://"):]
        if url.startswith("sqlite:///"):
            url = "sqlite+aiosqlite:///" + url[len("sqlite:///"):]
        return url

    @property
    def quotes_dir(self) -> Path:
        return self.data_dir / "quotes"

    @property
    def media_dir(self) -> Path:
        return self.data_dir / "media"

    @property
    def base_url(self) -> str:
        return self.public_url.rstrip("/")

    def get_jwt_secret(self) -> str:
        if self.jwt_secret:
            return self.jwt_secret
        self.data_dir.mkdir(parents=True, exist_ok=True)
        f = self.data_dir / ".jwt_secret"
        if not f.exists():
            f.write_text(secrets.token_urlsafe(48))
        return f.read_text().strip()


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
