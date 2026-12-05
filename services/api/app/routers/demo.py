"""Demo kit: one call creates a seeded persona so every screen has history to show.

POST /v1/demo/seed -> {"token": ...}. The app's "Try the demo" button uses it.
All data is synthetic (see scripts/make_synthetic_reports.py).
"""
from __future__ import annotations

from typing import Optional

from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from .. import vault
from ..auth import hash_token, new_token
from ..config import settings
from ..db import Report, SessionLocal, User
from ..phases.seed import seed_phases
from ..pipeline import orchestrator

router = APIRouter(prefix="/v1/demo", tags=["demo"])


class SeedIn(BaseModel):
    language: str = Field(default="en", pattern="^(en|ms|ur)$")
    tz: int = Field(default=480, ge=-720, le=840)       # the caller's offset from UTC, in minutes


def seed_persona(language: str = "en", tz: int = 480) -> dict:
    folder = Path(settings.synthetic_dir) / "persona"
    files = sorted(folder.glob("aishah_*.pdf"))
    if not files:
        raise HTTPException(500, "Synthetic reports missing. Run: python scripts/make_synthetic_reports.py")
    token = new_token()
    db = SessionLocal()
    try:
        user = User(token_hash=hash_token(token), display_name="Aishah", language=language,
                    consent_processing=True, consent_at=datetime.now(timezone.utc), is_demo=True)
        db.add(user)
        db.commit()
        for f in files:   # oldest first, so trends build up naturally
            data = f.read_bytes()
            r = Report(user_id=user.id, filename=f.name, content_type="application/pdf")
            db.add(r)
            db.flush()
            r.vault_path = vault.store(r.id, data)
            db.commit()
            orchestrator.run_pipeline(db, r, data, language)
        local = datetime.now(timezone.utc) + timedelta(minutes=tz)
        personas = seed_phases(db, user, local.date(), tz, now_hhmm=local.strftime("%H:%M"))       # phases 1-9: about 60 days of history
        personas[0]["token"] = token
        return {"token": token, "personas": personas}
    finally:
        db.close()


@router.post("/seed")
def seed(body: Optional[SeedIn] = None):
    body = body or SeedIn()
    return seed_persona(body.language, body.tz)
