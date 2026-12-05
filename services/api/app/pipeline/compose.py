"""Build the plain-language summary for one report in one language.

Two modes, same output shape:
* "grounded-template" (default, offline): every sentence is either written by
  code from extracted numbers, or copied from a reviewed KB chunk. Zero
  hallucination by construction; good for demos and as a safety fallback.
* "llm": an OpenAI-compatible model rewrites the explanation more naturally,
  using ONLY numbered chunks. Every sentence is then verified; unsupported
  sentences are dropped. Numbers, flags, trends and urgent banners always come
  from code, never from the model.
"""
from __future__ import annotations

import json
import logging
import urllib.request
from datetime import date

from ..config import settings
from . import retrieve, verify
from .catalog import FACTORS
from .flags import FlaggedValue
from .i18n import join_names, t

log = logging.getLogger(__name__)


def _fmt(v: float | None, decimals: int = 1) -> str:
    if v is None:
        return "—"
    if abs(v - round(v)) < 1e-9:
        return str(int(round(v)))
    return f"{v:.{decimals}f}".rstrip("0").rstrip(".")


def _range_text(f: FlaggedValue) -> str:
    if f.ref_low is not None and f.ref_high is not None:
        return f"{_fmt(f.ref_low, 2)}–{_fmt(f.ref_high, 2)}"
    if f.ref_high is not None:
        return f"< {_fmt(f.ref_high, 2)}"
    if f.ref_low is not None:
        return f"> {_fmt(f.ref_low, 2)}"
    return ""


def _section_for(status: str) -> str:
    if status in ("high", "critical_high"):
        return "high"
    if status in ("low", "critical_low"):
        return "low"
    return "about"


def _cite_entry(c: retrieve.Chunk) -> dict:
    return {"title": c.title, "source_name": c.source_name, "source_url": c.source_url,
            "section": c.section, "text": c.text}


def compute_trends(flagged: list[FlaggedValue], previous: dict[str, tuple[float, date]]) -> list[dict]:
    out = []
    for f in flagged:
        if f.analyte_key not in previous or f.status in ("unknown", "unverified"):
            continue
        prev_val, prev_date = previous[f.analyte_key]
        change = ((f.value - prev_val) / prev_val * 100) if prev_val else 0.0
        direction = "same" if abs(change) < 3 else ("up" if change > 0 else "down")
        # "better" = moving toward the middle of the range
        mid = None
        if f.ref_low is not None and f.ref_high is not None:
            mid = (f.ref_low + f.ref_high) / 2
        elif f.ref_high is not None:
            mid = f.ref_high * 0.8
        elif f.ref_low is not None:
            mid = f.ref_low * 1.3
        better = None if mid is None or direction == "same" else abs(f.value - mid) < abs(prev_val - mid)
        out.append({"analyte_key": f.analyte_key, "name": f.name, "previous": prev_val,
                    "previous_date": prev_date.isoformat(), "current": f.value,
                    "change_pct": round(change, 1), "direction": direction, "better": better})
    return out


