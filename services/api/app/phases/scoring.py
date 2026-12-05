"""Score engine (pure functions, no database). score_version "s1".

Every formula here is a transparent prototype rule, not a validated psychometric norm.
A change to any formula must bump SCORE_VERSION so history is never silently rewritten.
"""
from __future__ import annotations

from statistics import mean, median, pstdev
from typing import Optional

SCORE_VERSION = "s1"
TASK_DOMAIN = {"recall": "memory", "pattern": "visuospatial", "stroop": "attention", "trails": "speed", "palace": "spatial"}
DOMAIN_LABEL = {"memory": "Memory", "visuospatial": "Pattern memory", "attention": "Attention", "speed": "Processing speed",
                "spatial": "Spatial memory"}
BASELINE_DAYS = 14
MODE_EASE = {"student": 0.95, "standard": 1.0, "senior": 1.08}   # senior mode paces slower; don't punish it


def clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, v))


def score_task(task: str, m: dict, mode: str = "standard") -> float:
    """Raw measurements -> 0-100."""
    ease = MODE_EASE.get(mode, 1.0)
    if task == "recall":          # recognition: hits and false alarms out of n targets
        n = max(1, int(m.get("targets", 8)))
        s = (m.get("hits", 0) - m.get("false_alarms", 0)) / n * 100
    elif task == "pattern":       # longest pattern reproduced (2-9 cells) plus accuracy
        s = (m.get("span", 2) - 2) / 6 * 85 + m.get("accuracy", 0) * 15
    elif task == "stroop":        # accuracy, speed and how much conflicting colours slow you down
        acc = m.get("accuracy", 0)
        speed = clamp(1 - (m.get("median_rt_ms", 2500) / ease - 600) / 1900, 0.25, 1) / 1
        interference = clamp(1 - max(0, m.get("interference_ms", 0)) / 900, 0.6, 1) / 1
        s = 100 * acc * speed * interference
    elif task == "trails":        # seconds per target, minus a penalty per wrong tap
        per = m.get("seconds", 120) / max(1, m.get("targets", 16)) / ease
        s = 100 * clamp(1 - (per - 0.7) / 3.3, 0.05, 1) / 1 - 3 * m.get("errors", 0)
    elif task == "palace":        # items put back in the right place
        n = max(1, int(m.get("items", 6)))
        s = m.get("correct", 0) / n * 100
    else:
        raise ValueError(f"unknown task {task}")
    return round(clamp(s), 1)


def baseline(scores: list) -> Optional[dict]:
    """Personal baseline from the first BASELINE_DAYS distinct days of a task."""
    if len(scores) < 3:
        return None
    sd = pstdev(scores) if len(scores) > 1 else 0.0
    return {"mean": round(mean(scores), 1), "sd": round(max(sd, 4.0), 1), "n": len(scores)}


def change_flag(recent: list, base: Optional[dict]) -> str:
    """Compare the last week with the personal baseline. Only a sustained change is flagged."""
    if not base or len(recent) < 3:
        return "building"
    z = (median(recent) - base["mean"]) / base["sd"]
    return "lower" if z <= -1.5 else "higher" if z >= 1.5 else "steady"


def pearson(xs: list, ys: list) -> Optional[float]:
    n = len(xs)
    if n < 6:
        return None
    mx, my = mean(xs), mean(ys)
    sx = sum((x - mx) ** 2 for x in xs) ** 0.5
    sy = sum((y - my) ** 2 for y in ys) ** 0.5
    if sx == 0 or sy == 0:
        return None
    return round(sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / (sx * sy), 2)


# ---------------------------------------------------------------- Brain Health Score
# Weights of each pillar when all are available. Missing pillars are left out and the
# rest are re-weighted, so the score always says which evidence it is based on.
PILLARS = [
    ("cognition", "Cognition tests", 0.30),
    ("labs", "Lab report factors", 0.20),
    ("sleep", "Sleep", 0.15),
    ("activity", "Activity", 0.10),
    ("voice", "Voice check-ins", 0.10),
    ("factors", "Modifiable risk factors", 0.15),
]


def sleep_score(hours: float) -> float:
    return round(clamp(100 - abs(hours - 7.5) * 28 if hours < 7.5 else 100 - max(0, hours - 9) * 30), 1)


def steps_score(steps: float) -> float:
    return round(clamp(steps / 8000 * 100), 1)


def brain_score(pillars: dict) -> dict:
    """pillars: key -> 0-100 or None. Returns the 0-1000 score with an explainable breakdown."""
    rows, wsum, total = [], 0.0, 0.0
    for key, label, w in PILLARS:
        v = pillars.get(key)
        rows.append({"key": key, "label": label, "score": v, "weight": w, "available": v is not None})
        if v is not None:
            wsum += w
            total += w * v
    if wsum == 0:
        return {"total": None, "version": "v0", "pillars": rows, "coverage": 0.0}
    for r in rows:
        r["share"] = round(r["weight"] / wsum, 3) if r["available"] else 0
        r["points"] = round(r["share"] * r["score"] * 10) if r["available"] else 0
    have = {r["key"] for r in rows if r["available"]}
    version = "v0" if have <= {"labs", "factors"} else "v2" if have - {"cognition", "labs", "factors"} else "v1"
    return {"total": round(total / wsum * 10), "version": version, "pillars": rows, "coverage": round(wsum, 2)}
