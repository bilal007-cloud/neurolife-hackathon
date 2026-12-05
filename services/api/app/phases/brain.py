"""3D Brain Map: turns a person's own NeuroLife signals into colours on an illustrative brain.

Each MindCheck task, VoiceSense, BodySync, the lab report and the NeuroRisk factors are linked to the
brain areas they are mostly designed to involve (for learning). The map is NOT a scan and does not
measure the structure or health of any brain area; the app says so on screen.
"""
from __future__ import annotations

from datetime import date, timedelta
from statistics import mean
from typing import Dict, List, Optional

from . import scoring, signals

# key, list of (source key, kind) where kind is "task" | "pillar" | "factor"
REGIONS = [
    {"key": "frontal", "sources": [("stroop", "task"), ("trails", "task")]},
    {"key": "temporal", "sources": [("recall", "task"), ("hearing", "factor")]},
    {"key": "parietal", "sources": [("pattern", "task"), ("palace", "task")]},
    {"key": "occipital", "sources": [("trails", "task"), ("vision", "factor")]},
    {"key": "speech", "sources": [("voice", "pillar")]},
    {"key": "cerebellum", "sources": [("activity", "pillar"), ("inactivity", "factor")]},
    {"key": "brainstem", "sources": [("sleep", "pillar")]},
    {"key": "vessels", "sources": [("labs", "pillar"), ("ldl", "factor"), ("diabetes", "factor"),
                                   ("hypertension", "factor"), ("smoking", "factor")]},
]
TASK_LABEL = {"recall": "Word memory", "pattern": "Pattern memory", "stroop": "Colour focus", "trails": "Number trail",
              "palace": "Memory palace"}
PILLAR_LABEL = {"voice": "Voice check-ins", "activity": "Activity", "sleep": "Sleep", "labs": "Lab report factors"}
DEFAULT_FUTURE = {"sleep_hours": 7.5, "steps": 8000, "treated": ["hearing", "vision", "ldl", "diabetes", "hypertension"]}


def _inputs(d: signals.Data, as_of: date) -> dict:
    cog = signals.cog_summary(d, as_of)
    body = signals.body_summary(d, as_of)
    rk = signals.risk_summary(d, as_of)
    return {
        "tasks": {t["task"]: {"now": t["now"], "flag": t["flag"], "baseline": t["baseline"]["mean"] if t["baseline"] else None}
                  for t in cog["tasks"]},
        "pillars": {"voice": signals.voice_summary(d, as_of)["pillar"], "activity": body["activity_pillar"],
                    "sleep": body["sleep_pillar"], "labs": signals.labs_pillar(d, as_of)},
        "factors": {f["key"]: f for f in rk["factors"]},
        "week": {"sleep_hours": body["week"]["sleep_hours"], "steps": body["week"]["steps"]},
    }


def _regions(inp: dict) -> List[dict]:
    out = []
    for reg in REGIONS:
        nums, sources, flags = [], [], []
        for key, kind in reg["sources"]:
            if kind == "task":
                t = inp["tasks"].get(key) or {}
                v = t.get("now")
                sources.append({"key": key, "kind": kind, "label": TASK_LABEL[key], "value": v, "flag": t.get("flag", "none"),
                                "baseline": t.get("baseline")})
                if v is not None:
                    nums.append(v)
            elif kind == "pillar":
                v = inp["pillars"].get(key)
                sources.append({"key": key, "kind": kind, "label": PILLAR_LABEL[key], "value": v, "flag": None, "baseline": None})
                if v is not None:
                    nums.append(v)
            else:
                f = inp["factors"].get(key)
                if f and (f["level"] or 0) > 0:
                    flags.append({"key": key, "label": f["label"], "action": f["action"], "evidence": f["evidence"]})
        value = round(mean(nums), 1) if nums else None
        out.append({"key": reg["key"], "value": value, "sources": sources, "flags": flags,
                    "lower": [s["label"] for s in sources if s["flag"] == "lower"]})
    return out


def _future(inp: dict, assume: dict) -> dict:
    """The same inputs with a few habits changed. Thinking-test and voice results are left exactly as they are:
    nothing here predicts how a brain would change."""
    f = {"tasks": inp["tasks"], "pillars": dict(inp["pillars"]), "factors": {k: dict(v) for k, v in inp["factors"].items()}}
    applied = []
    if inp["pillars"]["sleep"] is not None and (inp["week"]["sleep_hours"] or 0) < assume["sleep_hours"]:
        f["pillars"]["sleep"] = scoring.sleep_score(assume["sleep_hours"])
        applied.append({"key": "sleep", "text": f"Sleep {assume['sleep_hours']} hours a night"})
    if inp["pillars"]["activity"] is not None and (inp["week"]["steps"] or 0) < assume["steps"]:
        f["pillars"]["activity"] = scoring.steps_score(assume["steps"])
        f["factors"].setdefault("inactivity", {"level": 0})["level"] = 0
        applied.append({"key": "steps", "text": f"{assume['steps']:,} steps a day"})
    for key in assume["treated"]:
        fac = f["factors"].get(key)
        if fac and (fac.get("level") or 0) > 0:
            fac["level"] = 0
            applied.append({"key": key, "text": f"{fac['label']}: treated or back in range"})
    if inp["pillars"]["labs"] is not None and any(a["key"] in ("ldl", "diabetes") for a in applied):
        f["pillars"]["labs"] = round(min(100.0, inp["pillars"]["labs"] + 8.0), 1)
    return {"regions": _regions(f), "applied": applied}


def brain_map(d: signals.Data, today: date) -> dict:
    now = _inputs(d, today)
    weeks = []
    for k in range(8, -1, -1):
        day = today - timedelta(days=7 * k)
        inp = now if k == 0 else _inputs(d, day)
        regs = _regions(inp)
        if any(r["value"] is not None for r in regs):
            weeks.append({"day": day.isoformat(), "values": {r["key"]: r["value"] for r in regs},
                          "score": signals.score(d, day)["total"]})
    regions = _regions(now)
    # Compared with the person's own past: the same area 2 to 6 weeks ago. A drop of 5 points or more,
    # or a task below its personal baseline, is marked so the map can pulse it.
    past = weeks[-7:-2] if len(weeks) >= 4 else []
    for r in regions:
        old = [w["values"][r["key"]] for w in past if w["values"].get(r["key"]) is not None]
        r["change"] = round(r["value"] - mean(old), 1) if old and r["value"] is not None else None
        r["dropping"] = bool(r["lower"]) or (r["change"] is not None and r["change"] <= -5)
    cog = signals.cog_summary(d, today)
    return {
        "regions": regions,
        "weeks": weeks,
        "future": _future(now, DEFAULT_FUTURE),
        "activity": {"streak": cog["streak"], "sessions_week": len([s for s in d.cog if s.day > today - timedelta(days=7)])},
        "note": ("An illustration for learning. Colours come from your own check-ins and reports, placed on the brain areas "
                 "each task mostly uses. It is not a scan and does not show the structure or health of your brain."),
    }
