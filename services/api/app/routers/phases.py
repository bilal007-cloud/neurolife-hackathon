"""API for phases 1-9: MindCheck, VoiceSense, BodySync, FamilyCircle, NeuroRisk, HomeAware,
NeuroVerse, NeuroClinic and the Digital Twin. Prototype endpoints over one shared data model.

Every read takes `tz` (the caller's offset from UTC in minutes) so "today" is the user's day.
"""
from __future__ import annotations

import random
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..auth import current_user, new_token
from ..db import Report, User, get_db
from ..phases import brain, federated, fhir, risk, scoring, signals
from ..phases.models import (SCOPES, new_code, USER_TABLES, AuditLog, BodyDay, CogSession, HomeEvent, Medication, MedLog, Memory,
                             Profile, Share, VoiceCheckin)
from ..phases.seed import ROUTINE, utc_at

router = APIRouter(prefix="/v1", tags=["phases 1-9"])


class Ctx:
    """The caller's local clock."""
    def __init__(self, tz: int = Query(default=480, ge=-720, le=840)):
        self.tz = tz
        self.now = datetime.now(timezone(timedelta(minutes=tz)))
        self.day = self.now.date()
        self.hhmm = self.now.strftime("%H:%M")


def _day(raw: Optional[str], ctx: Ctx) -> date:
    if not raw:
        return ctx.day
    try:
        d = date.fromisoformat(raw)
    except ValueError:
        raise HTTPException(422, "day must look like 2026-11-11")
    if d > ctx.day + timedelta(days=1) or d < ctx.day - timedelta(days=400):
        raise HTTPException(422, "day is out of range")
    return d


# ================================================================ overview (the hub)
def _home_now(profile: Profile, ctx: Ctx) -> datetime:
    sim = (profile.home_state or {}).get("sim_time")
    if sim:
        h, m = map(int, sim.split(":"))
        return ctx.now.replace(hour=h, minute=m)
    return ctx.now


def _home(db: Session, uid: str, profile: Profile, ctx: Ctx) -> dict:
    since = datetime.now(timezone.utc) - timedelta(days=8)
    events = db.query(HomeEvent).filter(HomeEvent.user_id == uid, HomeEvent.at >= since).all()
    out = signals.home_summary(events, profile, _home_now(profile, ctx))
    out["sim_time"] = (profile.home_state or {}).get("sim_time")
    out["clock"] = _home_now(profile, ctx).strftime("%H:%M")
    return out


def _alerts(d: signals.Data, ctx: Ctx, home: Optional[dict], scopes: Optional[list] = None) -> list:
    """Things worth a second look. `scopes` limits what a caregiver is allowed to see."""
    ok = lambda s: scopes is None or s in scopes      # noqa: E731
    out = []
    if ok("home") and home:
        out += [{"module": "home", **a} for a in home["alerts"]]
    if ok("medication"):
        m = signals.med_summary(d, ctx.day, ctx.hhmm)
        if m["missed_days"]:
            out.append({"module": "family", "key": "missed_dose", "level": "warn",
                        "text": f"Doses were missed on {len(m['missed_days'])} day(s) in the past week."})
    if ok("cognition"):
        low = [t["label"] for t in signals.cog_summary(d, ctx.day)["tasks"] if t["flag"] == "lower"]
        if low:
            out.append({"module": "mind", "key": "cog_lower", "level": "info",
                        "text": f"{' and '.join(low)} scores have been below the personal baseline this week."})
    if ok("voice"):
        ch = [f["label"].lower() for f in signals.voice_summary(d, ctx.day)["features"] if f["flag"] == "changed"]
        if ch:
            out.append({"module": "voice", "key": "voice_changed", "level": "info",
                        "text": f"Voice check-ins show a change in {', '.join(ch)} compared with the personal baseline."})
    if ok("sleep"):
        w = signals.body_summary(d, ctx.day)["week"]["sleep_hours"]
        if w is not None and w < 6:
            out.append({"module": "body", "key": "short_sleep", "level": "info", "text": f"Sleep averaged {w} hours a night this week."})
    return out


