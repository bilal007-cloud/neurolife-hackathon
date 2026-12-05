"""Accounts, sessions, export, vault download, free-tier limit, web serving, DB migration."""
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.config import settings
from app.main import app

ROOT = Path(__file__).resolve().parents[3]
PDF = (ROOT / "data" / "synthetic_reports" / "samples" / "sample_critical_potassium.pdf").read_bytes()


def H(tok):
    return {"Authorization": f"Bearer {tok}"}


def test_register_login_two_devices_and_logout():
    with TestClient(app) as c:
        r = c.post("/v1/auth/register", json={"email": "Bilal@Example.com ", "password": "correct horse",
                                               "display_name": "Bilal", "consent_processing": True})
        assert r.status_code == 200, r.text
        web = r.json()["token"]
        assert r.json()["user"]["email"] == "bilal@example.com" and r.json()["user"]["is_guest"] is False
        # same email again -> conflict; bad email / short password -> 422
        assert c.post("/v1/auth/register", json={"email": "bilal@example.com", "password": "another pass"}).status_code == 409
        assert c.post("/v1/auth/register", json={"email": "nope", "password": "longenough"}).status_code == 422
        assert c.post("/v1/auth/register", json={"email": "a@b.co", "password": "short"}).status_code == 422
        # upload on "web"
        rid = c.post("/v1/reports", headers=H(web), files={"file": ("k.pdf", PDF, "application/pdf")}).json()["id"]
        # sign in on "phone": sees the same report
        assert c.post("/v1/auth/login", json={"email": "bilal@example.com", "password": "wrong pass"}).status_code == 401
        phone = c.post("/v1/auth/login", json={"email": "bilal@example.com", "password": "correct horse"}).json()["token"]
        assert phone != web
        assert [x["id"] for x in c.get("/v1/reports", headers=H(phone)).json()] == [rid]
        # logging out the phone leaves the web session alone
        assert c.post("/v1/auth/logout", headers=H(phone)).json()["ok"]
        assert c.get("/v1/me", headers=H(phone)).status_code == 401
        assert c.get("/v1/me", headers=H(web)).status_code == 200
        assert c.post("/v1/auth/logout", headers=H(web)).json()["ok"]
        assert c.get("/v1/me", headers=H(web)).status_code == 401


def test_guest_upgrade_keeps_reports_and_demo_cannot_upgrade():
    with TestClient(app) as c:
        g = c.post("/v1/auth/device", json={"consent_processing": True}).json()
        assert g["user"]["is_guest"] is True
        tok = g["token"]
        rid = c.post("/v1/reports", headers=H(tok), files={"file": ("k.pdf", PDF, "application/pdf")}).json()["id"]
        up = c.post("/v1/auth/upgrade", headers=H(tok), json={"email": "guest@example.com", "password": "password123"})
        assert up.status_code == 200 and up.json()["is_guest"] is False
        other = c.post("/v1/auth/login", json={"email": "guest@example.com", "password": "password123"}).json()["token"]
        assert [x["id"] for x in c.get("/v1/reports", headers=H(other)).json()] == [rid]
        demo = c.post("/v1/demo/seed", json={}).json()["token"]
        assert c.post("/v1/auth/upgrade", headers=H(demo), json={"email": "d@example.com", "password": "password123"}).status_code == 400


def test_lockout_after_repeated_failures():
    with TestClient(app) as c:
        c.post("/v1/auth/register", json={"email": "lock@example.com", "password": "password123"})
        for _ in range(5):
            assert c.post("/v1/auth/login", json={"email": "lock@example.com", "password": "bad password"}).status_code == 401
        assert c.post("/v1/auth/login", json={"email": "lock@example.com", "password": "password123"}).status_code == 429


