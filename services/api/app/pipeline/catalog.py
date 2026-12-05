"""Analyte catalog: the single source of truth for what NeuroLife can read.

Every number shown to a user is compared against these definitions in
code. The LLM never decides whether a value is high, low or critical.

IMPORTANT: default reference ranges and critical thresholds below are
common adult values used for the prototype only. Each lab's own printed
range always wins when present. A medical advisor must review this file
before any public release.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable


@dataclass(frozen=True)
class Analyte:
    key: str
    name: str                      # display name (English)
    unit: str                      # canonical unit
    aliases: tuple[str, ...]       # lowercase names seen on reports
    low: float | None              # default reference range (canonical unit)
    high: float | None
    critical_low: float | None = None
    critical_high: float | None = None
    # other unit (lowercase, normalized) -> function converting to canonical
    conversions: dict[str, Callable[[float], float]] = field(default_factory=dict)
    factor: str = ""               # brain-health factor key (see FACTORS)
    kb_id: str = ""                # knowledge-base document id
    decimals: int = 1
    plausible: tuple[float, float] = (0.0, 1e9)  # physiologically possible (canonical); outside = misread


# Brain-health factor groups. Keys are referenced by the app for icons/colours.
FACTORS: dict[str, dict[str, str]] = {
    "diabetes": {"en": "Blood sugar", "ms": "Gula dalam darah", "ur": "خون میں شوگر"},
    "cholesterol": {"en": "Cholesterol", "ms": "Kolesterol", "ur": "کولیسٹرول"},
    "vascular": {"en": "Heart & vessels", "ms": "Jantung & saluran darah", "ur": "دل اور خون کی نالیاں"},
    "vitamins": {"en": "Vitamins", "ms": "Vitamin", "ur": "وٹامنز"},
    "thyroid": {"en": "Thyroid", "ms": "Tiroid", "ur": "تھائرائیڈ"},
    "blood": {"en": "Blood count", "ms": "Kiraan darah", "ur": "خون کی مقدار"},
    "kidney": {"en": "Kidneys", "ms": "Buah pinggang", "ur": "گردے"},
    "liver": {"en": "Liver", "ms": "Hati", "ur": "جگر"},
    "electrolytes": {"en": "Electrolytes", "ms": "Elektrolit", "ur": "الیکٹرولائٹس"},
    "inflammation": {"en": "Inflammation", "ms": "Keradangan", "ur": "سوزش"},
}


def _mul(k: float) -> Callable[[float], float]:
    return lambda v: v * k


ANALYTES: list[Analyte] = [
    Analyte(
        "hba1c", "HbA1c", "%",
        ("hba1c", "hb a1c", "hemoglobin a1c", "haemoglobin a1c", "glycated hemoglobin",
         "glycated haemoglobin", "glycosylated hemoglobin", "a1c"),
        4.0, 5.6,
        conversions={"mmol/mol": lambda v: v * 0.09148 + 2.152},
        plausible=(3, 20), factor="diabetes", kb_id="hba1c",
    ),
    Analyte(
        "glucose_fasting", "Fasting glucose", "mg/dL",
        ("fasting plasma glucose", "fasting blood glucose", "fasting blood sugar", "fasting glucose",
         "glucose, fasting", "glucose (fasting)", "glucose fasting", "fbs", "fbg", "fpg", "glucose"),
        70, 99, critical_low=54, critical_high=400,
        conversions={"mmol/l": _mul(18.016)},
        plausible=(10, 1500), factor="diabetes", kb_id="glucose", decimals=0,
    ),
    Analyte(
        "total_cholesterol", "Total cholesterol", "mg/dL",
        ("total cholesterol", "cholesterol, total", "cholesterol total", "cholesterol (total)", "cholesterol"),
        None, 199,
        conversions={"mmol/l": _mul(38.67)},
        plausible=(50, 1000), factor="cholesterol", kb_id="cholesterol", decimals=0,
    ),
    Analyte(
        "ldl", "LDL cholesterol", "mg/dL",
        ("ldl cholesterol", "ldl-cholesterol", "ldl-c", "ldl c", "low density lipoprotein",
         "ldl (calculated)", "ldl"),
        None, 99,
        conversions={"mmol/l": _mul(38.67)},
        plausible=(10, 700), factor="cholesterol", kb_id="ldl", decimals=0,
    ),
    Analyte(
        "hdl", "HDL cholesterol", "mg/dL",
        ("hdl cholesterol", "hdl-cholesterol", "hdl-c", "hdl c", "high density lipoprotein", "hdl"),
        40, None,
        conversions={"mmol/l": _mul(38.67)},
        plausible=(5, 200), factor="vascular", kb_id="hdl", decimals=0,
    ),
    Analyte(
        "triglycerides", "Triglycerides", "mg/dL",
        ("triglycerides", "triglyceride", "trig", "tg"),
        None, 149,
        conversions={"mmol/l": _mul(88.57)},
        plausible=(10, 5000), factor="vascular", kb_id="triglycerides", decimals=0,
    ),
    Analyte(
        "vitamin_b12", "Vitamin B12", "pg/mL",
        ("vitamin b12", "vitamin b-12", "vit b12", "vit. b12", "cobalamin", "cyanocobalamin", "b12"),
        200, 900,
        conversions={"pmol/l": _mul(1.355), "ng/l": _mul(1.0)},
        plausible=(50, 5000), factor="vitamins", kb_id="vitamin_b12", decimals=0,
    ),
    Analyte(
        "folate", "Folate", "ng/mL",
        ("serum folate", "folate", "folic acid", "vitamin b9"),
        3.0, 20.0,
        conversions={"nmol/l": lambda v: v / 2.266, "ug/l": _mul(1.0)},
        plausible=(0.5, 60), factor="vitamins", kb_id="folate",
    ),
    Analyte(
        "vitamin_d", "Vitamin D (25-OH)", "ng/mL",
        ("25-hydroxyvitamin d", "25-hydroxy vitamin d", "25-oh vitamin d", "25(oh) vitamin d",
         "vitamin d, 25-oh", "vitamin d 25-oh", "vitamin d (25-oh)", "25(oh)d", "vitamin d3",
         "vitamin d", "vit d", "vit. d"),
        30, 100,
        conversions={"nmol/l": lambda v: v / 2.496, "ug/l": _mul(1.0)},
        plausible=(2, 250), factor="vitamins", kb_id="vitamin_d",
    ),
    Analyte(
        "tsh", "TSH", "mIU/L",
        ("thyroid stimulating hormone", "thyroid-stimulating hormone", "thyrotropin", "tsh"),
        0.4, 4.0,
        conversions={"uiu/ml": _mul(1.0), "miu/ml": _mul(1000.0)},
        plausible=(0.001, 200), factor="thyroid", kb_id="tsh", decimals=2,
    ),
    Analyte(
        "free_t4", "Free T4", "ng/dL",
        ("free thyroxine", "free t4", "ft4", "t4, free", "t4 free"),
        0.8, 1.8,
        conversions={"pmol/l": lambda v: v / 12.87},
        plausible=(0.1, 8), factor="thyroid", kb_id="free_t4", decimals=2,
    ),
    Analyte(
        "hemoglobin", "Hemoglobin", "g/dL",
        ("hemoglobin", "haemoglobin", "hgb", "hb"),
        12.0, 17.5, critical_low=7.0, critical_high=20.0,
        conversions={"g/l": lambda v: v / 10.0, "mmol/l": _mul(1.611)},
        plausible=(3, 25), factor="blood", kb_id="hemoglobin",
    ),
    Analyte(
        "creatinine", "Creatinine", "mg/dL",
        ("serum creatinine", "creatinine"),
        0.6, 1.2,
        conversions={"umol/l": lambda v: v / 88.42},
        plausible=(0.1, 25), factor="kidney", kb_id="creatinine", decimals=2,
    ),
    Analyte(
        "egfr", "eGFR", "mL/min/1.73m²",
        ("egfr", "estimated gfr", "estimated glomerular filtration rate", "gfr, estimated", "gfr"),
        60, None,
        conversions={"ml/min": _mul(1.0)},
        plausible=(2, 200), factor="kidney", kb_id="egfr", decimals=0,
    ),
    Analyte(
        "alt", "ALT", "U/L",
        ("alanine aminotransferase", "alanine transaminase", "alt (sgpt)", "sgpt", "alt"),
        7, 56,
        conversions={"iu/l": _mul(1.0)},
        plausible=(1, 5000), factor="liver", kb_id="alt", decimals=0,
    ),
    Analyte(
        "potassium", "Potassium", "mmol/L",
        ("potassium", "k+", "k"),
        3.5, 5.1, critical_low=2.8, critical_high=6.2,
        conversions={"meq/l": _mul(1.0)},
        plausible=(1.0, 10), factor="electrolytes", kb_id="potassium",
    ),
    Analyte(
        "sodium", "Sodium", "mmol/L",
        ("sodium", "na+", "na"),
        135, 145, critical_low=120, critical_high=160,
        conversions={"meq/l": _mul(1.0)},
        plausible=(90, 200), factor="electrolytes", kb_id="sodium", decimals=0,
    ),
    Analyte(
        "crp", "C-reactive protein", "mg/L",
        ("high sensitivity crp", "hs-crp", "hscrp", "c-reactive protein", "c reactive protein", "crp"),
        None, 5.0,
        conversions={"mg/dl": _mul(10.0)},
        plausible=(0, 500), factor="inflammation", kb_id="crp",
    ),
]

BY_KEY: dict[str, Analyte] = {a.key: a for a in ANALYTES}

# (alias, analyte) sorted longest-first so "ldl cholesterol" wins over "cholesterol"
ALIAS_INDEX: list[tuple[str, Analyte]] = sorted(
    ((alias, a) for a in ANALYTES for alias in a.aliases),
    key=lambda pair: len(pair[0]),
    reverse=True,
)


# Common OCR confusions in units (I/l/1, µ/u) and equivalent spellings.
UNIT_FIXES = {"mlu/l": "miu/l", "m1u/l": "miu/l", "mu/l": "miu/l", "ulu/ml": "uiu/ml", "mlu/ml": "miu/ml",
              "mg/dl.": "mg/dl", "mmol/1": "mmol/l", "umol/1": "umol/l", "pmol/1": "pmol/l", "nmol/1": "nmol/l",
              "g/d1": "g/dl", "mg/d1": "mg/dl", "u/1": "u/l", "iu/1": "iu/l"}


def normalize_unit(unit: str) -> str:
    u = (unit or "").strip().lower()
    u = u.replace("µ", "u").replace("μ", "u").replace("mcg", "ug")
    u = u.replace(" ", "")
    return UNIT_FIXES.get(u, u)


def to_canonical(analyte: Analyte, value: float, unit: str) -> tuple[float, bool]:
    """Convert value to the analyte's canonical unit.

    Returns (value, ok). ok is False when the unit is unknown, in which case
    the caller must not compare the value against default ranges.
    """
    u = normalize_unit(unit)
    if not u or u == normalize_unit(analyte.unit):
        return value, True
    # tolerant matches for canonical spellings
    canon = normalize_unit(analyte.unit)
    if u.replace("/", "") == canon.replace("/", ""):
        return value, True
    if analyte.key == "egfr" and u.startswith("ml/min"):
        return value, True
    if u in analyte.conversions:
        return analyte.conversions[u](value), True
    return value, False
