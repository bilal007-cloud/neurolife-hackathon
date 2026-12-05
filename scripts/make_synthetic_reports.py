"""Generate SYNTHETIC lab reports (PDF + PNG photo) with ground-truth labels.

No real patient data ever goes into this repo. Every person, lab and value
here is invented.

Outputs (data/synthetic_reports/):
  persona/aishah_2025-11.pdf ...   demo persona history used by the seed script
  samples/*.pdf|png                files to try uploading by hand
  eval/*.pdf + ml/evaluation/labels/*.json   extraction test set

Usage:  python scripts/make_synthetic_reports.py [--eval-count 30]
"""
from __future__ import annotations

import argparse
import io
import json
import random
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "synthetic_reports"
LABELS = ROOT / "ml" / "evaluation" / "labels"

# display name, unit, low, high  (as printed by the fictional lab)
TESTS = {
    "hba1c": ("HbA1c (Glycated Haemoglobin)", "%", 4.0, 5.6),
    "glucose_fasting": ("Fasting Plasma Glucose", "mg/dL", 70, 99),
    "total_cholesterol": ("Total Cholesterol", "mg/dL", None, 200),
    "ldl": ("LDL Cholesterol", "mg/dL", None, 100),
    "hdl": ("HDL Cholesterol", "mg/dL", 40, None),
    "triglycerides": ("Triglycerides", "mg/dL", None, 150),
    "vitamin_b12": ("Vitamin B12", "pg/mL", 200, 900),
    "folate": ("Folate, Serum", "ng/mL", 3.0, 20.0),
    "vitamin_d": ("Vitamin D, 25-OH", "ng/mL", 30, 100),
    "tsh": ("TSH", "mIU/L", 0.4, 4.0),
    "free_t4": ("Free T4", "ng/dL", 0.8, 1.8),
    "hemoglobin": ("Haemoglobin", "g/dL", 12.0, 15.5),
    "creatinine": ("Creatinine", "mg/dL", 0.6, 1.1),
    "egfr": ("eGFR", "mL/min/1.73m2", 60, None),
    "alt": ("ALT (SGPT)", "U/L", 7, 56),
    "potassium": ("Potassium", "mmol/L", 3.5, 5.1),
    "sodium": ("Sodium", "mmol/L", 135, 145),
    "crp": ("C-Reactive Protein", "mg/L", None, 5.0),
}
SI = {  # alternative SI units some labs print: key -> (unit, factor from conventional)
    "glucose_fasting": ("mmol/L", 1 / 18.016),
    "total_cholesterol": ("mmol/L", 1 / 38.67),
    "ldl": ("mmol/L", 1 / 38.67),
    "hdl": ("mmol/L", 1 / 38.67),
    "triglycerides": ("mmol/L", 1 / 88.57),
    "vitamin_b12": ("pmol/L", 1 / 1.355),
    "vitamin_d": ("nmol/L", 2.496),
    "creatinine": ("umol/L", 88.42),
    "hemoglobin": ("g/L", 10.0),
}
DECIMALS = {"hba1c": 1, "tsh": 2, "free_t4": 2, "creatinine": 2, "folate": 1, "hemoglobin": 1,
            "potassium": 1, "crp": 1}

LABS = [
    ("KlinikSihat Diagnostic Laboratory", "Jalan Ampang, Kuala Lumpur"),
    ("Meridian Pathology Centre", "Shah Alam, Selangor"),
    ("Indus Diagnostic Lab", "Gulberg, Lahore"),
]


def fmt(key: str, v: float) -> str:
    d = DECIMALS.get(key, 0)
    return f"{v:.{d}f}"


def range_text(lo, hi, conv=1.0, d=0) -> str:
    if lo is not None and hi is not None:
        return f"{lo * conv:.{d}f} - {hi * conv:.{d}f}"
    if hi is not None:
        return f"< {hi * conv:.{d}f}"
    return f"> {lo * conv:.{d}f}"


def build_rows(values: dict[str, float], si: set[str]) -> list[dict]:
    rows = []
    for key, v in values.items():
        name, unit, lo, hi = TESTS[key]
        conv, d = 1.0, DECIMALS.get(key, 0)
        if key in si:
            unit, conv = SI[key]
            d = 1 if conv < 1 or key == "vitamin_d" else 0
            if key == "creatinine":
                d = 0
        shown = v * conv
        vtxt = f"{shown:.{d}f}"
        flag = ""
        if hi is not None and v > hi:
            flag = "H"
        elif lo is not None and v < lo:
            flag = "L"
        rows.append({"key": key, "name": name, "value": vtxt, "unit": unit, "flag": flag,
                     "range": range_text(lo, hi, conv, d)})
    return rows


