"""P5 NeuroRisk: a transparent index over the 14 modifiable risk factors named by the
Lancet Commission on dementia prevention (2024 update).

The weights are the Commission's population attributable fractions (they sum to 45).
They describe populations, not one person: this is risk AWARENESS, never a diagnosis or
a personal probability. A medical advisor must review every threshold before launch.
"""
from __future__ import annotations

from typing import Optional

# key, label, weight (PAF %), life stage in the Commission's model, plain action
FACTORS = [
    ("hearing", "Untreated hearing loss", 7, "midlife", "Get a hearing test. Hearing aids are linked with lower risk."),
    ("ldl", "High LDL cholesterol", 7, "midlife", "Discuss your LDL result and options with your doctor."),
    ("education", "Less early education", 5, "early life", "Keep learning: courses, languages and mentally active hobbies."),
    ("social", "Social isolation", 5, "late life", "Plan regular contact: one call or visit most days."),
    ("depression", "Depression", 3, "midlife", "Low mood is treatable. Talk to a doctor or counsellor."),
    ("tbi", "Head injury", 3, "midlife", "Protect your head: helmets, seat belts and fall-proofing at home."),
    ("air", "Air pollution", 3, "late life", "On poor air days, keep windows shut and consider a purifier."),
    ("smoking", "Smoking", 2, "midlife", "Stopping at any age lowers risk. Ask about quit support."),
    ("diabetes", "Diabetes", 2, "midlife", "Keep blood sugar in your target range with your care team."),
    ("hypertension", "High blood pressure", 2, "midlife", "Check your blood pressure and keep it controlled."),
    ("inactivity", "Physical inactivity", 2, "midlife", "Build up to 30 minutes of brisk walking on most days."),
    ("vision", "Untreated vision loss", 2, "late life", "Have your eyes checked. Treat cataracts and update glasses."),
    ("obesity", "Obesity", 1, "midlife", "Small, steady changes to food and movement add up."),
    ("alcohol", "Excess alcohol", 1, "midlife", "Keep alcohol low, or avoid it."),
]
TOTAL_WEIGHT = sum(f[2] for f in FACTORS)   # 45
QUESTIONS = {
    "hearing": "Do you have trouble hearing that is not corrected (for example with a hearing aid)?",
    "education": "Did your formal education end before secondary school was completed?",
    "social": "Do you go most weeks without meeting or calling friends or family?",
    "depression": "Over the last two weeks, have you felt down or lost interest in things on most days?",
    "tbi": "Have you ever had a head injury that knocked you out or needed hospital care?",
    "air": "Do you live beside a busy road or in an area with frequent haze or smog?",
    "smoking": "Do you currently smoke?",
    "hypertension": "Has a doctor told you that your blood pressure is high?",
    "vision": "Do you have trouble seeing that is not corrected (for example with glasses or surgery)?",
    "obesity": "Has a doctor told you that your weight is in the obese range (BMI 30 or more)?",
    "alcohol": "Do you usually have more than 14 alcoholic drinks a week?",
    "ldl": "Has a doctor told you that your LDL (\"bad\") cholesterol is high?",
    "diabetes": "Has a doctor told you that you have diabetes?",
    "inactivity": "Do you get less than 30 minutes of brisk activity on most days?",
}
ANSWER_LEVEL = {"yes": 1.0, "managed": 0.0, "no": 0.0}


def _from_data(key: str, labs: dict, avg_steps: Optional[float]):
    """Returns (level, source, evidence) from measured data, or None when there is none."""
    if key == "ldl" and "ldl" in labs:
        v = labs["ldl"]
        if v.status in ("high", "critical_high"):
            lvl = 1.0 if (v.deviation_pct or 0) >= 15 else 0.5
        elif v.status == "normal":
            lvl = 0.0
        else:
            return None
        return lvl, "labs", f"LDL {v.value:g} {v.unit}"
    if key == "diabetes" and "hba1c" in labs:
        v = labs["hba1c"]
        if v.status == "unverified":
            return None
        lvl = 1.0 if v.value >= 6.5 else 0.5 if v.value >= 5.7 else 0.0
        return lvl, "labs", f"HbA1c {v.value:g}%"
    if key == "inactivity" and avg_steps is not None:
        lvl = 1.0 if avg_steps < 5000 else 0.5 if avg_steps < 7500 else 0.0
        return lvl, "wearable", f"{round(avg_steps):,} steps a day on average"
    return None


def assess(labs: dict, avg_steps: Optional[float], answers: dict, overrides: Optional[dict] = None) -> dict:
    """labs: analyte_key -> latest LabValue. answers: questionnaire. overrides: key -> level (what-if)."""
    rows, load, known_w = [], 0.0, 0
    for key, label, w, stage, action in FACTORS:
        level = source = evidence = None
        measured = _from_data(key, labs, avg_steps)
        ans = answers.get(key)
        if measured:
            level, source, evidence = measured
            if ans == "managed" and key != "inactivity":
                evidence += " (you said this is being treated)"
        elif ans in ANSWER_LEVEL:
            level, source = ANSWER_LEVEL[ans], "you"
        if overrides and key in overrides:
            level, source = overrides[key], source or "what-if"
        status = ("unknown" if level is None else "managed" if ans == "managed" and level == 0 else
                  "present" if level >= 1 else "partial" if level > 0 else "clear")
        if level is not None:
            known_w += w
            load += w * level
        rows.append({"key": key, "label": label, "weight": w, "stage": stage, "level": level, "status": status,
                     "source": source, "evidence": evidence, "action": action, "question": QUESTIONS[key],
                     "points": round(w * level, 1) if level is not None else None, "answer": ans})
    unknown_w = TOTAL_WEIGHT - known_w
    actions = [r for r in sorted(rows, key=lambda r: -(r["points"] or 0)) if (r["points"] or 0) > 0][:3]
    return {
        "factors": rows,
        "load": round(load, 1), "total": TOTAL_WEIGHT, "known_weight": known_w, "unknown_weight": unknown_w,
        "pillar": round(100 - load / known_w * 100, 1) if known_w >= 12 else None,
        "top_actions": [{"key": r["key"], "label": r["label"], "action": r["action"], "points": r["points"]} for r in actions],
        "source_note": "Weights: Lancet Commission on dementia prevention, intervention and care (2024). "
                       "Population-level figures. Not a diagnosis and not your personal chance of any condition.",
    }
