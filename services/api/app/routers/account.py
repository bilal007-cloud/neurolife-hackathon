from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import auth, vault
from ..auth import bearer, current_user, hash_token, new_token
from ..config import settings
from ..db import AuthSession, Report, User, get_db

router = APIRouter(prefix="/v1", tags=["account"])
LANG = "^(en|ms|ur)$"


class DeviceIn(BaseModel):
    display_name: Optional[str] = Field(default=None, max_length=80)
    language: str = Field(default="en", pattern=LANG)
    consent_processing: bool = False


class RegisterIn(DeviceIn):
    email: str = Field(max_length=255)
    password: str = Field(max_length=200)


class LoginIn(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(max_length=200)


class UpgradeIn(LoginIn):
    pass


class MeOut(BaseModel):
    id: str
    display_name: Optional[str]
    language: str
    consent_processing: bool
    is_demo: bool
    email: Optional[str]
    is_guest: bool


class MePatch(BaseModel):
    display_name: Optional[str] = Field(default=None, max_length=80)
    language: Optional[str] = Field(default=None, pattern=LANG)
    consent_processing: Optional[bool] = None


def me_out(u: User) -> MeOut:
    return MeOut(id=u.id, display_name=u.display_name, language=u.language, consent_processing=u.consent_processing,
                 is_demo=u.is_demo, email=u.email, is_guest=(u.email is None and not u.is_demo))


def _now():
    return datetime.now(timezone.utc)


@router.post("/auth/device")
def create_device_account(body: DeviceIn, db: Session = Depends(get_db)):
    """Guest account: no email, lives on this device until upgraded."""
    token = new_token()
    user = User(token_hash=hash_token(token), display_name=body.display_name, language=body.language,
                consent_processing=body.consent_processing, consent_at=_now() if body.consent_processing else None)
    db.add(user)
    db.commit()
    return {"token": token, "user": me_out(user)}


@router.post("/auth/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = auth.normalize_email(body.email)
    pw = auth.hash_password(body.password)
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(409, "An account with this email already exists. Try signing in.")
    token = new_token()
    user = User(token_hash=hash_token(token), display_name=body.display_name, language=body.language,
                email=email, password_hash=pw, consent_processing=body.consent_processing,
                consent_at=_now() if body.consent_processing else None)
    db.add(user)
    db.commit()
    return {"token": token, "user": me_out(user)}


@router.post("/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    email = auth.normalize_email(body.email)
    auth.check_lockout(email)
    user = db.query(User).filter(User.email == email).first()
    if not user or not auth.verify_password(body.password, user.password_hash):
        auth.record_failure(email)
        raise HTTPException(401, "Wrong email or password.")
    auth.clear_failures(email)
    token = new_token()
    db.add(AuthSession(user_id=user.id, token_hash=hash_token(token)))
    db.commit()
    return {"token": token, "user": me_out(user)}


@router.post("/auth/upgrade", response_model=MeOut)
def upgrade_guest(body: UpgradeIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Turn a guest into a member. Their reports stay with the account."""
    if user.is_demo:
        raise HTTPException(400, "The demo account uses made-up data and can't become a real account.")
    if user.email:
        raise HTTPException(400, "This account already has an email.")
    email = auth.normalize_email(body.email)
    pw = auth.hash_password(body.password)
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(409, "An account with this email already exists.")
    u = db.get(User, user.id)
    u.email, u.password_hash = email, pw
    db.commit()
    return me_out(u)


@router.post("/auth/logout")
def logout(raw: str = Depends(bearer), db: Session = Depends(get_db)):
    auth.revoke_token(db, raw)
    return {"ok": True}


@router.get("/me", response_model=MeOut)
def get_me(user: User = Depends(current_user)):
    return me_out(user)


@router.patch("/me", response_model=MeOut)
def patch_me(body: MePatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    u = db.get(User, user.id)
    if body.display_name is not None:
        u.display_name = body.display_name
    if body.language is not None:
        u.language = body.language
    if body.consent_processing is not None:
        u.consent_processing = body.consent_processing
        u.consent_at = _now() if body.consent_processing else None
    db.commit()
    return me_out(u)


@router.delete("/me")
def delete_me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Delete-anytime: removes the account, every report, value, summary, session and vault file."""
    u = db.get(User, user.id)
    for r in u.reports:
        vault.delete(r.vault_path)
    from .phases import purge_user
    purge_user(db, u.id)
    db.delete(u)
    db.commit()
    return {"deleted": True}


@router.get("/me/export")
def export_me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Everything we hold about this user, as one JSON document (data portability)."""
    u = db.get(User, user.id)
    reports = []
    for r in sorted(u.reports, key=lambda x: x.created_at):
        reports.append({
            "id": r.id, "filename": r.filename, "status": r.status, "lab_name": r.lab_name,
            "collected_on": r.collected_on.isoformat() if r.collected_on else None,
            "uploaded_at": r.created_at.isoformat(), "pipeline_version": r.pipeline_version,
            "values": [{"test": v.name, "name_on_report": v.raw_name, "value": v.value, "unit": v.unit,
                        "value_as_reported": v.value_as_reported, "unit_as_reported": v.unit_as_reported,
                        "ref_low": v.ref_low, "ref_high": v.ref_high, "range_source": v.range_source,
                        "status": v.status, "confirmed_by_user": v.confirmed_by_user} for v in r.values],
            "summaries": {s.lang: s.body for s in r.summaries},
        })
    body = {
        "exported_at": _now().isoformat(),
        "account": {"id": u.id, "email": u.email, "display_name": u.display_name, "language": u.language,
                    "created_at": u.created_at.isoformat(), "consent_processing": u.consent_processing,
                    "consent_at": u.consent_at.isoformat() if u.consent_at else None, "demo_account": u.is_demo},
        "reports": reports,
        **_phases_export(db, u),
        "note": "Original uploaded files can be downloaded one by one from each report in the app.",
    }
    return JSONResponse(body, headers={"Content-Disposition": 'attachment; filename="neurolife-export.json"'})


def _phases_export(db: Session, u: User) -> dict:
    from .phases import export_user
    return export_user(db, u)


def usage_for(db: Session, user: User) -> dict:
    limit = settings.free_reports_per_month
    now = _now()
    start = datetime(now.year, now.month, 1, tzinfo=timezone.utc)
    used = sum(1 for r in db.query(Report).filter(Report.user_id == user.id).all()
               if (r.created_at if r.created_at.tzinfo else r.created_at.replace(tzinfo=timezone.utc)) >= start)
    unlimited = limit <= 0 or user.is_demo
    return {"limit": None if unlimited else limit, "used_this_month": used,
            "remaining": None if unlimited else max(0, limit - used)}


@router.get("/usage")
def usage(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return usage_for(db, user)
