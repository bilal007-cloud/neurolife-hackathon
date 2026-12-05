"""Structured value extraction: text lines -> (test, value, unit, range, date).

Rule-based on purpose. It is deterministic, testable against labelled
reports (ml/evaluation/eval_extraction.py) and never invents a number.
An LLM extractor can be added later as a *second opinion*, but its output
must be reconciled against the text before it is trusted.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, asdict
from datetime import date, datetime

from .catalog import ALIAS_INDEX, Analyte

NUM = r"\d+(?:[.,]\d+)?"
FLAG_TOKENS = {"h", "l", "hh", "ll", "high", "low", "crit", "critical", "a", "abn", "abnormal", "*", "**", "!", "↑", "↓"}
SKIP_WORDS = ("ratio", "non-hdl", "non hdl", "vldl")

_ALIAS_PATTERNS = [
    (re.compile(r"^[\W\d_]{0,4}?" + re.escape(alias) + r"(?![a-z0-9])", re.IGNORECASE), analyte)
    for alias, analyte in ALIAS_INDEX
]

RANGE_BETWEEN = re.compile(rf"({NUM})\s*(?:-|–|—|to)\s*({NUM})")
RANGE_BELOW = re.compile(rf"(?:<=?|≤|less than|below|up to|upto)\s*({NUM})", re.IGNORECASE)
RANGE_ABOVE = re.compile(rf"(?:>=?|≥|more than|greater than|above|over)\s*({NUM})", re.IGNORECASE)
VALUE_RE = re.compile(rf"(?P<cmp><=?|>=?|≤|≥)?\s*(?P<val>{NUM})")

MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], start=1)}
DATE_LABELS = [
    "date of collection", "collection date", "collected on", "collected", "sample date",
    "specimen date", "sample collected", "report date", "reported on", "reported", "date",
]
DATE_PATTERNS = [
    (re.compile(r"(\d{4})-(\d{1,2})-(\d{1,2})"), "ymd"),
    (re.compile(r"(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})"), "dmy"),
    (re.compile(r"(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})"), "d_mon_y"),
    (re.compile(r"([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})"), "mon_d_y"),
]


@dataclass
class ExtractedValue:
    analyte_key: str
    raw_name: str
    value: float
    comparator: str | None
    unit_raw: str
    ref_low_raw: float | None
    ref_high_raw: float | None
    flag_raw: str | None
    line: str

    def to_dict(self) -> dict:
        return asdict(self)


def _num(s: str) -> float:
    return float(s.replace(",", "."))


def _match_analyte(line: str) -> tuple[Analyte, str, str] | None:
    lowered = line.lower()
    if any(w in lowered for w in SKIP_WORDS):
        return None
    for pattern, analyte in _ALIAS_PATTERNS:
        m = pattern.match(line)
        if m:
            return analyte, line[: m.end()].strip(" :-\t"), line[m.end():]
    return None


def _strip_name_qualifiers(rest: str) -> str:
    # drop "(Glycated Haemoglobin)", ", serum", ": " etc. that follow the name
    rest = re.sub(r"^\s*\([^)\d]*\)", "", rest)
    rest = re.sub(r"^\s*[,:\-–]?\s*(serum|plasma|blood|whole blood|calculated|direct)\b", "", rest, flags=re.I)
    rest = re.sub(r"^\s*\([^)\d]*\)", "", rest)
    return rest.lstrip(" :\t|-–")


def _looks_like_unit(tok: str) -> bool:
    t = tok.strip("|,;()[]")
    if not t or t.lower() in FLAG_TOKENS:
        return False
    if t == "%":
        return True
    if re.fullmatch(rf"[<>≤≥]=?{NUM}", t) or re.fullmatch(NUM, t):
        return False
    return bool(re.search(r"[A-Za-zµμ%]", t)) and len(t) <= 20


def parse_line(line: str) -> ExtractedValue | None:
    found = _match_analyte(line)
    if not found:
        return None
    analyte, raw_name, rest = found
    rest = _strip_name_qualifiers(rest)

    vm = VALUE_RE.search(rest)
    if not vm or vm.start() > 12:  # the result should come right after the name
        return None
    value = _num(vm.group("val"))
    comparator = vm.group("cmp")
    after = rest[vm.end():]

    flag = None
    unit = ""
    tokens = after.split()
    consumed = 0
    for tok in tokens[:3]:
        clean = tok.strip("|,;()[]")
        if clean.lower() in FLAG_TOKENS and flag is None:
            flag = clean
            consumed += 1
            continue
        if not unit and _looks_like_unit(clean):
            unit = clean
            consumed += 1
            continue
        break
    remainder = " ".join(tokens[consumed:])
    if not unit:  # layouts that print the range before the unit: "6.9  3.5-5.1  mmol/L  H"
        for tok in tokens[consumed:]:
            clean = tok.strip("|,;()[]")
            if _looks_like_unit(clean) and not re.search(r"(?i)^(to|less|than|up|upto|below|above|over|more|greater)$", clean):
                unit = clean
                break
    # trailing flag after the range, e.g. "3.5-5.1  H"
    tail = remainder.split()
    if flag is None and tail and tail[-1].strip("|,;()[]").lower() in FLAG_TOKENS:
        flag = tail[-1].strip("|,;()[]")

    ref_low = ref_high = None
    m = RANGE_BETWEEN.search(remainder)
    if m:
        ref_low, ref_high = _num(m.group(1)), _num(m.group(2))
    else:
        mb = RANGE_BELOW.search(remainder)
        ma = RANGE_ABOVE.search(remainder)
        if mb:
            ref_high = _num(mb.group(1))
        if ma:
            ref_low = _num(ma.group(1))

    return ExtractedValue(
        analyte_key=analyte.key,
        raw_name=raw_name,
        value=value,
        comparator=comparator,
        unit_raw=unit,
        ref_low_raw=ref_low,
        ref_high_raw=ref_high,
        flag_raw=flag,
        line=line.strip(),
    )


def _parse_date(s: str) -> date | None:
    for pattern, kind in DATE_PATTERNS:
        m = pattern.search(s)
        if not m:
            continue
        try:
            if kind == "ymd":
                return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
            if kind == "dmy":
                return date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
            if kind == "d_mon_y":
                mon = MONTHS.get(m.group(2)[:3].lower())
                if mon:
                    return date(int(m.group(3)), mon, int(m.group(1)))
            if kind == "mon_d_y":
                mon = MONTHS.get(m.group(1)[:3].lower())
                if mon:
                    return date(int(m.group(3)), mon, int(m.group(2)))
        except ValueError:
            continue
    return None


def find_collection_date(lines: list[str]) -> date | None:
    for label in DATE_LABELS:
        for line in lines:
            low = line.lower()
            idx = low.find(label)
            if idx == -1:
                continue
            # skip "date of birth"
            if "birth" in low or "dob" in low:
                continue
            d = _parse_date(line[idx + len(label):])
            if d:
                return d
    return None


def find_lab_name(lines: list[str]) -> str | None:
    keys = ("laborator", "diagnostic", "pathology", "clinic", "hospital", "medical centre",
            "medical center", "health centre", "lab ")
    for line in lines[:12]:
        if any(k in line.lower() for k in keys):
            return line.strip()[:80]
    return None


def extract_values(text: str) -> dict:
    lines = [ln for ln in (raw.strip() for raw in text.splitlines()) if ln]
    values: list[ExtractedValue] = []
    seen: set[str] = set()
    for line in lines:
        ev = parse_line(line)
        if ev and ev.analyte_key not in seen:
            values.append(ev)
            seen.add(ev.analyte_key)
    collected = find_collection_date(lines)
    return {
        "values": values,
        "collected_on": collected,
        "lab_name": find_lab_name(lines),
        "line_count": len(lines),
    }


if __name__ == "__main__":  # quick manual check
    import sys

    data = open(sys.argv[1], encoding="utf-8").read()
    out = extract_values(data)
    for v in out["values"]:
        print(v)
    print("collected:", out["collected_on"], "lab:", out["lab_name"], "at", datetime.now())
