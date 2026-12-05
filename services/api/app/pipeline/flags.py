"""Compare values against ranges and safety rules — in code, never in the LLM."""
from __future__ import annotations

import re
from dataclasses import dataclass, asdict

from .catalog import BY_KEY, to_canonical
from .extract import ExtractedValue


@dataclass
class FlaggedValue:
    analyte_key: str
    name: str
    raw_name: str
    value: float                 # canonical unit
    unit: str                    # canonical unit
    value_as_reported: float
    unit_as_reported: str
    ref_low: float | None        # canonical unit
    ref_high: float | None
    range_source: str            # "report" | "default" | "none"
    status: str                  # "normal" | "low" | "high" | "critical_low" | "critical_high" | "unknown"
    severity: int                # 0 normal, 1 mild, 2 marked, 3 critical
    deviation_pct: float | None  # how far outside the range, % of range bound
    factor: str
    kb_id: str
    line: str
    needs_review: bool = False   # value may be misread (OCR); never shown as high/low/critical until confirmed
    review_reason: str | None = None

    def to_dict(self) -> dict:
        return asdict(self)


def _round(analyte_key: str, v: float | None) -> float | None:
    if v is None:
        return None
    return round(v, BY_KEY[analyte_key].decimals)


def _misread_reason(ev: ExtractedValue, value: float, unit_ok: bool, ocr: bool) -> str | None:
    a = BY_KEY[ev.analyte_key]
    if unit_ok and not (a.plausible[0] <= value <= a.plausible[1]):
        return "implausible"
    if ocr and ev.ref_high_raw is not None and "." not in _num_text(ev) and ev.value >= 10:
        # OCR often drops decimal points: "4.5" -> "45". If the printed range uses decimals and
        # value/10 sits near that range, ask the user to confirm instead of raising an alarm.
        lo = ev.ref_low_raw if ev.ref_low_raw is not None else ev.ref_high_raw / 3
        num = _num_text(ev)
        tail = ev.line[ev.line.find(num) + len(num):] if num else ev.line
        rng_has_decimals = bool(re.search(r"\d\.\d", re.sub(r"1\.73", "", tail)))
        if rng_has_decimals and lo / 3 <= ev.value / 10 <= ev.ref_high_raw * 1.5 and ev.value > ev.ref_high_raw * 2:
            return "possible_missing_decimal"
    return None


def _num_text(ev: ExtractedValue) -> str:
    rest = ev.line[len(ev.raw_name):] if ev.line.lower().startswith(ev.raw_name.lower()) else ev.line
    m = re.search(r"\d+(?:[.,]\d+)?", rest)
    return m.group(0) if m else ""


def classify(ev: ExtractedValue, ocr: bool = False) -> FlaggedValue:
    a = BY_KEY[ev.analyte_key]
    value, unit_ok = to_canonical(a, ev.value, ev.unit_raw)

    # Ranges: the lab's own printed range wins (converted to canonical units).
    if ev.ref_low_raw is not None or ev.ref_high_raw is not None:
        lo = to_canonical(a, ev.ref_low_raw, ev.unit_raw)[0] if ev.ref_low_raw is not None else None
        hi = to_canonical(a, ev.ref_high_raw, ev.unit_raw)[0] if ev.ref_high_raw is not None else None
        range_source = "report"
    elif unit_ok:
        lo, hi = a.low, a.high
        range_source = "default"
    else:
        lo = hi = None
        range_source = "none"

    status, severity, deviation = "unknown", 0, None
    if unit_ok or range_source == "report":
        status, severity = "normal", 0
        if hi is not None and value > hi:
            status = "high"
            deviation = (value - hi) / hi * 100 if hi else None
        elif lo is not None and value < lo:
            status = "low"
            deviation = (lo - value) / lo * 100 if lo else None
        if status in ("high", "low"):
            severity = 2 if (deviation or 0) >= 25 else 1

    # Critical rules use canonical units only, and only when the unit is trusted.
    if unit_ok:
        if a.critical_high is not None and value >= a.critical_high:
            status, severity = "critical_high", 3
        elif a.critical_low is not None and value <= a.critical_low:
            status, severity = "critical_low", 3

    review = _misread_reason(ev, value, unit_ok, ocr)
    if review:
        status, severity, deviation = "unverified", 0, None

    return FlaggedValue(
        needs_review=review is not None,
        review_reason=review,
        analyte_key=a.key,
        name=a.name,
        raw_name=ev.raw_name,
        value=_round(a.key, value),
        unit=a.unit if unit_ok else ev.unit_raw,
        value_as_reported=ev.value,
        unit_as_reported=ev.unit_raw,
        ref_low=_round(a.key, lo),
        ref_high=_round(a.key, hi),
        range_source=range_source,
        status=status,
        severity=severity,
        deviation_pct=round(deviation, 1) if deviation is not None else None,
        factor=a.factor,
        kb_id=a.kb_id,
        line=ev.line,
    )


def classify_all(values: list[ExtractedValue], ocr: bool = False) -> list[FlaggedValue]:
    out = [classify(v, ocr) for v in values]
    out.sort(key=lambda f: (-f.severity, f.name))
    return out


def has_critical(flagged: list[FlaggedValue]) -> bool:
    return any(f.severity >= 3 for f in flagged)