# --------------------------------------------------------------------------- template mode
def compose_template(flagged: list[FlaggedValue], trends: list[dict], lang: str,
                     collected_on: date | None) -> dict:
    citations: dict[str, dict] = {}
    chunk_map: dict[str, retrieve.Chunk] = {}

    def cite(chunks: list[retrieve.Chunk]) -> list[str]:
        ids = []
        for c in chunks:
            citations[c.chunk_id] = _cite_entry(c)
            chunk_map[c.chunk_id] = c
            ids.append(c.chunk_id)
        return ids

    attention = [f for f in flagged if f.severity >= 1]
    total = len(flagged)
    review = [f for f in flagged if f.needs_review]
    # keep numbers/ranges left-to-right inside Urdu sentences (Unicode isolates)
    w = (lambda x: f"\u2066{x}\u2069") if lang == "ur" else (lambda x: x)
    trend_by_key = {tr["analyte_key"]: tr for tr in trends}

    headline = (t(lang, "headline_attention", n=len(attention), total=total) if attention
                else t(lang, "headline_ok", total=total))
    date_part = t(lang, "date_part", date=w(collected_on.isoformat())) if collected_on else ""
    overview = [{"text": t(lang, "overview", total=total, date_part=date_part), "cites": ["report"]}]
    if attention:
        overview.append({"text": t(lang, "overview_flagged", names=join_names(lang, [f.name for f in attention[:4]])),
                         "cites": ["report"]})
    else:
        overview.append({"text": t(lang, "overview_ok"), "cites": ["report"]})
    if review:
        overview.append({"text": t(lang, "overview_review", n=len(review)), "cites": ["report"]})

    items = []
    for f in flagged:
        sentences = []
        if f.needs_review:
            items.append({"analyte_key": f.analyte_key, "brain": [], "explanation": [
                {"text": t(lang, "review_sentence", name=f.name, value=_fmt(f.value_as_reported, 2),
                           unit=f.unit_as_reported), "cites": ["report"]}]})
            continue
        rng = _range_text(f)
        if rng:
            sentences.append({"text": t(lang, "value_sentence", name=f.name, value=w(_fmt(f.value, 2)), unit=f.unit,
                                        status=t(lang, "st_" + (f.status if f.status != "unknown" else "normal")),
                                        range=w(rng)), "cites": ["report"]})
        else:
            sentences.append({"text": t(lang, "value_sentence_norange", name=f.name, value=_fmt(f.value, 2),
                                        unit=f.unit), "cites": ["report"]})
        tr = trend_by_key.get(f.analyte_key)
        if tr:
            key = {"up": "trend_up", "down": "trend_down", "same": "trend_same"}[tr["direction"]]
            sentences.append({"text": t(lang, key, prev=w(_fmt(tr["previous"], 2)), curr=w(_fmt(tr["current"], 2)),
                                        date=w(tr["previous_date"])), "cites": ["report"]})
        section = _section_for(f.status)
        kb = retrieve.linked(f.kb_id, (section,) if section == "about" else ("about", section), lang)
        for c in kb:
            sentences.append({"text": c.text, "cites": cite([c])})
        brain = retrieve.linked(f.kb_id, ("brain",), lang)
        items.append({
            "analyte_key": f.analyte_key,
            "explanation": sentences,
            "brain": [{"text": c.text, "cites": cite([c])} for c in brain] if f.severity >= 1 else [],
        })

    actions, questions = [], []
    seen_actions: set[str] = set()
    for f in attention[:4]:
        for c in retrieve.linked(f.kb_id, ("actions",), lang):
            for a in (retrieve.get_section(f.kb_id, "actions", lang) or []):
                if a not in seen_actions:
                    seen_actions.add(a)
                    actions.append({"text": a, "cites": cite([c]), "analyte_key": f.analyte_key})
        for q in (retrieve.get_section(f.kb_id, "questions", lang) or []):
            questions.append({"text": q, "analyte_key": f.analyte_key})
    if not actions:
        for c in retrieve.linked("who_lifestyle", ("body",), lang):
            actions.append({"text": c.text, "cites": cite([c]), "analyte_key": None})
    questions = questions[:6] + [{"text": t(lang, "q_general_1"), "analyte_key": None},
                                 {"text": t(lang, "q_general_2"), "analyte_key": None}]

    urgent = None
    critical = [f for f in flagged if f.severity >= 3]
    if critical:
        uc = retrieve.linked("urgent_care", ("body",), lang)
        urgent = {
            "title": t(lang, "urgent_title"),
            "text": t(lang, "urgent_body", names=join_names(lang, [f.name for f in critical]),
                      verb=t(lang, "verb_one" if len(critical) == 1 else "verb_many")),
            "analytes": [f.analyte_key for f in critical],
            "cites": cite(uc),
        }

    factor_status: dict[str, dict] = {}
    for f in flagged:
        entry = factor_status.setdefault(f.factor, {"factor": f.factor, "label": FACTORS[f.factor].get(lang, FACTORS[f.factor]["en"]),
                                                    "status": "ok", "analytes": []})
        entry["analytes"].append(f.analyte_key)
        if f.severity >= 1:
            entry["status"] = "attention"
    context = retrieve.linked("lancet_factors", ("body",), lang)
    cite(context)

    return {
        "lang": lang, "mode": "grounded-template", "headline": headline, "overview": overview,
        "items": items, "actions": actions[:6], "questions": questions, "urgent": urgent,
        "factors": sorted(factor_status.values(), key=lambda x: x["status"] != "attention"),
        "needs_review": [f.analyte_key for f in review],
        "trends": trends, "citations": citations, "context_cites": [c.chunk_id for c in context],
        "disclaimer": t(lang, "disclaimer"), "_chunk_map": chunk_map,
    }