@router.get("/overview")
def overview(ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    d = signals.load(db, user)
    ov = signals.overview(d, ctx.day)
    cog, voice, body = signals.cog_summary(d, ctx.day), signals.voice_summary(d, ctx.day), signals.body_summary(d, ctx.day)
    meds = signals.med_summary(d, ctx.day, ctx.hhmm)
    rk = signals.risk_summary(d, ctx.day)
    home = _home(db, user.id, d.profile, ctx)
    reports = db.query(Report).filter(Report.user_id == user.id, Report.status == "ready").count()
    people = db.query(Share).filter(Share.grantor_id == user.id, Share.grantee_id.isnot(None)).count()
    caring = db.query(Share).filter(Share.grantee_id == user.id).count()
    due = [s for m in meds["meds"] for s in m["today"] if s["due"] and not s["taken"]]
    plan = [
        {"key": "mind", "route": "/mind", "title": "Do today's MindCheck", "sub": "Four short tasks, about 3 minutes", "done": len(cog["done_today"]) >= 2},
        {"key": "voice", "route": "/voice", "title": "Record a voice check-in", "sub": "45 seconds, on this device", "done": voice["done_today"]},
        {"key": "body", "route": "/body", "title": "Log last night's sleep", "sub": "Or sync your watch", "done": body["logged_today"]},
    ]
    if meds["meds"]:
        plan.append({"key": "meds", "route": "/family", "title": "Take your medicines", "sub": f"{len(due)} dose(s) due now" if due else "All doses so far are logged",
                     "done": not due})
    if not reports:
        plan.append({"key": "reports", "route": "/reports", "title": "Upload a lab report", "sub": "Adds lab factors to your score", "done": False})
    modules = {
        "reports": f"{reports} report(s)" if reports else "No reports yet",
        "mind": f"{cog['streak']}-day streak" if cog["streak"] else (f"{cog['total_sessions']} sessions" if cog["total_sessions"] else "Start your baseline"),
        "voice": f"{voice['count']} check-ins" if voice["count"] else "No check-ins yet",
        "body": f"{body['week']['sleep_hours']} h sleep" if body["week"]["sleep_hours"] is not None else "No sleep data yet",
        "family": (f"{people} people linked" if people else f"Caring for {caring}" if caring else "Invite someone"),
        "risk": f"{rk['load']:g} of {rk['total']} points" if rk["known_weight"] else "Answer 11 questions",
        "home": f"{next(s['label'] for s in home['scenes'] if s['key'] == home['scene'])} scene",
        "verse": f"Suggested: {cog['weakest']['label'].lower()}" if cog["weakest"] else "Memory palace",
        "clinic": "Clinician view on" if d.profile.is_clinician else "Share with your doctor",
        "twin": "Try a what-if",
    }
    return {"score": ov, "plan": plan, "modules": modules, "alerts": _alerts(d, ctx, home), "is_clinician": d.profile.is_clinician,
            "caring_for": caring, "name": user.display_name}


# ================================================================ P1 MindCheck (and P7 sessions)
class SessionIn(BaseModel):
    task: str = Field(pattern="^(recall|pattern|stroop|trails|palace)$")
    metrics: Dict[str, Any]
    platform: str = Field(default="web", pattern="^(web|ios|android)$")
    day: Optional[str] = None


class ModeIn(BaseModel):
    mode: str = Field(pattern="^(student|standard|senior)$")


@router.get("/mind/summary")
def mind_summary(platform: Optional[str] = None, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    return signals.cog_summary(signals.load(db, user), ctx.day, platform)


@router.post("/mind/sessions")
def mind_session(body: SessionIn, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = signals.get_profile(db, user.id)
    try:
        s = scoring.score_task(body.task, body.metrics, p.mind_mode)
    except (TypeError, ValueError):
        raise HTTPException(422, "These task results could not be scored.")
    row = CogSession(user_id=user.id, day=_day(body.day, ctx), task=body.task, domain=scoring.TASK_DOMAIN[body.task], score=s,
                     metrics=body.metrics, platform=body.platform, mode=p.mind_mode, score_version=scoring.SCORE_VERSION)
    db.add(row)
    db.commit()
    summary = signals.cog_summary(signals.load(db, user), ctx.day, body.platform)
    t = next(t for t in summary["tasks"] if t["task"] == body.task)
    return {"score": s, "task": t, "streak": summary["streak"], "done_today": summary["done_today"]}


@router.patch("/mind/mode")
def mind_mode(body: ModeIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = signals.get_profile(db, user.id)
    p.mind_mode = body.mode
    db.commit()
    return {"mode": p.mind_mode}


# ================================================================ P2 VoiceSense
class VoiceIn(BaseModel):
    features: Dict[str, float]
    mood: Optional[int] = Field(default=None, ge=1, le=5)
    energy: Optional[int] = Field(default=None, ge=1, le=5)
    source: str = Field(default="mic", pattern="^(mic|typed)$")
    day: Optional[str] = None


VOICE_ALLOWED = {"duration_s", "speech_ratio", "pause_count", "mean_pause_s", "wpm", "ttr", "fillers"}


@router.get("/voice/summary")
def voice_summary(ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    return signals.voice_summary(signals.load(db, user), ctx.day)


@router.post("/voice/checkins")
def voice_checkin(body: VoiceIn, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    feats = {k: round(float(v), 3) for k, v in body.features.items() if k in VOICE_ALLOWED}   # numbers only, nothing else is kept
    if not feats:
        raise HTTPException(422, "No voice features were sent.")
    db.add(VoiceCheckin(user_id=user.id, day=_day(body.day, ctx), features=feats, mood=body.mood, energy=body.energy, source=body.source))
    db.commit()
    return signals.voice_summary(signals.load(db, user), ctx.day)


# ================================================================ P3 BodySync
class BodyIn(BaseModel):
    day: Optional[str] = None
    sleep_hours: Optional[float] = Field(default=None, ge=0, le=16)
    steps: Optional[int] = Field(default=None, ge=0, le=80000)
    stress: Optional[int] = Field(default=None, ge=1, le=5)
    resting_hr: Optional[float] = Field(default=None, ge=30, le=160)


@router.get("/body/summary")
def body_summary(ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    return signals.body_summary(signals.load(db, user), ctx.day)


@router.post("/body/days")
def body_day(body: BodyIn, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    day = _day(body.day, ctx)
    row = db.query(BodyDay).filter(BodyDay.user_id == user.id, BodyDay.day == day).first()
    if not row:
        row = BodyDay(user_id=user.id, day=day)
        db.add(row)
    for k in ("sleep_hours", "steps", "stress", "resting_hr"):
        v = getattr(body, k)
        if v is not None:
            setattr(row, k, v)
    row.source = "manual"
    db.commit()
    return signals.body_summary(signals.load(db, user), ctx.day)


@router.post("/body/simulate")
def body_simulate(days: int = Query(default=14, ge=1, le=60), ctx: Ctx = Depends(), user: User = Depends(current_user),
                  db: Session = Depends(get_db)):
    """Stands in for a HealthKit / Health Connect sync: fills days that have no data with made-up readings."""
    have = {b.day for b in db.query(BodyDay).filter(BodyDay.user_id == user.id).all()}
    rng, added = random.Random(), 0
    for ago in range(days - 1, -1, -1):
        day = ctx.day - timedelta(days=ago)
        if day in have:
            continue
        db.add(BodyDay(user_id=user.id, day=day, sleep_hours=round(max(4, rng.gauss(6.9, 0.7)), 1), steps=int(max(1200, rng.gauss(6400, 1600))),
                       resting_hr=round(rng.gauss(64, 3)), hrv_ms=round(rng.gauss(41, 5)), stress=min(5, max(1, round(rng.gauss(2.4, 0.8)))),
                       source="simulated"))
        added += 1
    db.commit()
    return {"added": added, **signals.body_summary(signals.load(db, user), ctx.day)}


# ================================================================ P4 FamilyCircle
class InviteIn(BaseModel):
    role: str = Field(default="caregiver", pattern="^(caregiver|clinician)$")
    scopes: List[str]
    label: Optional[str] = Field(default=None, max_length=60)


class AcceptIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)


class MedIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    dose: Optional[str] = Field(default=None, max_length=40)
    times: List[str] = Field(min_length=1, max_length=6)


class MedLogIn(BaseModel):
    slot: str = Field(pattern=r"^\d\d:\d\d$")
    taken: bool = True


class MemoryIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    story: str = Field(min_length=1, max_length=4000)
    year: Optional[int] = Field(default=None, ge=1900, le=2100)
    people: Optional[str] = Field(default=None, max_length=160)


def _share_out(db: Session, s: Share, me: str) -> dict:
    other_id = s.grantee_id if s.grantor_id == me else s.grantor_id
    other = db.get(User, other_id) if other_id else None
    return {"id": s.id, "role": s.role, "scopes": s.scopes, "label": s.label, "code": s.code if not s.grantee_id else None,
            "pending": s.grantee_id is None, "name": other.display_name if other else None, "user_id": other_id,
            "created_at": s.created_at.isoformat()}


def digest(db: Session, d: signals.Data, ctx: Ctx, scopes: list) -> dict:
    """Trend-level view of one person, cut down to the scopes they agreed to. No raw values."""
    out: dict = {"name": d.user.display_name, "scopes": scopes, "as_of": ctx.day.isoformat()}
    if "score" in scopes:
        ov = signals.overview(d, ctx.day)
        out["score"] = {"total": ov["total"], "delta_week": ov["delta_week"], "history": ov["history"]}
    if "cognition" in scopes:
        cog = signals.cog_summary(d, ctx.day)
        week = ctx.day - timedelta(days=7)
        out["cognition"] = {"streak": cog["streak"], "days_this_week": len({s.day for s in d.cog if s.day > week}),
                            "domains": [{"label": t["label"], "flag": t["flag"]} for t in cog["tasks"] if t["sessions"]]}
    if "voice" in scopes:
        v = signals.voice_summary(d, ctx.day)
        out["voice"] = {"checkins": v["count"], "mood_week": v["mood_week"],
                        "status": "changed" if any(f["flag"] == "changed" for f in v["features"]) else "building" if v["building"] else "steady"}
    body = signals.body_summary(d, ctx.day)
    if "sleep" in scopes:
        out["sleep"] = {"week": body["week"]["sleep_hours"], "previous_week": body["previous_week"]["sleep_hours"]}
    if "activity" in scopes:
        out["activity"] = {"week": body["week"]["steps"], "previous_week": body["previous_week"]["steps"]}
    if "medication" in scopes:
        m = signals.med_summary(d, ctx.day, ctx.hhmm)
        out["medication"] = {"adherence_7d": m["adherence_7d"], "missed_today": m["missed_today"], "missed_days": m["missed_days"],
                             "count": len(m["meds"])}
    if "reports" in scopes:
        reps = db.query(Report).filter(Report.user_id == d.user.id, Report.status == "ready").all()
        latest = max(reps, key=lambda r: r.collected_on or r.created_at.date(), default=None)
        out["reports"] = {"count": len(reps), "latest": (latest.collected_on or latest.created_at.date()).isoformat() if latest else None,
                          "flagged_latest": latest.flagged_count if latest else None, "urgent_latest": latest.has_critical if latest else None}
    home = None
    if "home" in scopes:
        home = _home(db, d.user.id, d.profile, ctx)
        out["home"] = {"rooms": [{"room": r["room"], "last": r["last"]} for r in home["rooms"]], "scene": home["scene"]}
    out["alerts"] = _alerts(d, ctx, home, scopes)
    return out


def _share_or_403(db: Session, grantee: User, grantor_id: str, role: Optional[str] = None) -> Share:
    q = db.query(Share).filter(Share.grantor_id == grantor_id, Share.grantee_id == grantee.id)
    if role:
        q = q.filter(Share.role == role)
    s = q.first()
    if not s:
        raise HTTPException(403, "This person has not shared their data with you.")
    return s


def _audit(db: Session, actor: User, subject_id: str, action: str, role: str) -> None:
    db.add(AuditLog(actor_id=actor.id, actor_name=actor.display_name, subject_id=subject_id, action=action, role=role))
    db.commit()


@router.get("/family")
def family(user: User = Depends(current_user), db: Session = Depends(get_db)):
    given = db.query(Share).filter(Share.grantor_id == user.id).order_by(Share.created_at).all()
    got = db.query(Share).filter(Share.grantee_id == user.id).order_by(Share.created_at).all()
    return {"given": [_share_out(db, s, user.id) for s in given], "received": [_share_out(db, s, user.id) for s in got],
            "scopes": SCOPES}


@router.post("/family/invites")
def invite(body: InviteIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    scopes = [s for s in SCOPES if s in body.scopes]
    if not scopes:
        raise HTTPException(422, "Choose at least one thing to share.")
    s = Share(grantor_id=user.id, role=body.role, scopes=scopes, label=body.label, code=new_code())
    db.add(s)
    db.commit()
    return _share_out(db, s, user.id)


@router.post("/family/accept")
def accept(body: AcceptIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = db.query(Share).filter(Share.code == body.code.strip().upper(), Share.grantee_id.is_(None)).first()
    if not s:
        raise HTTPException(404, "That code was not found, or it has already been used.")
    if s.grantor_id == user.id:
        raise HTTPException(400, "This is your own code. Give it to the person you want to share with.")
    if s.role == "clinician" and not signals.get_profile(db, user.id).is_clinician:
        raise HTTPException(403, "This code is for a clinician. Turn on the clinician view in NeuroClinic first.")
    s.grantee_id = user.id
    db.commit()
    return _share_out(db, s, user.id)


@router.delete("/family/shares/{share_id}")
def revoke(share_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = db.get(Share, share_id)
    if not s or user.id not in (s.grantor_id, s.grantee_id):
        raise HTTPException(404, "Not found")
    db.delete(s)
    db.commit()
    return {"deleted": True}


@router.get("/family/preview")
def preview(scopes: str = "", ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Exactly what someone would see if you shared these scopes with them."""
    chosen = [s for s in SCOPES if s in scopes.split(",")]
    return digest(db, signals.load(db, user), ctx, chosen)


@router.get("/family/digest/{grantor_id}")
def family_digest(grantor_id: str, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = _share_or_403(db, user, grantor_id)
    out = digest(db, signals.load(db, db.get(User, grantor_id)), ctx, s.scopes)
    _audit(db, user, grantor_id, "Viewed weekly digest", s.role)
    return out


@router.get("/meds")
def meds(ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    return signals.med_summary(signals.load(db, user), ctx.day, ctx.hhmm)


@router.post("/meds")
def add_med(body: MedIn, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    times = sorted({t for t in body.times if len(t) == 5 and t[2] == ":" and t.replace(":", "").isdigit() and t < "24:00"})
    if not times:
        raise HTTPException(422, "Times must look like 08:00.")
    db.add(Medication(user_id=user.id, name=body.name.strip(), dose=body.dose, times=times))
    db.commit()
    return signals.med_summary(signals.load(db, user), ctx.day, ctx.hhmm)


@router.delete("/meds/{med_id}")
def delete_med(med_id: str, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = db.get(Medication, med_id)
    if not m or m.user_id != user.id:
        raise HTTPException(404, "Not found")
    db.query(MedLog).filter(MedLog.med_id == med_id, MedLog.user_id == user.id).delete()
    db.delete(m)
    db.commit()
    return signals.med_summary(signals.load(db, user), ctx.day, ctx.hhmm)


@router.post("/meds/{med_id}/log")
def log_med(med_id: str, body: MedLogIn, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = db.get(Medication, med_id)
    if not m or m.user_id != user.id or body.slot not in m.times:
        raise HTTPException(404, "Not found")
    row = db.query(MedLog).filter(MedLog.med_id == med_id, MedLog.user_id == user.id, MedLog.day == ctx.day, MedLog.slot == body.slot).first()
    if row:
        row.taken = body.taken
    else:
        db.add(MedLog(user_id=user.id, med_id=med_id, day=ctx.day, slot=body.slot, taken=body.taken))
    db.commit()
    return signals.med_summary(signals.load(db, user), ctx.day, ctx.hhmm)


def _memory(m: Memory) -> dict:
    return {"id": m.id, "title": m.title, "story": m.story, "year": m.year, "people": m.people}


@router.get("/memories")
def memories(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [_memory(m) for m in db.query(Memory).filter(Memory.user_id == user.id).order_by(Memory.year, Memory.created_at).all()]


@router.post("/memories")
def add_memory(body: MemoryIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = Memory(user_id=user.id, title=body.title.strip(), story=body.story.strip(), year=body.year, people=body.people)
    db.add(m)
    db.commit()
    return _memory(m)


@router.delete("/memories/{memory_id}")
def delete_memory(memory_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = db.get(Memory, memory_id)
    if not m or m.user_id != user.id:
        raise HTTPException(404, "Not found")
    db.delete(m)
    db.commit()
    return {"deleted": True}


# ================================================================ P5 NeuroRisk
class AnswersIn(BaseModel):
    answers: Dict[str, str]
    birth_year: Optional[int] = Field(default=None, ge=1900, le=2100)


@router.get("/risk")
def get_risk(ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    d = signals.load(db, user)
    return {**signals.risk_summary(d, ctx.day), "birth_year": d.profile.birth_year}


@router.put("/risk/answers")
def put_risk(body: AnswersIn, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = signals.get_profile(db, user.id)
    merged = dict(p.risk_answers or {})
    for k, v in body.answers.items():
        if k in risk.QUESTIONS and v in ("yes", "no", "managed"):
            merged[k] = v
        elif k in risk.QUESTIONS and v == "unknown":
            merged.pop(k, None)
    p.risk_answers = merged
    if body.birth_year:
        p.birth_year = body.birth_year
    db.commit()
    d = signals.load(db, user)
    return {**signals.risk_summary(d, ctx.day), "birth_year": d.profile.birth_year}


# ================================================================ P6 HomeAware
class SceneIn(BaseModel):
    scene: str = Field(pattern="^(focus|wind_down|sleep|workout)$")


class SimIn(BaseModel):
    scenario: str = Field(pattern="^(normal|quiet|fall|night_door|reset)$")


class EventIn(BaseModel):
    room: str = Field(max_length=20)
    sensor: str = Field(pattern="^(motion|door|power|fall)$")
    value: str = Field(default="on", max_length=20)
    at: Optional[datetime] = None


class EventsIn(BaseModel):
    events: List[EventIn] = Field(min_length=1, max_length=200)


@router.get("/home")
def get_home(ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _home(db, user.id, signals.get_profile(db, user.id), ctx)


@router.post("/home/scene")
def set_scene(body: SceneIn, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = signals.get_profile(db, user.id)
    p.home_state = {**(p.home_state or {}), "scene": body.scene}
    db.commit()
    return _home(db, user.id, p, ctx)


@router.post("/home/simulate")
def simulate_home(body: SimIn, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    """The simulated home has its own clock, so a scenario shows the same thing at any real time of day."""
    p = signals.get_profile(db, user.id)
    start = utc_at(ctx.day, "00:00", ctx.tz)
    db.query(HomeEvent).filter(HomeEvent.user_id == user.id, HomeEvent.source == "simulated", HomeEvent.at >= start).delete()
    state = dict(p.home_state or {})
    add = lambda hhmm, room, sensor: db.add(HomeEvent(user_id=user.id, at=utc_at(ctx.day, hhmm, ctx.tz), room=room, sensor=sensor, value="on"))  # noqa: E731
    if body.scenario == "reset":
        state.pop("sim_time", None)
    else:
        state["sim_time"] = "12:40"
        morning = [e for e in ROUTINE if e[0] <= "12:40"]
        if body.scenario == "quiet":
            morning = [e for e in morning if e[1] in ("bedroom", "bathroom")]
        for hhmm, room, sensor in morning:
            add(hhmm, room, sensor)
        if body.scenario == "fall":
            add("12:31", "bathroom", "fall")
        if body.scenario == "night_door":
            add("02:40", "door", "door")
    p.home_state = state
    db.commit()
    return _home(db, user.id, p, ctx)


@router.post("/home/events")
def hub_events(body: EventsIn, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Webhook for a real home hub (see edge/home-hub). The simulator clock is switched off once real events arrive."""
    for e in body.events:
        db.add(HomeEvent(user_id=user.id, room=e.room, sensor=e.sensor, value=e.value, source="hub",
                         at=e.at or datetime.now(timezone.utc)))
    p = signals.get_profile(db, user.id)
    state = dict(p.home_state or {})
    state.pop("sim_time", None)
    p.home_state = state
    db.commit()
    return {"stored": len(body.events)}


# ================================================================ P8 NeuroClinic
class EnableIn(BaseModel):
    on: bool


def clinical_summary(db: Session, d: signals.Data, ctx: Ctx, scopes: list) -> dict:
    out = digest(db, d, ctx, scopes)
    out["birth_year"] = d.profile.birth_year
    points = []
    if "cognition" in scopes:
        cog = signals.cog_summary(d, ctx.day)
        out["cognition_detail"] = [{"label": t["label"], "now": t["now"], "baseline": t["baseline"]["mean"] if t["baseline"] else None,
                                    "flag": t["flag"], "sessions": t["sessions"], "history": t["history"][-21:]} for t in cog["tasks"] if t["sessions"]]
        points += [f"{t['label']}: recent {t['now']} vs personal baseline {t['baseline']['mean']} (self-administered, unvalidated task)."
                   for t in cog["tasks"] if t["flag"] == "lower"]
    if "voice" in scopes:
        v = signals.voice_summary(d, ctx.day)
        out["voice_detail"] = v["features"]
        points += [f"Voice: {f['label'].lower()} moved from {f['baseline']} to {f['recent']}." for f in v["features"] if f["flag"] == "changed"]
    if "sleep" in scopes and out.get("sleep", {}).get("week") is not None and out["sleep"]["week"] < 6.5:
        points.append(f"Sleep averaged {out['sleep']['week']} h this week (previous week {out['sleep']['previous_week']} h).")
    if "medication" in scopes and out.get("medication", {}).get("adherence_7d") is not None and out["medication"]["adherence_7d"] < 90:
        points.append(f"Medication doses logged: {out['medication']['adherence_7d']}% over 7 days.")
    if "reports" in scopes:
        labs = signals.latest_labs(d, ctx.day)
        out["labs"] = [{"name": v.name, "value": v.value, "unit": v.unit, "status": v.status, "ref_low": v.ref_low, "ref_high": v.ref_high,
                        "date": (v.collected_on.isoformat() if v.collected_on else None)} for v in labs.values() if v.status != "unverified"]
        points += [f"{v.name} {v.value:g} {v.unit} ({v.status.replace('_', ' ')})." for v in labs.values() if v.status not in ("normal", "unverified", "unknown")]
        rk = signals.risk_summary(d, ctx.day)
        out["risk"] = {"load": rk["load"], "total": rk["total"], "present": [f["label"] for f in rk["factors"] if (f["level"] or 0) > 0]}
    out["points"] = points
    out["disclaimer"] = ("Patient-generated wellness data from a prototype. Scores are not validated clinical instruments "
                         "and must not be used on their own for diagnosis or treatment decisions.")
    return out


@router.get("/clinic")
def clinic(ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = signals.get_profile(db, user.id)
    patients = []
    if p.is_clinician:
        for s in db.query(Share).filter(Share.grantee_id == user.id, Share.role == "clinician").all():
            u = db.get(User, s.grantor_id)
            if not u:
                continue
            d = signals.load(db, u)
            sc = signals.overview(d, ctx.day)
            patients.append({"id": u.id, "name": u.display_name, "birth_year": d.profile.birth_year, "scopes": s.scopes,
                             "score": sc["total"] if "score" in s.scopes else None,
                             "delta_week": sc["delta_week"] if "score" in s.scopes else None,
                             "alerts": len(_alerts(d, ctx, None, s.scopes)), "share_id": s.id})
    mine = db.query(Share).filter(Share.grantor_id == user.id, Share.role == "clinician").all()
    return {"is_clinician": p.is_clinician, "patients": patients, "my_clinicians": [_share_out(db, s, user.id) for s in mine]}


@router.post("/clinic/enable")
def clinic_enable(body: EnableIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """PROTOTYPE: anyone can switch the clinician view on. Production needs licence verification."""
    p = signals.get_profile(db, user.id)
    p.is_clinician = body.on
    db.commit()
    return {"is_clinician": p.is_clinician}


@router.get("/clinic/patients/{patient_id}/summary")
def patient_summary(patient_id: str, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = _share_or_403(db, user, patient_id, "clinician")
    out = clinical_summary(db, signals.load(db, db.get(User, patient_id)), ctx, s.scopes)
    _audit(db, user, patient_id, "Opened pre-visit summary", "clinician")
    return out


@router.get("/clinic/patients/{patient_id}/fhir")
def patient_fhir(patient_id: str, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = _share_or_403(db, user, patient_id, "clinician")
    b = fhir.bundle(signals.load(db, db.get(User, patient_id)), ctx.day, s.scopes)
    _audit(db, user, patient_id, "Exported FHIR bundle", "clinician")
    return JSONResponse(b, media_type="application/fhir+json", headers={"Content-Disposition": 'attachment; filename="neurolife-fhir-bundle.json"'})


@router.get("/me/fhir")
def my_fhir(ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    b = fhir.bundle(signals.load(db, user), ctx.day, SCOPES)
    return JSONResponse(b, media_type="application/fhir+json", headers={"Content-Disposition": 'attachment; filename="neurolife-fhir-bundle.json"'})


@router.get("/audit")
def audit(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Who has looked at my data, newest first. Rows are only ever added."""
    rows = db.query(AuditLog).filter(AuditLog.subject_id == user.id).order_by(AuditLog.at.desc()).limit(50).all()
    return [{"at": r.at.isoformat(), "who": r.actor_name or "Someone", "role": r.role, "action": r.action} for r in rows]


# ================================================================ P9 Digital Twin
class TwinIn(BaseModel):
    changes: Dict[str, Any]


@router.get("/twin")
def get_twin(ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    return signals.twin(signals.load(db, user), ctx.day)


@router.post("/twin/simulate")
def simulate_twin(body: TwinIn, ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    return signals.twin(signals.load(db, user), ctx.day, body.changes)


@router.get("/twin/federated")
def twin_federated(user: User = Depends(current_user)):
    return federated.run()


# ================================================================ 3D Brain Map
@router.get("/brain")
def brain_map(ctx: Ctx = Depends(), user: User = Depends(current_user), db: Session = Depends(get_db)):
    return brain.brain_map(signals.load(db, user), ctx.day)


# ================================================================ account hooks
def purge_user(db: Session, uid: str) -> None:
    """Called when an account is deleted: remove every row of phases 1-9 that belongs to the user."""
    for model in USER_TABLES:
        db.query(model).filter(model.user_id == uid).delete()
    db.query(Profile).filter(Profile.user_id == uid).delete()
    db.query(Share).filter(or_(Share.grantor_id == uid, Share.grantee_id == uid)).delete(synchronize_session=False)
    db.query(AuditLog).filter(AuditLog.subject_id == uid).delete()


def export_user(db: Session, user: User) -> dict:
    d = signals.load(db, user)
    return {
        "mindcheck_sessions": [{"day": s.day.isoformat(), "task": s.task, "score": s.score, "metrics": s.metrics, "platform": s.platform,
                                "mode": s.mode, "score_version": s.score_version} for s in d.cog],
        "voice_checkins": [{"day": v.day.isoformat(), "features": v.features, "mood": v.mood, "energy": v.energy, "source": v.source} for v in d.voice],
        "body_days": [{"day": b.day.isoformat(), "sleep_hours": b.sleep_hours, "steps": b.steps, "resting_hr": b.resting_hr, "hrv_ms": b.hrv_ms,
                       "stress": b.stress, "source": b.source} for b in d.body],
        "medications": [{"name": m.name, "dose": m.dose, "times": m.times} for m in d.meds],
        "medication_log": [{"day": l.day.isoformat(), "slot": l.slot, "taken": l.taken} for l in d.medlogs],
        "memories": [_memory(m) for m in db.query(Memory).filter(Memory.user_id == user.id).all()],
        "risk_answers": d.profile.risk_answers, "mind_mode": d.profile.mind_mode, "birth_year": d.profile.birth_year,
        "sharing": [{"role": s.role, "scopes": s.scopes, "label": s.label, "accepted": s.grantee_id is not None}
                    for s in db.query(Share).filter(Share.grantor_id == user.id).all()],
        "access_log": [{"at": r.at.isoformat(), "who": r.actor_name, "role": r.role, "action": r.action}
                       for r in db.query(AuditLog).filter(AuditLog.subject_id == user.id).all()],
        "home_events": db.query(HomeEvent).filter(HomeEvent.user_id == user.id).count(),
    }