def draw_report(path: Path, *, person: str, age: int, sex: str, collected: str, lab: tuple[str, str],
                rows: list[dict], layout: str = "table", ref: str = "") -> None:
    c = canvas.Canvas(str(path), pagesize=A4)
    w, h = A4
    c.setFillColor(colors.HexColor("#0f3d63"))
    c.rect(0, h - 70, w, 70, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(40, h - 38, lab[0])
    c.setFont("Helvetica", 9)
    c.drawString(40, h - 54, lab[1] + "  |  Tel: 03-0000 0000  |  SYNTHETIC SAMPLE - NOT A REAL REPORT")
    c.setFillColor(colors.black)
    y = h - 100
    c.setFont("Helvetica", 10)
    c.drawString(40, y, f"Patient Name: {person}")
    c.drawString(320, y, f"Lab No: {ref or random.randint(100000, 999999)}")
    y -= 15
    c.drawString(40, y, f"Age/Sex: {age} / {sex}")
    c.drawString(320, y, f"Collected: {collected}")
    y -= 15
    c.drawString(40, y, "Referred by: Dr. A. Example")
    c.drawString(320, y, "Specimen: Serum / Whole blood")
    y -= 28
    c.setFont("Helvetica-Bold", 12)
    c.drawString(40, y, "LABORATORY REPORT")
    y -= 20
    if layout == "table":
        c.setFont("Helvetica-Bold", 9)
        for x, label in ((40, "TEST"), (250, "RESULT"), (310, "FLAG"), (350, "UNIT"), (440, "REFERENCE RANGE")):
            c.drawString(x, y, label)
        y -= 6
        c.line(40, y, w - 40, y)
        y -= 14
        c.setFont("Helvetica", 9.5)
        for r in rows:
            c.drawString(40, y, r["name"])
            if r["flag"]:
                c.setFont("Helvetica-Bold", 9.5)
            c.drawString(250, y, r["value"])
            c.drawString(310, y, r["flag"])
            c.setFont("Helvetica", 9.5)
            c.drawString(350, y, r["unit"])
            c.drawString(440, y, r["range"])
            y -= 17
    else:  # "colon" layout: Name: value unit (range) flag
        c.setFont("Helvetica", 10)
        for r in rows:
            flag = f"  [{r['flag']}]" if r["flag"] else ""
            c.drawString(40, y, f"{r['name']}: {r['value']} {r['unit']} (Ref: {r['range']}){flag}")
            y -= 17
    y -= 20
    c.setFont("Helvetica-Oblique", 8)
    c.drawString(40, y, "H = above reference range, L = below reference range. Results to be interpreted by a registered medical practitioner.")
    c.drawString(40, y - 12, "This document is synthetic and was generated for software testing. It contains no real patient data.")
    c.showPage()
    c.save()


def pdf_to_photo(pdf_path: Path, png_path: Path) -> None:
    """Make a slightly rotated, softened 'phone photo' of a report to exercise OCR."""
    import pypdfium2 as pdfium
    from PIL import ImageFilter

    page = pdfium.PdfDocument(str(pdf_path))[0]
    img = page.render(scale=2.2).to_pil().convert("RGB")
    img = img.rotate(1.2, expand=True, fillcolor=(236, 233, 226)).filter(ImageFilter.GaussianBlur(0.6))
    img.save(png_path)


def label(path: Path, collected_iso: str, rows: list[dict], conv_values: dict[str, float]) -> None:
    LABELS.mkdir(parents=True, exist_ok=True)
    data = {"file": path.name, "collected_on": collected_iso,
            "values": [{"analyte_key": r["key"], "value": float(r["value"]), "unit": r["unit"],
                        "range": r["range"]} for r in rows]}
    (LABELS / (path.stem + ".json")).write_text(json.dumps(data, indent=2))


# ----------------------------------------------------------------------------- persona
AISHAH = [  # 68-year-old with slowly rising sugar, falling B12, thyroid drifting up
    ("2025-11-12", "12 Nov 2025", LABS[0], set(), {
        "hba1c": 5.9, "glucose_fasting": 104, "total_cholesterol": 228, "ldl": 146, "hdl": 48,
        "triglycerides": 168, "vitamin_b12": 268, "vitamin_d": 19.5, "tsh": 3.10, "hemoglobin": 12.6,
        "creatinine": 0.86, "egfr": 72, "potassium": 4.3, "sodium": 139}),
    ("2026-04-08", "08/04/2026", LABS[1], {"glucose_fasting", "total_cholesterol", "ldl", "hdl", "triglycerides", "vitamin_b12"}, {
        "hba1c": 6.2, "glucose_fasting": 112, "total_cholesterol": 221, "ldl": 139, "hdl": 46,
        "triglycerides": 175, "vitamin_b12": 214, "vitamin_d": 24.0, "tsh": 3.85, "hemoglobin": 12.1,
        "creatinine": 0.92, "egfr": 66, "potassium": 4.5, "sodium": 138, "folate": 5.8}),
    ("2026-09-22", "2026-09-22", LABS[0], set(), {
        "hba1c": 6.6, "glucose_fasting": 126, "total_cholesterol": 214, "ldl": 131, "hdl": 44,
        "triglycerides": 182, "vitamin_b12": 172, "vitamin_d": 21.0, "tsh": 4.85, "free_t4": 0.92,
        "hemoglobin": 11.4, "creatinine": 0.98, "egfr": 61, "alt": 34, "potassium": 4.6, "sodium": 137,
        "crp": 3.2, "folate": 4.9}),
]


def make_persona() -> list[Path]:
    d = OUT / "persona"
    d.mkdir(parents=True, exist_ok=True)
    paths = []
    for iso, printed, lab, si, values in AISHAH:
        rows = build_rows(values, si)
        p = d / f"aishah_{iso[:7]}.pdf"
        draw_report(p, person="Aishah binti Rahman (synthetic)", age=68, sex="F", collected=printed, lab=lab,
                    rows=rows, layout="table")
        label(p, iso, rows, values)
        paths.append(p)
    return paths


def make_samples() -> None:
    d = OUT / "samples"
    d.mkdir(parents=True, exist_ok=True)
    # 1. a critical value -> urgent banner
    rows = build_rows({"potassium": 6.9, "sodium": 133, "creatinine": 1.9, "egfr": 34, "glucose_fasting": 98,
                       "hemoglobin": 10.9}, set())
    p = d / "sample_critical_potassium.pdf"
    draw_report(p, person="Test Patient (synthetic)", age=71, sex="M", collected="2026-10-02", lab=LABS[2],
                rows=rows, layout="table")
    label(p, "2026-10-02", rows, {})
    # 2. a student with low vitamin D, colon layout, SI units
    rows = build_rows({"vitamin_d": 14.0, "hemoglobin": 13.1, "vitamin_b12": 410, "tsh": 1.6, "glucose_fasting": 86,
                       "total_cholesterol": 168, "ldl": 92, "hdl": 58}, {"vitamin_d", "vitamin_b12"})
    p = d / "sample_student_colon_layout.pdf"
    draw_report(p, person="Daniel Lee (synthetic)", age=24, sex="M", collected="15 Oct 2026", lab=LABS[1],
                rows=rows, layout="colon")
    label(p, "2026-10-15", rows, {})
    # 3. a "phone photo" of the persona's latest report -> OCR path
    pdf_to_photo(OUT / "persona" / "aishah_2026-09.pdf", d / "sample_photo_of_report.png")


def make_eval(n: int, seed: int = 7) -> None:
    rnd = random.Random(seed)
    d = OUT / "eval"
    d.mkdir(parents=True, exist_ok=True)
    keys = list(TESTS)
    for i in range(n):
        picks = rnd.sample(keys, rnd.randint(6, 14))
        values = {}
        for k in picks:
            _, _, lo, hi = TESTS[k]
            lo_ = lo if lo is not None else (hi * 0.4)
            hi_ = hi if hi is not None else (lo * 2.0)
            v = rnd.uniform(lo_ * 0.7, hi_ * 1.4)
            values[k] = round(v, DECIMALS.get(k, 0))
        si = {k for k in picks if k in SI and rnd.random() < 0.35}
        rows = build_rows(values, si)
        y, m, dd = 2025 + rnd.randint(0, 1), rnd.randint(1, 12), rnd.randint(1, 28)
        iso = f"{y}-{m:02d}-{dd:02d}"
        printed = rnd.choice([iso, f"{dd:02d}/{m:02d}/{y}", f"{dd} {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m-1]} {y}"])
        p = d / f"eval_{i:03d}.pdf"
        draw_report(p, person=f"Synthetic Person {i:03d}", age=rnd.randint(20, 85), sex=rnd.choice("MF"),
                    collected=printed, lab=rnd.choice(LABS), rows=rows, layout=rnd.choice(["table", "colon"]))
        label(p, iso, rows, values)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--eval-count", type=int, default=30)
    args = ap.parse_args()
    random.seed(42)
    make_persona()
    make_samples()
    make_eval(args.eval_count)
    print("Synthetic reports written to", OUT)
