"""Database models. SQLite by default; set DATABASE_URL=postgresql+psycopg://... for Postgres.

Structured lab values live in their own table (lab_values) so trends across
reports are a simple query, and so Phase 1+ (MindCheck, NeuroRisk) can join them.
"""
from __future__ import annotations

from typing import Optional

import uuid
from datetime import date, datetime, timezone

from sqlalchemy import (JSON, Date, DateTime, Float, ForeignKey, Integer, String, Text, create_engine, inspect, text)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker

from .config import settings


def _id() -> str:
    return uuid.uuid4().hex


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    display_name: Mapped[Optional[str]] = mapped_column(String(80))
    language: Mapped[str] = mapped_column(String(5), default="en")
    consent_processing: Mapped[bool] = mapped_column(default=False)
    consent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    is_demo: Mapped[bool] = mapped_column(default=False)
    # Set when a guest creates a real account. Guests have neither.
    email: Mapped[Optional[str]] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[Optional[str]] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    reports: Mapped[list["Report"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    sessions: Mapped[list["AuthSession"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class AuthSession(Base):
    """One signed-in device. A user can be signed in on the web and on a phone at once."""
    __tablename__ = "auth_sessions"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    user: Mapped[User] = relationship(back_populates="sessions")


class Report(Base):
    __tablename__ = "reports"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[Optional[str]] = mapped_column(String(100))
    vault_path: Mapped[Optional[str]] = mapped_column(String(255))   # encrypted file on disk / S3 key
    status: Mapped[str] = mapped_column(String(20), default="processing")  # processing|ready|failed
    error: Mapped[Optional[str]] = mapped_column(Text)
    ingest_method: Mapped[Optional[str]] = mapped_column(String(20))
    lab_name: Mapped[Optional[str]] = mapped_column(String(120))
    collected_on: Mapped[Optional[date]] = mapped_column(Date)
    has_critical: Mapped[bool] = mapped_column(default=False)
    flagged_count: Mapped[int] = mapped_column(Integer, default=0)
    value_count: Mapped[int] = mapped_column(Integer, default=0)
    pipeline_version: Mapped[str] = mapped_column(String(20), default="p0-1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    user: Mapped[User] = relationship(back_populates="reports")
    values: Mapped[list["LabValue"]] = relationship(back_populates="report", cascade="all, delete-orphan")
    summaries: Mapped[list["Summary"]] = relationship(back_populates="report", cascade="all, delete-orphan")


class LabValue(Base):
    __tablename__ = "lab_values"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    report_id: Mapped[str] = mapped_column(ForeignKey("reports.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(String(32), index=True)
    analyte_key: Mapped[str] = mapped_column(String(40), index=True)
    name: Mapped[str] = mapped_column(String(80))
    raw_name: Mapped[str] = mapped_column(String(120))
    value: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(30))
    value_as_reported: Mapped[float] = mapped_column(Float)
    unit_as_reported: Mapped[str] = mapped_column(String(30))
    ref_low: Mapped[Optional[float]] = mapped_column(Float)
    ref_high: Mapped[Optional[float]] = mapped_column(Float)
    range_source: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(20))
    severity: Mapped[int] = mapped_column(Integer)
    deviation_pct: Mapped[Optional[float]] = mapped_column(Float)
    factor: Mapped[str] = mapped_column(String(30))
    kb_id: Mapped[str] = mapped_column(String(40))
    line: Mapped[str] = mapped_column(Text)
    needs_review: Mapped[bool] = mapped_column(default=False)
    review_reason: Mapped[Optional[str]] = mapped_column(String(40))
    confirmed_by_user: Mapped[bool] = mapped_column(default=False)
    collected_on: Mapped[Optional[date]] = mapped_column(Date)
    report: Mapped[Report] = relationship(back_populates="values")


class Summary(Base):
    __tablename__ = "summaries"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    report_id: Mapped[str] = mapped_column(ForeignKey("reports.id", ondelete="CASCADE"), index=True)
    lang: Mapped[str] = mapped_column(String(5))
    mode: Mapped[str] = mapped_column(String(30))
    body: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    report: Mapped[Report] = relationship(back_populates="summaries")


engine = create_engine(settings.db_url, connect_args={"check_same_thread": False} if settings.db_url.startswith("sqlite") else {})
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


# Columns added after the first prototype. create_all() never alters an existing table, so
# databases created by an older build get these added here. Move to Alembic before launch.
_ADDED_COLUMNS = {
    "users": {"email": "VARCHAR(255)", "password_hash": "VARCHAR(255)"},
}


def _migrate() -> None:
    insp = inspect(engine)
    with engine.begin() as conn:
        for table, cols in _ADDED_COLUMNS.items():
            if not insp.has_table(table):
                continue
            have = {c["name"] for c in insp.get_columns(table)}
            for name, ddl in cols.items():
                if name not in have:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
        if insp.has_table("users"):
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users (email)"))


def init_db() -> None:
    _migrate()
    Base.metadata.create_all(engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
