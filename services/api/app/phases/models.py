"""Tables for phases 1-9. One time-stamped row per observation, keyed by user."""
from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from ..db import Base, _id, _now


class CogSession(Base):
    """P1 MindCheck / P7 NeuroVerse: one completed task."""
    __tablename__ = "cog_sessions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    task: Mapped[str] = mapped_column(String(20))        # recall | pattern | stroop | trails | palace
    domain: Mapped[str] = mapped_column(String(20))      # memory | visuospatial | attention | speed | spatial
    score: Mapped[float] = mapped_column(Float)          # 0-100
    metrics: Mapped[dict] = mapped_column(JSON)          # raw task measurements
    platform: Mapped[str] = mapped_column(String(10), default="web")   # baselines are kept per platform
    mode: Mapped[str] = mapped_column(String(10), default="standard")  # student | standard | senior
    score_version: Mapped[str] = mapped_column(String(10), default="s1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class VoiceCheckin(Base):
    """P2 VoiceSense: features only. Raw audio and transcripts are never sent to the server."""
    __tablename__ = "voice_checkins"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    features: Mapped[dict] = mapped_column(JSON)   # duration_s, speech_ratio, pause_count, mean_pause_s, wpm, ttr, fillers
    mood: Mapped[Optional[int]] = mapped_column(Integer)      # 1-5
    energy: Mapped[Optional[int]] = mapped_column(Integer)    # 1-5
    source: Mapped[str] = mapped_column(String(12), default="mic")   # mic | typed | demo
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class BodyDay(Base):
    """P3 BodySync: one row per day in one normalized shape, whatever the source."""
    __tablename__ = "body_days"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    sleep_hours: Mapped[Optional[float]] = mapped_column(Float)
    steps: Mapped[Optional[int]] = mapped_column(Integer)
    resting_hr: Mapped[Optional[float]] = mapped_column(Float)
    hrv_ms: Mapped[Optional[float]] = mapped_column(Float)
    stress: Mapped[Optional[int]] = mapped_column(Integer)    # 1-5 self-rated or derived
    source: Mapped[str] = mapped_column(String(12), default="manual")   # manual | simulated | healthkit | healthconnect


class Share(Base):
    """P4 / P8 consent: who (grantee) may see which trend-level scopes of whom (grantor)."""
    __tablename__ = "shares"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    grantor_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    grantee_id: Mapped[Optional[str]] = mapped_column(String(32), index=True)   # null until the invite is accepted
    role: Mapped[str] = mapped_column(String(12))            # caregiver | clinician
    scopes: Mapped[list] = mapped_column(JSON)               # subset of SCOPES
    code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    label: Mapped[Optional[str]] = mapped_column(String(60))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Medication(Base):
    __tablename__ = "medications"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    dose: Mapped[Optional[str]] = mapped_column(String(40))
    times: Mapped[list] = mapped_column(JSON)                # ["08:00", "20:00"]
    active: Mapped[bool] = mapped_column(default=True)


class MedLog(Base):
    __tablename__ = "med_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    med_id: Mapped[str] = mapped_column(String(32), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    slot: Mapped[str] = mapped_column(String(5))             # "08:00"
    taken: Mapped[bool] = mapped_column(default=True)


class Memory(Base):
    """P4 Reminiscence Companion: an entry in the memory book."""
    __tablename__ = "memories"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    story: Mapped[str] = mapped_column(Text)
    year: Mapped[Optional[int]] = mapped_column(Integer)
    people: Mapped[Optional[str]] = mapped_column(String(160))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Profile(Base):
    """Per-user settings and questionnaires for phases 1-9 (one row per user)."""
    __tablename__ = "profiles"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    mind_mode: Mapped[str] = mapped_column(String(10), default="standard")
    risk_answers: Mapped[dict] = mapped_column(JSON, default=dict)       # P5 questionnaire
    home_state: Mapped[dict] = mapped_column(JSON, default=dict)         # P6 scene + sensor state
    is_clinician: Mapped[bool] = mapped_column(default=False)            # P8 (prototype: self-declared)
    birth_year: Mapped[Optional[int]] = mapped_column(Integer)


class HomeEvent(Base):
    """P6 HomeAware: sensor events, from the simulator or a real hub (POST /v1/home/events)."""
    __tablename__ = "home_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
    room: Mapped[str] = mapped_column(String(20))
    sensor: Mapped[str] = mapped_column(String(20))          # motion | door | power | fall
    value: Mapped[str] = mapped_column(String(20))
    source: Mapped[str] = mapped_column(String(12), default="simulated")


class AuditLog(Base):
    """P8: append-only record of every time someone else viewed a user's data."""
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    actor_id: Mapped[str] = mapped_column(String(32), index=True)
    actor_name: Mapped[Optional[str]] = mapped_column(String(80))
    subject_id: Mapped[str] = mapped_column(String(32), index=True)
    action: Mapped[str] = mapped_column(String(40))
    role: Mapped[str] = mapped_column(String(12))


def new_code() -> str:
    """Invite code: 8 characters that are easy to read aloud (no 0/O, 1/I/L)."""
    import secrets
    return "".join(secrets.choice("ABCDEFGHJKMNPQRSTUVWXYZ23456789") for _ in range(8))


USER_TABLES = [CogSession, VoiceCheckin, BodyDay, Medication, MedLog, Memory, HomeEvent]
SCOPES = ["score", "cognition", "voice", "sleep", "activity", "medication", "reports", "home"]
