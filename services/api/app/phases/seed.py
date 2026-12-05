"""Demo data for phases 1-9: about 60 days in the life of "Aishah", plus a caregiver and a clinician.

All of it is made up. The story it tells: a steady baseline, then ten days of short sleep
during which attention scores dip, pauses in speech lengthen and two evening doses are missed.
"""
from __future__ import annotations

import random
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy.orm import Session

from ..auth import hash_token, new_token
from ..db import User
from . import scoring
from .models import (SCOPES, new_code, AuditLog, BodyDay, CogSession, HomeEvent, Medication, MedLog, Memory, Profile, Share,
                     VoiceCheckin)

ROUTINE = [("06:40", "bedroom", "motion"), ("06:50", "bathroom", "motion"), ("07:20", "kitchen", "motion"), ("07:25", "kitchen", "power"),
           ("09:00", "living", "motion"), ("12:30", "kitchen", "motion"), ("16:05", "door", "door"), ("16:50", "door", "door"),
           ("18:30", "kitchen", "motion"), ("20:00", "living", "motion"), ("22:00", "bedroom", "motion")]


def utc_at(day: date, hhmm: str, tz_min: int) -> datetime:
    h, m = map(int, hhmm.split(":"))
    return datetime.combine(day, time(h, m), tzinfo=timezone.utc) - timedelta(minutes=tz_min)


def _demo_user(db: Session, name: str, lang: str) -> tuple:
    token = new_token()
    u = User(token_hash=hash_token(token), display_name=name, language=lang, consent_processing=True,
             consent_at=datetime.now(timezone.utc), is_demo=True)
    db.add(u)
    db.flush()
    return u, token


