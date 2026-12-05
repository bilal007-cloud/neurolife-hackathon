"""Turns a user's rows into the summaries each module shows, and into the Brain Health Score.

Everything takes an `as_of` date, so the same code produces today's view, last week's view
(for "what changed") and the weekly history line.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from statistics import mean, median
from typing import Optional

from sqlalchemy.orm import Session

from ..db import LabValue, Report, User
from . import risk, scoring
from .models import BodyDay, CogSession, HomeEvent, Medication, MedLog, Profile, VoiceCheckin

VOICE_KEYS = [("mean_pause_s", "Pause length", +1), ("speech_ratio", "Time spent speaking", -1),
              ("wpm", "Speaking rate", -1), ("ttr", "Word variety", -1)]   # sign: direction that is "adverse"
LAB_POINTS = {"normal": 100, "high": 55, "low": 55, "critical_high": 0, "critical_low": 0}


def today() -> date:
    return datetime.now(timezone.utc).date()


def get_profile(db: Session, uid: str) -> Profile:
    p = db.get(Profile, uid)
    if not p:
        p = Profile(user_id=uid, risk_answers={}, home_state={})
        db.add(p)
        db.commit()
    return p


@dataclass
class Data:
    user: User
    profile: Profile
    cog: list = field(default_factory=list)
    voice: list = field(default_factory=list)
    body: list = field(default_factory=list)
    labs: list = field(default_factory=list)       # (collected date, LabValue)
    meds: list = field(default_factory=list)
    medlogs: list = field(default_factory=list)


def load(db: Session, user: User) -> Data:
    uid = user.id
    d = Data(user=user, profile=get_profile(db, uid))
    d.cog = db.query(CogSession).filter(CogSession.user_id == uid).order_by(CogSession.day, CogSession.id).all()
    d.voice = db.query(VoiceCheckin).filter(VoiceCheckin.user_id == uid).order_by(VoiceCheckin.day, VoiceCheckin.id).all()
    d.body = db.query(BodyDay).filter(BodyDay.user_id == uid).order_by(BodyDay.day).all()
    d.meds = db.query(Medication).filter(Medication.user_id == uid).all()
    d.medlogs = db.query(MedLog).filter(MedLog.user_id == uid).all()
    rows = (db.query(LabValue, Report).join(Report, Report.id == LabValue.report_id)
            .filter(LabValue.user_id == uid, Report.status == "ready").all())
    d.labs = sorted(((v.collected_on or r.collected_on or r.created_at.date(), v) for v, r in rows), key=lambda t: (t[0], t[1].id))
    return d


# ---------------------------------------------------------------- labs (P0)
def latest_labs(d: Data, as_of: date) -> dict:
    out = {}
    for day, v in d.labs:
        if day <= as_of:
            out[v.analyte_key] = v
    return out


def labs_pillar(d: Data, as_of: date) -> Optional[float]:
    pts = []
    for v in latest_labs(d, as_of).values():
        if v.status in LAB_POINTS:
            p = LAB_POINTS[v.status]
            if v.status in ("high", "low") and (v.deviation_pct or 0) < 15:
                p = 75
            pts.append(p)
    return round(mean(pts), 1) if len(pts) >= 3 else None


# ---------------------------------------------------------------- cognition (P1, P7)
def cog_summary(d: Data, as_of: date, platform: Optional[str] = None) -> dict:
    rows = [s for s in d.cog if s.day <= as_of]
    platform = platform or (rows[-1].platform if rows else "web")
    tasks = []
    for task, domain in scoring.TASK_DOMAIN.items():
        mine = [s for s in rows if s.task == task]
        if not mine:
            tasks.append({"task": task, "domain": domain, "label": scoring.DOMAIN_LABEL[domain], "sessions": 0, "now": None,
                          "baseline": None, "flag": "none", "history": [], "last_day": None})
            continue
        per_day = {}
        for s in mine:
            per_day.setdefault(s.day, []).append(s.score)
        days = sorted(per_day)
        hist = [{"day": dd.isoformat(), "score": round(mean(per_day[dd]), 1)} for dd in days]
        same = [s for s in mine if s.platform == platform] or mine       # baselines are per platform
        first = same[0].day
        base = scoring.baseline([s.score for s in same if s.day < first + timedelta(days=scoring.BASELINE_DAYS)])
        recent = [s.score for s in same if s.day > as_of - timedelta(days=7)]
        now = round(mean(recent), 1) if recent else round(mean([s.score for s in mine[-3:]]), 1)
        base_days = len({s.day for s in same if s.day < first + timedelta(days=scoring.BASELINE_DAYS)})
        in_baseline = as_of < first + timedelta(days=scoring.BASELINE_DAYS)
        tasks.append({"task": task, "domain": domain, "label": scoring.DOMAIN_LABEL[domain], "sessions": len(mine), "now": now,
                      "baseline": base, "flag": "building" if in_baseline or not base else "quiet" if len(recent) < 3 else scoring.change_flag(recent, base),
                      "baseline_days": base_days, "history": hist[-45:], "last_day": days[-1].isoformat()})
    done_days = {s.day for s in rows}
    streak, cur = 0, as_of if as_of in done_days else as_of - timedelta(days=1)
    while cur in done_days:
        streak, cur = streak + 1, cur - timedelta(days=1)
    scored = [t for t in tasks if t["now"] is not None]
    core = [t for t in scored if t["task"] != "palace"] or scored
    weakest = min(core, key=lambda t: t["now"]) if core else None
    return {
        "platform": platform, "mode": d.profile.mind_mode, "score_version": scoring.SCORE_VERSION,
        "tasks": tasks, "streak": streak, "total_sessions": len(rows),
        "done_today": sorted({s.task for s in rows if s.day == as_of}),
        "pillar": round(mean(t["now"] for t in scored), 1) if scored else None,
        "weakest": {"task": weakest["task"], "domain": weakest["domain"], "label": weakest["label"]} if weakest else None,
        "baseline_days_needed": scoring.BASELINE_DAYS,
    }


# ---------------------------------------------------------------- voice (P2)
def voice_summary(d: Data, as_of: date) -> dict:
    rows = [v for v in d.voice if v.day <= as_of]
    series = [{"day": v.day.isoformat(), "mood": v.mood, "energy": v.energy, "source": v.source,
               **{k: v.features.get(k) for k, _, _ in VOICE_KEYS}} for v in rows[-45:]]
    feats, adverse = [], 0.0
    first = rows[0].day if rows else as_of
    base_rows = [v for v in rows if v.day < first + timedelta(days=scoring.BASELINE_DAYS)]
    recent_rows = [v for v in rows if v.day > as_of - timedelta(days=7)]
    building = len(base_rows) < 3 or as_of < first + timedelta(days=scoring.BASELINE_DAYS)
    for key, label, sign in VOICE_KEYS:
        vals = [v.features[key] for v in base_rows if v.features.get(key) is not None]
        b = {"mean": round(mean(vals), 0 if mean(vals) >= 20 else 2)} if len(vals) >= 3 else None
        rec = [v.features[key] for v in recent_rows if v.features.get(key) is not None]
        flag, z = "building", None
        if b and len(rec) >= 3 and not building:
            unit = max(abs(b["mean"]) * 0.12, 0.01)                   # one unit = a 12% move from the personal baseline
            z = round((median(rec) - b["mean"]) / unit * sign, 2)     # positive = the adverse direction
            flag = "changed" if z >= 1.25 else "steady"
            adverse += max(0.0, z - 0.5)
        feats.append({"key": key, "label": label, "baseline": b["mean"] if b else None,
                      "recent": round(median(rec), 0 if median(rec) >= 20 else 2) if rec else None, "flag": flag, "z": z})
    pillar = None if len(rows) < 3 else round(scoring.clamp(92 - 10 * adverse), 1)
    moods = [v.mood for v in recent_rows if v.mood]
    return {"count": len(rows), "series": series, "features": feats, "building": building, "pillar": pillar,
            "done_today": bool(rows and rows[-1].day == as_of), "last_day": rows[-1].day.isoformat() if rows else None,
            "mood_week": round(mean(moods), 1) if moods else None,
            "privacy": "Only the numbers below are stored. Your recording and your words never leave this device."}


# ---------------------------------------------------------------- body (P3)
def body_summary(d: Data, as_of: date) -> dict:
    rows = [b for b in d.body if b.day <= as_of]
    week = [b for b in rows if b.day > as_of - timedelta(days=7)]
    prev = [b for b in rows if as_of - timedelta(days=14) < b.day <= as_of - timedelta(days=7)]

    def avg(rs, attr):
        vals = [getattr(b, attr) for b in rs if getattr(b, attr) is not None]
        return round(mean(vals), 1) if vals else None

    sleep, steps, stress = avg(week, "sleep_hours"), avg(week, "steps"), avg(week, "stress")
    cog_by_day = {}
    for s in d.cog:
        if s.day <= as_of and s.task != "palace":
            cog_by_day.setdefault(s.day, []).append(s.score)
    pairs = [(b.sleep_hours, mean(cog_by_day[b.day])) for b in rows if b.sleep_hours is not None and b.day in cog_by_day]
    r = scoring.pearson([p[0] for p in pairs], [p[1] for p in pairs])
    good = [c for h, c in pairs if h >= 7]
    short = [c for h, c in pairs if h < 6.5]
    link = None
    if r is not None and len(good) >= 3 and len(short) >= 3:
        link = {"r": r, "n": len(pairs), "after_good": round(mean(good), 1), "after_short": round(mean(short), 1),
                "diff": round(mean(good) - mean(short), 1)}
    nudges = []
    if sleep is not None and sleep < 6.5:
        nudges.append({"key": "wind_down", "title": "Protect tonight's sleep",
                       "text": f"You averaged {sleep} hours this week. Try the Wind-down scene 45 minutes before bed."})
    if link and link["diff"] >= 3:
        nudges.append({"key": "sleep_link", "title": "Sleep shows up in your scores",
                       "text": f"Your MindCheck scores average {link['diff']} points higher after 7+ hours of sleep."})
    if steps is not None and steps < 5000:
        nudges.append({"key": "walk", "title": "Add a short walk", "text": f"About {round(steps):,} steps a day this week. A 15-minute walk adds roughly 1,500."})
    if stress is not None and stress >= 3.5:
        nudges.append({"key": "breathe", "title": "Take two minutes to breathe", "text": "Stress has been high this week. Try the guided breathing below."})
    return {
        "days": [{"day": b.day.isoformat(), "sleep_hours": b.sleep_hours, "steps": b.steps, "resting_hr": b.resting_hr,
                  "hrv_ms": b.hrv_ms, "stress": b.stress, "source": b.source} for b in rows[-30:]],
        "week": {"sleep_hours": sleep, "steps": steps, "stress": stress, "resting_hr": avg(week, "resting_hr"), "hrv_ms": avg(week, "hrv_ms")},
        "previous_week": {"sleep_hours": avg(prev, "sleep_hours"), "steps": avg(prev, "steps")},
        "sleep_pillar": scoring.sleep_score(sleep) if sleep is not None and len(week) >= 2 else None,
        "activity_pillar": scoring.steps_score(steps) if steps is not None and len(week) >= 2 else None,
        "sleep_link": link, "nudges": nudges, "logged_today": bool(rows and rows[-1].day == as_of),
        "sources": sorted({b.source for b in rows}),
    }


def avg_steps(d: Data, as_of: date) -> Optional[float]:
    vals = [b.steps for b in d.body if as_of - timedelta(days=14) < b.day <= as_of and b.steps is not None]
    return mean(vals) if len(vals) >= 3 else None


# ---------------------------------------------------------------- medication (P4)
def med_summary(d: Data, as_of: date, now_hhmm: str = "23:59") -> dict:
    logs = {(l.med_id, l.day, l.slot): l.taken for l in d.medlogs}
    meds, due, taken, missed_today = [], 0, 0, []
    for m in d.meds:
        if not m.active:
            continue
        slots = [{"slot": s, "taken": logs.get((m.id, as_of, s), False), "due": s <= now_hhmm} for s in m.times]
        for s in slots:
            if s["due"] and not s["taken"]:
                missed_today.append({"med": m.name, "slot": s["slot"]})
        meds.append({"id": m.id, "name": m.name, "dose": m.dose, "times": m.times, "today": slots})
        for back in range(1, 8):
            dd = as_of - timedelta(days=back)
            for s in m.times:
                due += 1
                taken += 1 if logs.get((m.id, dd, s)) else 0
    missed_days = sorted({l.day.isoformat() for l in d.medlogs if not l.taken and as_of - timedelta(days=7) <= l.day < as_of})
    return {"meds": meds, "adherence_7d": round(taken / due * 100) if due else None, "missed_today": missed_today,
            "missed_days": missed_days}


# ---------------------------------------------------------------- risk (P5) and the score
def risk_summary(d: Data, as_of: date, overrides: Optional[dict] = None, steps_override: Optional[float] = None) -> dict:
    steps = steps_override if steps_override is not None else avg_steps(d, as_of)
    return risk.assess(latest_labs(d, as_of), steps, d.profile.risk_answers or {}, overrides)


def pillars(d: Data, as_of: date) -> dict:
    body = body_summary(d, as_of)
    return {"cognition": cog_summary(d, as_of)["pillar"], "labs": labs_pillar(d, as_of), "sleep": body["sleep_pillar"],
            "activity": body["activity_pillar"], "voice": voice_summary(d, as_of)["pillar"],
            "factors": risk_summary(d, as_of)["pillar"]}


def score(d: Data, as_of: date) -> dict:
    return scoring.brain_score(pillars(d, as_of))


def overview(d: Data, as_of: date) -> dict:
    now = score(d, as_of)
    before = score(d, as_of - timedelta(days=7))
    changes = []
    old = {p["key"]: p for p in before["pillars"]}
    for p in now["pillars"]:
        o = old[p["key"]]
        if p["available"] and o["available"] and abs(p["score"] - o["score"]) >= 2:
            changes.append({"key": p["key"], "label": p["label"], "delta": round(p["score"] - o["score"], 1)})
    changes.sort(key=lambda c: -abs(c["delta"]))
    history = []
    for k in range(8, -1, -1):
        s = score(d, as_of - timedelta(days=7 * k))
        if s["total"] is not None:
            history.append({"day": (as_of - timedelta(days=7 * k)).isoformat(), "total": s["total"]})
    return {**now, "delta_week": (now["total"] - before["total"]) if now["total"] is not None and before["total"] is not None else None,
            "changes": changes[:4], "history": history,
            "note": "A wellness score built from your own data. It is not a medical test and it cannot diagnose anything."}


# ---------------------------------------------------------------- twin (P9)
LEVERS = [
    {"key": "sleep_hours", "label": "Sleep each night", "kind": "number", "min": 4, "max": 9.5, "step": 0.5, "unit": "h"},
    {"key": "steps", "label": "Steps each day", "kind": "number", "min": 1000, "max": 12000, "step": 500, "unit": ""},
    {"key": "ldl", "label": "LDL cholesterol back in range", "kind": "toggle"},
    {"key": "diabetes", "label": "HbA1c back in range", "kind": "toggle"},
    {"key": "hearing", "label": "Hearing loss treated", "kind": "toggle"},
    {"key": "hypertension", "label": "Blood pressure controlled", "kind": "toggle"},
    {"key": "social", "label": "Social contact most days", "kind": "toggle"},
    {"key": "smoking", "label": "Stopped smoking", "kind": "toggle"},
    {"key": "vision", "label": "Vision corrected", "kind": "toggle"},
    {"key": "depression", "label": "Low mood treated", "kind": "toggle"},
]


def twin(d: Data, as_of: date, changes: Optional[dict] = None) -> dict:
    changes = changes or {}
    base_p = pillars(d, as_of)
    base_r = risk_summary(d, as_of)
    body = body_summary(d, as_of)
    cur = {"sleep_hours": body["week"]["sleep_hours"], "steps": body["week"]["steps"]}
    levels = {f["key"]: f["level"] for f in base_r["factors"]}
    levers = []
    for lv in LEVERS:
        item = dict(lv)
        if lv["kind"] == "number":
            item["current"] = cur[lv["key"]]
            item["available"] = cur[lv["key"]] is not None
        else:
            item["current"] = bool(levels.get(lv["key"]))          # True = the factor is present today
            item["available"] = bool(levels.get(lv["key"]))
        levers.append(item)

    new_p = dict(base_p)
    overrides = {k: 0.0 for k in ("ldl", "diabetes", "hearing", "hypertension", "social", "smoking", "vision", "depression")
                 if changes.get(k) and levels.get(k)}
    steps_override = None
    if changes.get("sleep_hours") is not None and base_p["sleep"] is not None:
        new_p["sleep"] = scoring.sleep_score(float(changes["sleep_hours"]))
    if changes.get("steps") is not None and base_p["activity"] is not None:
        steps_override = float(changes["steps"])
        new_p["activity"] = scoring.steps_score(steps_override)
    new_r = risk_summary(d, as_of, overrides, steps_override)
    new_p["factors"] = new_r["pillar"]
    labs_now = latest_labs(d, as_of)
    if base_p["labs"] is not None and (changes.get("ldl") or changes.get("diabetes")):
        pts = []
        for key, v in labs_now.items():
            if v.status not in LAB_POINTS:
                continue
            p = LAB_POINTS[v.status]
            if v.status in ("high", "low") and (v.deviation_pct or 0) < 15:
                p = 75
            if (changes.get("ldl") and key in ("ldl", "total_cholesterol")) or (changes.get("diabetes") and key in ("hba1c", "glucose_fasting")):
                p = 100
            pts.append(p)
        new_p["labs"] = round(mean(pts), 1)
    a, b = scoring.brain_score(base_p), scoring.brain_score(new_p)
    delta = (b["total"] - a["total"]) if a["total"] is not None else 0
    return {
        "levers": levers, "current": a["total"], "projected": b["total"], "delta": delta,
        "low": a["total"] + round(delta * 0.4) if a["total"] is not None else None,
        "high": b["total"],
        "pillars": [{"key": k, "label": lab, "before": base_p[k], "after": new_p[k]} for k, lab, _ in scoring.PILLARS],
        "risk": {"before": base_r["load"], "after": new_r["load"], "total": base_r["total"]},
        "note": "This re-runs your own score with the changes you choose. It shows how the score is built, using associations "
                "from population studies. It is not a prediction of your health and not a promise of any outcome.",
    }


# ---------------------------------------------------------------- home (P6)
ROOMS = ["bedroom", "bathroom", "kitchen", "living", "door"]
SCENES = {
    "focus": {"label": "Focus", "lights": 100, "warmth": "cool", "temp_c": 23, "speaker": "off", "lock": True},
    "wind_down": {"label": "Wind-down", "lights": 30, "warmth": "warm", "temp_c": 24, "speaker": "soft", "lock": True},
    "sleep": {"label": "Sleep", "lights": 0, "warmth": "warm", "temp_c": 22, "speaker": "off", "lock": True},
    "workout": {"label": "Brain workout", "lights": 85, "warmth": "neutral", "temp_c": 23, "speaker": "off", "lock": True},
}


def home_summary(events: list, profile: Profile, now_local: datetime) -> dict:
    """events: HomeEvent rows; their `at` is stored in UTC and shown in the user's local time."""
    offset = now_local.utcoffset() or timedelta(0)

    def local(e):
        at = e.at if e.at.tzinfo else e.at.replace(tzinfo=timezone.utc)
        return (at + offset).replace(tzinfo=None)

    evs = sorted(((local(e), e) for e in events), key=lambda t: t[0])
    nl = now_local.replace(tzinfo=None)
    today_evs = [(t, e) for t, e in evs if t.date() == nl.date()]
    rooms = []
    for room in ROOMS:
        last = next((t for t, e in reversed(evs) if e.room == room and e.sensor in ("motion", "door")), None)
        rooms.append({"room": room, "last": last.isoformat(timespec="minutes") if last else None,
                      "today": sum(1 for t, e in today_evs if e.room == room),
                      "active": bool(last and (nl - last) < timedelta(minutes=20))})
    alerts, rules = [], []
    kitchen = any(e.room == "kitchen" for _, e in today_evs)
    after_noon = nl.hour >= 12
    set_up = bool(evs)                 # a home with no sensor events at all has not been set up: stay quiet
    rules.append({"key": "kitchen_noon", "label": "No kitchen activity by noon",
                  "state": "ok" if kitchen else "alert" if after_noon and set_up else "watching"})
    if after_noon and not kitchen and set_up:
        alerts.append({"key": "kitchen_noon", "level": "warn", "text": "No kitchen activity by noon today. A check-in call may help."})
    fall = next(((t, e) for t, e in reversed(evs) if e.sensor == "fall" and nl - t < timedelta(hours=12)), None)
    rules.append({"key": "fall", "label": "Possible fall detected", "state": "alert" if fall else "ok"})
    if fall:
        alerts.append({"key": "fall", "level": "urgent", "text": f"Possible fall in the {fall[1].room} at {fall[0]:%H:%M}. Call now. If there is no answer, call emergency services."})
    nights = {t.date() for t, e in evs if e.room == "door" and e.sensor == "door" and t.hour < 5 and nl - t < timedelta(days=7)}
    rules.append({"key": "night_door", "label": "Front door opened between midnight and 5 am", "state": "alert" if nights else "ok"})
    if nights:
        alerts.append({"key": "night_door", "level": "warn", "text": f"The front door was opened at night on {len(nights)} night(s) this week."})
    restless = {t.date() for t, e in evs if e.room in ("bedroom", "bathroom") and 1 <= t.hour < 4 and nl - t < timedelta(days=7)}
    rules.append({"key": "restless", "label": "Up between 1 am and 4 am on 3 or more nights", "state": "alert" if len(restless) >= 3 else "ok"})
    if len(restless) >= 3:
        alerts.append({"key": "restless", "level": "info", "text": f"Night-time movement on {len(restless)} nights this week. This often goes with poor sleep."})
    state = profile.home_state or {}
    scene = state.get("scene") or "focus"
    return {"rooms": rooms, "alerts": alerts, "rules": rules, "scene": scene, "scenes": [{"key": k, **v} for k, v in SCENES.items()],
            "devices": SCENES[scene], "events": [{"at": t.isoformat(timespec="minutes"), "room": e.room, "sensor": e.sensor, "value": e.value,
                                                   "source": e.source} for t, e in reversed(evs[-40:])],
            "sources": sorted({e.source for e in events}), "connected_hub": any(e.source == "hub" for e in events)}