# --------------------------------------------------------------------------- llm mode
SYSTEM_PROMPT = """You are NeuroLife's report explainer. You write for patients and families.
Rules you must follow:
- Use ONLY facts found in the numbered CONTEXT chunks. If something is not in the context, leave it out.
- Every sentence must list the chunk ids it relies on in "cites" (e.g. ["C3"]).
- Never state a diagnosis. Never say a value is high, low or critical unless the VALUES list says so.
- Do not invent numbers. Only use numbers from VALUES or CONTEXT.
- Plain words, short sentences, calm and supportive tone. No fear-based language about dementia.
- Write in the requested language: en = English, ms = Bahasa Melayu, ur = Urdu.
Return JSON only, with this shape:
{"items":[{"analyte_key":"...","explanation":[{"text":"...","cites":["C1"]}],"brain":[{"text":"...","cites":["C2"]}]}],
 "actions":[{"text":"...","cites":["C4"],"analyte_key":"..."}]}
Write 1-3 explanation sentences and at most 1 brain sentence per flagged analyte. Give at most 5 actions."""


def _llm_chat(messages: list[dict]) -> str:
    body = json.dumps({"model": settings.llm_model, "messages": messages, "temperature": 0.1,
                       "response_format": {"type": "json_object"}}).encode()
    req = urllib.request.Request(settings.llm_base_url.rstrip("/") + "/chat/completions", data=body,
                                 headers={"Content-Type": "application/json",
                                          "Authorization": f"Bearer {settings.llm_api_key or 'none'}"})
    with urllib.request.urlopen(req, timeout=settings.llm_timeout) as resp:
        data = json.loads(resp.read())
    return data["choices"][0]["message"]["content"]


