"""Accounts and sign-in.

Three kinds of account share one `users` table:
* guest  - created by POST /v1/auth/device, no email. Lives on one device.
* demo   - seeded synthetic persona (POST /v1/demo/seed).
* member - has an email and password, can sign in on the web and on a phone.
A guest becomes a member with POST /v1/auth/upgrade and keeps all their reports.

Tokens are random bearer tokens stored only as SHA-256 hashes. Passwords are stored
with PBKDF2-HMAC-SHA256 (works on every Python build, including macOS system Python).
Password reset by email is not built yet: it needs an email provider.
"""
from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import time
from typing import Optional

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from .db import AuthSession, User, get_db

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
PBKDF2_ROUNDS = 310_000
MAX_FAILS, LOCK_SECONDS = 5, 15 * 60
_fails: dict = {}   # email -> (count, first_failure_time). In-memory; use Redis when there are several workers.


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_token() -> str:
    return "nl_" + secrets.token_urlsafe(32)


def normalize_email(email: str) -> str:
    e = (email or "").strip().lower()
    if not EMAIL_RE.match(e) or len(e) > 255:
        raise HTTPException(422, "Please enter a valid email address.")
    return e


def hash_password(password: str) -> str:
    if len(password) < 8:
        raise HTTPException(422, "Password must be at least 8 characters.")
    if len(password) > 200:
        raise HTTPException(422, "Password is too long.")
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ROUNDS)
    return f"pbkdf2_sha256${PBKDF2_ROUNDS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: Optional[str]) -> bool:
    try:
        algo, rounds, salt, digest = (stored or "").split("$")
        if algo != "pbkdf2_sha256":
            return False
        check = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(rounds))
        return hmac.compare_digest(check.hex(), digest)
    except ValueError:
        return False


def check_lockout(email: str) -> None:
    count, since = _fails.get(email, (0, 0.0))
    if count >= MAX_FAILS and time.time() - since < LOCK_SECONDS:
        raise HTTPException(429, "Too many attempts. Please try again in 15 minutes.")
    if time.time() - since >= LOCK_SECONDS:
        _fails.pop(email, None)


def record_failure(email: str) -> None:
    count, since = _fails.get(email, (0, time.time()))
    _fails[email] = (count + 1, since)


def clear_failures(email: str) -> None:
    _fails.pop(email, None)


def resolve_token(db: Session, raw: Optional[str]) -> Optional[User]:
    if not raw:
        return None
    h = hash_token(raw)
    user = db.query(User).filter(User.token_hash == h).first()
    if user:
        return user
    sess = db.query(AuthSession).filter(AuthSession.token_hash == h).first()
    return sess.user if sess else None


def revoke_token(db: Session, raw: str) -> None:
    h = hash_token(raw)
    sess = db.query(AuthSession).filter(AuthSession.token_hash == h).first()
    if sess:
        db.delete(sess)
    user = db.query(User).filter(User.token_hash == h).first()
    if user:
        user.token_hash = hash_token(new_token())   # rotate: the old token stops working
    db.commit()


def bearer(authorization: Optional[str] = Header(default=None)) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Missing bearer token")
    return authorization[7:].strip()


def current_user(raw: str = Depends(bearer), db: Session = Depends(get_db)) -> User:
    user = resolve_token(db, raw)
    if not user:
        raise HTTPException(401, "Invalid token")
    return user
