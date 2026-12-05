"""Run: cd services/api && pytest -q"""
import os
import tempfile
from pathlib import Path

os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="nl-test-")
os.environ.pop("LLM_BASE_URL", None)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.pipeline import extract, flags  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
SAMPLES = ROOT / "data" / "synthetic_reports" / "samples"


def test_parse_line_table_layout():
    ev = extract.parse_line("HbA1c (Glycated Haemoglobin) 6.6 H % 4.0 - 5.6")
    assert ev.analyte_key == "hba1c" and ev.value == 6.6 and ev.unit_raw == "%"
    assert (ev.ref_low_raw, ev.ref_high_raw, ev.flag_raw) == (4.0, 5.6, "H")


def test_parse_line_colon_layout_and_si_units():
    ev = extract.parse_line("LDL Cholesterol: 3.6 mmol/L (Ref: < 2.6) [H]")
    f = flags.classify(ev)
    assert f.analyte_key == "ldl" and f.unit == "mg/dL"
    assert 138 <= f.value <= 140 and f.status == "high"


def test_longest_alias_wins():
    assert extract.parse_line("HDL Cholesterol 52 mg/dL > 40").analyte_key == "hdl"
    assert extract.parse_line("Cholesterol/HDL ratio 4.1") is None


def test_critical_value_overrides():
    f = flags.classify(extract.parse_line("Potassium 6.9 H mmol/L 3.5 - 5.1"))
    assert f.status == "critical_high" and f.severity == 3


def test_dates():
    assert str(extract.find_collection_date(["Age: 70  Collected: 08/04/2026"])) == "2026-04-08"
    assert str(extract.find_collection_date(["Date of Birth: 01/01/1950", "Collected: 15 Oct 2026"])) == "2026-10-15"


def _client_with_consent(c: TestClient) -> dict:
    tok = c.post("/v1/auth/device", json={"language": "en", "consent_processing": True}).json()["token"]
    return {"Authorization": f"Bearer {tok}"}


def test_upload_flow_and_urgent_banner():
    with TestClient(app) as c:
        h = _client_with_consent(c)
        pdf = (SAMPLES / "sample_critical_potassium.pdf").read_bytes()
        r = c.post("/v1/reports", headers=h, files={"file": ("k.pdf", pdf, "application/pdf")}, data={"lang": "en"})
        assert r.status_code == 202
        rid = r.json()["id"]
        rep = c.get(f"/v1/reports/{rid}", headers=h).json()
        assert rep["status"] == "ready", rep
        assert rep["has_critical"] is True
        assert rep["summary"]["urgent"] and "Potassium" in rep["summary"]["urgent"]["text"]
        assert rep["summary"]["verification"]["removed_count"] == 0
        # every explanation sentence carries a citation
        for it in rep["summary"]["items"]:
            for s in it["explanation"] + it["brain"]:
                assert s["cites"]


def test_consent_required():
    with TestClient(app) as c:
        tok = c.post("/v1/auth/device", json={"consent_processing": False}).json()["token"]
        r = c.post("/v1/reports", headers={"Authorization": f"Bearer {tok}"},
                   files={"file": ("a.txt", b"Sodium 140 mmol/L 135-145", "text/plain")})
        assert r.status_code == 403


def test_demo_persona_trends_languages_and_prep_sheet():
    with TestClient(app) as c:
        tok = c.post("/v1/demo/seed", json={"language": "en"}).json()["token"]
        h = {"Authorization": f"Bearer {tok}"}
        reports = c.get("/v1/reports", headers=h).json()
        assert len(reports) == 3 and all(r["status"] == "ready" for r in reports)
        latest = reports[0]
        trends = {t["analyte_key"]: t for t in c.get("/v1/trends", headers=h).json()}
        assert len(trends["hba1c"]["points"]) == 3
        assert [p["value"] for p in trends["hba1c"]["points"]] == [5.9, 6.2, 6.6]
        # B12 from a pmol/L lab normalised to pg/mL
        assert 205 <= trends["vitamin_b12"]["points"][1]["value"] <= 220
        for lang in ("ms", "ur"):
            rep = c.get(f"/v1/reports/{latest['id']}?lang={lang}", headers=h).json()
            assert rep["summary"]["lang"] == lang
            assert rep["summary"]["verification"]["removed_count"] == 0
        html = c.get(f"/v1/reports/{latest['id']}/prep-sheet?lang=ms&token={tok}").text
        assert "Helaian Persediaan" in html and "HbA1c" in html
        assert c.post("/v1/ask", headers=h, json={"question": "why is b12 important for memory"}).json()["passages"]
        assert c.delete("/v1/me", headers=h).json()["deleted"]
        assert c.get("/v1/reports", headers=h).status_code == 401


def test_photo_ocr():
    import shutil
    if not shutil.which("tesseract"):
        return
    with TestClient(app) as c:
        h = _client_with_consent(c)
        img = (SAMPLES / "sample_photo_of_report.png").read_bytes()
        rid = c.post("/v1/reports", headers=h, files={"file": ("p.png", img, "image/png")}).json()["id"]
        rep = c.get(f"/v1/reports/{rid}", headers=h).json()
        assert rep["status"] == "ready", rep
        keys = {v["analyte_key"] for v in rep["values"]}
        assert {"hba1c", "vitamin_b12", "tsh"} <= keys


def test_ocr_decimal_guard_and_user_confirmation():
    with TestClient(app) as c:
        h = _client_with_consent(c)
        # simulate an OCR line where "4.5" lost its decimal point
        txt = b"Collected: 2026-10-01\nPotassium 45 mmol/L 3.5 - 5.1\nSodium 139 mmol/L 135 - 145\n"
        rid = c.post("/v1/reports", headers=h, files={"file": ("r.txt", txt, "text/plain")}).json()["id"]
        rep = c.get(f"/v1/reports/{rid}", headers=h).json()
        k = next(v for v in rep["values"] if v["analyte_key"] == "potassium")
        assert k["status"] == "unverified" and k["needs_review"]
        assert rep["has_critical"] is False          # no false alarm from a misread
        assert "potassium" in rep["summary"]["needs_review"]
        fixed = c.patch(f"/v1/reports/{rid}/values/potassium", headers=h, json={"value": 4.5}).json()
        assert fixed["status"] == "normal" and fixed["confirmed_by_user"]
        rep2 = c.get(f"/v1/reports/{rid}", headers=h).json()
        assert rep2["summary"]["needs_review"] == []