def compose_llm(flagged: list[FlaggedValue], trends: list[dict], lang: str, collected_on: date | None) -> dict:
    base = compose_template(flagged, trends, lang, collected_on)   # code-owned parts + safety net
    attention = [f for f in flagged if f.severity >= 1]
    if not attention:
        return base

    context: list[retrieve.Chunk] = []
    for f in attention:
        context += retrieve.linked(f.kb_id, ("about", _section_for(f.status), "brain", "actions"), lang)
    context += retrieve.search(" ".join(f.name for f in attention) + " brain health risk", lang=lang, k=3)
    uniq: dict[str, retrieve.Chunk] = {c.chunk_id: c for c in context}
    numbered = {f"C{i+1}": c for i, c in enumerate(uniq.values())}

    values = [{"analyte_key": f.analyte_key, "name": f.name, "value": f.value, "unit": f.unit,
               "range": _range_text(f), "status": f.status} for f in attention]
    user = json.dumps({"language": lang, "VALUES": values, "TRENDS": trends,
                       "CONTEXT": {k: f"[{c.title} / {c.section}] {c.text}" for k, c in numbered.items()}},
                      ensure_ascii=False)
    try:
        raw = _llm_chat([{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user}])
        out = json.loads(raw)
    except Exception as exc:  # network, quota, invalid JSON -> safe fallback
        log.warning("LLM failed, using grounded template: %s", exc)
        base["mode_note"] = "llm-unavailable"
        return base

    def remap(sentences):
        res = []
        for s in sentences or []:
            cites = [numbered[c].chunk_id for c in s.get("cites", []) if c in numbered]
            res.append({**s, "cites": cites})
        return res

    chunk_map = {c.chunk_id: c for c in numbered.values()}
    allowed = allowed_numbers(flagged, trends, collected_on)
    removed: list[dict] = []
    items_by_key = {it["analyte_key"]: it for it in base["items"]}
    for it in out.get("items", []):
        key = it.get("analyte_key")
        if key not in items_by_key:
            continue
        expl = verify.filter_sentences(remap(it.get("explanation")), chunk_map, allowed, removed)
        brain = verify.filter_sentences(remap(it.get("brain")), chunk_map, allowed, removed)
        if expl:   # keep the code-written value + trend sentences, replace KB copy with LLM prose
            code_part = [s for s in items_by_key[key]["explanation"] if s["cites"] == ["report"]]
            items_by_key[key]["explanation"] = code_part + expl
        if brain:
            items_by_key[key]["brain"] = brain
    actions = verify.filter_sentences(remap(out.get("actions")), chunk_map, allowed, removed)
    if actions:
        base["actions"] = actions[:5]
    for c in chunk_map.values():
        base["citations"][c.chunk_id] = _cite_entry(c)
        base["_chunk_map"][c.chunk_id] = c
    base["mode"] = "llm"
    base["verification"] = {"removed": removed}
    return base


def allowed_numbers(flagged: list[FlaggedValue], trends: list[dict], collected_on: date | None) -> set[float]:
    """Numbers a sentence may contain without a KB chunk backing them."""
    allowed = {round(x, 2) for f in flagged for x in (f.value, f.ref_low or 0, f.ref_high or 0)}
    for f in flagged:  # digits inside names/units: "B12", "T4", "1.73m²", "25-OH"
        allowed |= verify._nums(f.name + " " + f.unit + " " + f.unit_as_reported)
        allowed.add(round(f.value_as_reported, 2))
    allowed.add(float(len([f for f in flagged if f.needs_review])))
    for tr in trends:
        allowed |= {round(tr["previous"], 2), round(tr["current"], 2)}
        d = date.fromisoformat(tr["previous_date"])
        allowed |= {float(d.year), float(d.month), float(d.day)}
    if collected_on:
        allowed |= {float(collected_on.year), float(collected_on.month), float(collected_on.day)}
    allowed |= {float(len(flagged)), float(len([f for f in flagged if f.severity >= 1]))}
    return allowed


def compose(flagged: list[FlaggedValue], trends: list[dict], lang: str, collected_on: date | None) -> dict:
    result = (compose_llm if settings.llm_enabled else compose_template)(flagged, trends, lang, collected_on)
    # Final pass: verify everything (template output should pass 100%).
    chunk_map = result.pop("_chunk_map")
    allowed = allowed_numbers(flagged, trends, collected_on)
    removed = result.setdefault("verification", {}).setdefault("removed", [])
    result["overview"] = verify.filter_sentences(result["overview"], chunk_map, allowed, removed)
    for it in result["items"]:
        it["explanation"] = verify.filter_sentences(it["explanation"], chunk_map, allowed, removed)
        it["brain"] = verify.filter_sentences(it["brain"], chunk_map, allowed, removed)
    kept = sum(len(it["explanation"]) + len(it["brain"]) for it in result["items"]) + len(result["overview"])
    result["verification"]["kept"] = kept
    result["verification"]["removed_count"] = len(removed)
    return result
