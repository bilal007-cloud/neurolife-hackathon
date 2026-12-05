"""Encrypted report vault.

Uploaded files are encrypted with Fernet (AES-128-CBC + HMAC-SHA256) before
touching disk. In production, swap the local folder for S3-compatible storage
with server-side encryption and keep VAULT_KEY in a secrets manager / KMS.
"""
from __future__ import annotations

import os
from pathlib import Path

from cryptography.fernet import Fernet

from .config import settings


def _key() -> bytes:
    if settings.encryption_key:
        return settings.encryption_key.encode()
    key_file = Path(settings.data_dir) / "vault.key"
    key_file.parent.mkdir(parents=True, exist_ok=True)
    if not key_file.exists():
        key_file.write_bytes(Fernet.generate_key())
        os.chmod(key_file, 0o600)
    return key_file.read_bytes().strip()


def _dir() -> Path:
    d = Path(settings.data_dir) / "vault"
    d.mkdir(parents=True, exist_ok=True)
    return d


def store(report_id: str, data: bytes) -> str:
    path = _dir() / f"{report_id}.bin"
    path.write_bytes(Fernet(_key()).encrypt(data))
    return path.name


def load(name: str) -> bytes:
    return Fernet(_key()).decrypt((_dir() / name).read_bytes())


def delete(name: str | None) -> None:
    if not name:
        return
    p = _dir() / name
    if p.exists():
        p.unlink()