def test_export_and_original_file_and_isolation():
    with TestClient(app) as c:
        a = c.post("/v1/auth/device", json={"consent_processing": True, "display_name": "A"}).json()["token"]
        b = c.post("/v1/auth/device", json={"consent_processing": True}).json()["token"]
        rid = c.post("/v1/reports", headers=H(a), files={"file": ("k.pdf", PDF, "application/pdf")}).json()["id"]
        exp = c.get("/v1/me/export", headers=H(a))
        assert "attachment" in exp.headers["content-disposition"]
        body = exp.json()
        assert body["account"]["display_name"] == "A" and len(body["reports"]) == 1
        assert any(v["test"] == "Potassium" for v in body["reports"][0]["values"])
        # original file comes back byte-for-byte, via header or ?token= (browser tab)
        f = c.get(f"/v1/reports/{rid}/file", headers=H(a))
        assert f.status_code == 200 and f.content == PDF and f.headers["content-type"] == "application/pdf"
        assert c.get(f"/v1/reports/{rid}/file?token={a}").content == PDF
        # another user can't read it, and no token is refused
        assert c.get(f"/v1/reports/{rid}/file", headers=H(b)).status_code == 404
        assert c.get(f"/v1/reports/{rid}", headers=H(b)).status_code == 404
        assert c.get(f"/v1/reports/{rid}/file").status_code == 401


def test_free_tier_limit(monkeypatch):
    monkeypatch.setattr(settings, "free_reports_per_month", 2)
    with TestClient(app) as c:
        tok = c.post("/v1/auth/device", json={"consent_processing": True}).json()["token"]
        assert c.get("/v1/usage", headers=H(tok)).json() == {"limit": 2, "used_this_month": 0, "remaining": 2}
        for _ in range(2):
            assert c.post("/v1/reports", headers=H(tok), files={"file": ("k.pdf", PDF, "application/pdf")}).status_code == 202
        r = c.post("/v1/reports", headers=H(tok), files={"file": ("k.pdf", PDF, "application/pdf")})
        assert r.status_code == 402 and "free reports" in r.json()["detail"]
        assert c.get("/v1/usage", headers=H(tok)).json()["remaining"] == 0


def test_serves_web_app_with_spa_fallback(tmp_path, monkeypatch):
    (tmp_path / "index.html").write_text("<html>NeuroLife web</html>")
    (tmp_path / "app.js").write_text("console.log(1)")
    monkeypatch.setattr(settings, "web_dir", str(tmp_path))
    with TestClient(app) as c:
        assert "NeuroLife web" in c.get("/").text
        assert "NeuroLife web" in c.get("/report/abc123").text       # client-side route
        assert c.get("/app.js").text == "console.log(1)"
        assert c.get("/health").json()["ok"] is True                 # API still wins
        assert c.get("/v1/does-not-exist").status_code == 404
        assert c.get("/../../etc/passwd").status_code in (200, 404) and "root:" not in c.get("/..%2f..%2fetc/passwd").text


def test_migration_adds_account_columns_to_old_database(tmp_path, monkeypatch):
    from app import db as dbmod
    old = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with old.begin() as conn:   # the users table as the first prototype created it
        conn.execute(text("CREATE TABLE users (id VARCHAR(32) PRIMARY KEY, token_hash VARCHAR(64) NOT NULL, "
                          "display_name VARCHAR(80), language VARCHAR(5) NOT NULL, consent_processing BOOLEAN NOT NULL, "
                          "consent_at DATETIME, is_demo BOOLEAN NOT NULL, created_at DATETIME NOT NULL)"))
        conn.execute(text("INSERT INTO users VALUES ('u1','h','Old','en',1,NULL,0,'2026-10-30 00:00:00')"))
    monkeypatch.setattr(dbmod, "engine", old)
    dbmod.init_db()
    with old.connect() as conn:
        cols = [r[1] for r in conn.execute(text("PRAGMA table_info(users)"))]
        assert "email" in cols and "password_hash" in cols
        assert conn.execute(text("SELECT display_name FROM users")).scalar() == "Old"
        assert conn.execute(text("SELECT count(*) FROM auth_sessions")).scalar() == 0
