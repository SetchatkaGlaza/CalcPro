"""Таблицы: калькуляторы (конфиг JSON + история версий), заявки с КП, события воронки, настройки."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Calculator(Base):
    __tablename__ = "calculators"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(200))
    config: Mapped[dict] = mapped_column(JSON)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    versions: Mapped[list["CalculatorVersion"]] = relationship(
        back_populates="calculator", cascade="all, delete-orphan", order_by="CalculatorVersion.id.desc()")


class CalculatorVersion(Base):
    """Снимок конфига при каждом сохранении: можно откатиться, если цены поправили неудачно."""
    __tablename__ = "calculator_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    calculator_id: Mapped[int] = mapped_column(ForeignKey("calculators.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    config: Mapped[dict] = mapped_column(JSON)
    comment: Mapped[str] = mapped_column(String(300), default="")
    author: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    calculator: Mapped[Calculator] = relationship(back_populates="versions")


class Lead(Base):
    __tablename__ = "leads"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    calculator_id: Mapped[int] = mapped_column(ForeignKey("calculators.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    contact: Mapped[str] = mapped_column(String(160))
    contact_method: Mapped[str] = mapped_column(String(20), default="phone")  # phone telegram whatsapp email
    comment: Mapped[str] = mapped_column(Text, default="")
    inputs: Mapped[dict] = mapped_column(JSON)
    result: Mapped[dict] = mapped_column(JSON)
    total: Mapped[float] = mapped_column(Float, default=0)
    config_version: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(20), default="new", index=True)  # new work won lost
    manager_note: Mapped[str] = mapped_column(Text, default="")
    pdf_token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    session_id: Mapped[str] = mapped_column(String(64), default="")
    source_url: Mapped[str] = mapped_column(String(500), default="")
    utm: Mapped[dict] = mapped_column(JSON, default=dict)
    ip: Mapped[str] = mapped_column(String(64), default="")
    notified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)

    calculator: Mapped[Calculator] = relationship()

    @property
    def number(self) -> str:
        return f"КП-{self.created_at:%y}{self.id:05d}" if self.created_at else f"КП-{self.id:05d}"


class Event(Base):
    """События воронки: view (открыл), step (дошёл до шага N), result (увидел итог), form, lead."""
    __tablename__ = "events"
    __table_args__ = (Index("ix_events_calc_created", "calculator_id", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    calculator_id: Mapped[int] = mapped_column(ForeignKey("calculators.id", ondelete="CASCADE"))
    session_id: Mapped[str] = mapped_column(String(64), index=True)
    kind: Mapped[str] = mapped_column(String(16))
    step: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Setting(Base):
    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)