def seed_phases(db: Session, user: User, today: date, tz_min: int = 480, days: int = 60, now_hhmm: str = "23:59") -> list:
    rng = random.Random(7)
    uid = user.id
    db.add(Profile(user_id=uid, mind_mode="senior", birth_year=today.year - 68, home_state={"scene": "focus"},
                   risk_answers={"hearing": "yes", "education": "no", "social": "no", "depression": "no", "tbi": "no", "air": "yes",
                                 "smoking": "no", "hypertension": "managed", "vision": "managed", "obesity": "no", "alcohol": "no"}))
    base = {"recall": 73, "pattern": 67, "stroop": 71, "trails": 65}
    sleep_gain = {"recall": 1.5, "pattern": 1.5, "stroop": 9.5, "trails": 3.5}
    for ago in range(days - 1, -1, -1):
        day = today - timedelta(days=ago)
        tired = ago < 10
        sleep = round(max(4.2, rng.gauss(6.1 if tired else 7.3, 0.3)), 1)
        db.add(BodyDay(user_id=uid, day=day, sleep_hours=sleep, steps=int(max(1500, rng.gauss(5700 if tired else 6900, 800))),
                       resting_hr=round(rng.gauss(66 if tired else 63, 1.5), 0), hrv_ms=round(rng.gauss(37 if tired else 43, 3), 0),
                       stress=min(5, max(1, round(rng.gauss(3.2 if tired else 2.1, 0.6)))), source="simulated"))
        if ago >= 1 and (rng.random() < 0.8 or ago <= 5):                       # MindCheck on most days; today is left to do
            for task in rng.sample(list(base), k=rng.choice([2, 3, 3, 4])):
                s = base[task] + (sleep - 7.3) * sleep_gain[task] + rng.gauss(0, 3.2) + min(3, (days - ago) / 20)
                db.add(CogSession(user_id=uid, day=day, task=task, domain=scoring.TASK_DOMAIN[task], score=round(scoring.clamp(s), 1),
                                  metrics={"seeded": True}, platform="web", mode="senior"))
        if ago >= 1 and ago % 9 == 3:
            db.add(CogSession(user_id=uid, day=day, task="palace", domain="spatial", score=round(scoring.clamp(rng.gauss(62, 8)), 1),
                              metrics={"seeded": True, "items": 6}, platform="web", mode="senior"))
        if ago >= 1 and ago % 2 == 1:
            db.add(VoiceCheckin(user_id=uid, day=day, source="demo", mood=3 if tired else rng.choice([4, 4, 5]),
                                energy=rng.choice([2, 3]) if tired else rng.choice([3, 4, 4]),
                                features={"duration_s": round(rng.gauss(44, 4), 1), "speech_ratio": round(rng.gauss(0.75 if tired else 0.79, 0.015), 2),
                                          "pause_count": int(rng.gauss(11 if tired else 9, 1.5)),
                                          "mean_pause_s": round(rng.gauss(0.73 if tired else 0.62, 0.02), 2),
                                          "wpm": round(rng.gauss(123 if tired else 129, 4)), "ttr": round(rng.gauss(0.61, 0.02), 2), "fillers": rng.choice([1, 2, 3])}))
        if ago < 4:                                                # a few days of home sensor history
            for hhmm, room, sensor in ROUTINE:
                if ago == 0 and hhmm > now_hhmm:
                    continue                                       # today: only what has "happened" so far
                db.add(HomeEvent(user_id=uid, at=utc_at(day, hhmm, tz_min), room=room, sensor=sensor, value="on"))
        if ago in (1, 3, 6):
            db.add(HomeEvent(user_id=uid, at=utc_at(day, "02:35", tz_min), room="bathroom", sensor="motion", value="on"))

    meds = [Medication(user_id=uid, name="Metformin", dose="500 mg", times=["08:00", "20:00"]),
            Medication(user_id=uid, name="Atorvastatin", dose="20 mg", times=["21:00"]),
            Medication(user_id=uid, name="Vitamin D", dose="1000 IU", times=["08:00"])]
    db.add_all(meds)
    db.flush()
    for ago in range(30, -1, -1):
        day = today - timedelta(days=ago)
        for m in meds:
            for slot in m.times:
                evening = slot >= "20:00"
                if ago == 0 and (evening or slot > now_hhmm):
                    continue
                db.add(MedLog(user_id=uid, med_id=m.id, day=day, slot=slot, taken=not (evening and ago in (2, 5))))
    db.add_all([
        Memory(user_id=uid, title="Our first house in Ipoh", year=1984, people="Hassan, baby Sara",
               story="A small terrace house with a mango tree in front. Hassan painted the gate green and Sara learned to walk in the hallway."),
        Memory(user_id=uid, title="Teaching Standard Four", year=1991, people="My class of 38",
               story="I taught mathematics at the primary school for nineteen years. On the last day of each term the children brought kuih from home."),
        Memory(user_id=uid, title="Sara's graduation", year=2008, people="Sara, Hassan, my sister Zainab",
               story="We drove to Kuala Lumpur before dawn. It rained during the ceremony and nobody minded."),
    ])

    sara, sara_token = _demo_user(db, "Sara", user.language)
    lim, lim_token = _demo_user(db, "Dr. Lim", "en")
    db.add_all([Profile(user_id=sara.id, risk_answers={}, home_state={}),
                Profile(user_id=lim.id, risk_answers={}, home_state={}, is_clinician=True)])
    db.add_all([
        Share(grantor_id=uid, grantee_id=sara.id, role="caregiver", label="Sara (daughter)", code=new_code(),
              scopes=["score", "cognition", "sleep", "activity", "medication", "home"]),
        Share(grantor_id=uid, grantee_id=lim.id, role="clinician", label="Dr. Lim (family clinic)", code=new_code(),
              scopes=[s for s in SCOPES if s != "home"]),
    ])
    now = datetime.now(timezone.utc)
    db.add_all([AuditLog(at=now - timedelta(days=3, hours=2), actor_id=lim.id, actor_name="Dr. Lim", subject_id=uid, action="Opened pre-visit summary", role="clinician"),
                AuditLog(at=now - timedelta(days=1, hours=5), actor_id=sara.id, actor_name="Sara", subject_id=uid, action="Viewed weekly digest", role="caregiver")])
    db.commit()
    return [{"key": "elder", "name": user.display_name, "role": "Person", "token": None},
            {"key": "caregiver", "name": "Sara", "role": "Caregiver", "token": sara_token},
            {"key": "clinician", "name": "Dr. Lim", "role": "Clinician", "token": lim_token}]
