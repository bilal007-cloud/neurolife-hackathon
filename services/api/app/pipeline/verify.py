"""Sentence-level grounding check.

A sentence survives only if:
1. it cites at least one retrieved chunk (or the report itself, for code-written
   value sentences),
2. every number in it appears in the report values or in a cited chunk, and
3. enough of its content words appear in the cited chunks (lexical support).

This is a cheap, transparent first line of defence. Add an NLI / LLM-judge
faithfulness check on top in the evaluation harness (see ml/evaluation).
"""
from __future__ import annotations

import re

from .retrieve import Chunk, _tokens

NUM_RE = re.compile(r"\d+(?:[.,]\d+)?")
MIN_SUPPORT = 0.30


def _nums(text: str) -> set[float]:
    out = set()
    for m in NUM_RE.finditer(text):
        try:
            out.add(round(float(m.group(0).replace(",", ".")), 2))
        except ValueError:
            pass
    return out


def support_score(text: str, chunks: list[Chunk]) -> float:
    words = {w for w in _tokens(text) if len(w) > 3 and not w.isdigit()}
    if not words:
        return 1.0
    pool: set[str] = set()
    for c in chunks:
        pool.update(_tokens(c.title + " " + c.text))
    # allow prefix matches so "raised" ~ "raise", "levels" ~ "level"
    hits = sum(1 for w in words if w in pool or any(p.startswith(w[:5]) for p in pool if len(p) > 4))
    return hits / len(words)


def check(sentence: dict, chunk_map: dict[str, Chunk], allowed_numbers: set[float]) -> tuple[bool, str]:
    text = sentence.get("text", "").strip()
    cites = [c for c in sentence.get("cites", []) if c == "report" or c in chunk_map]
    if not text:
        return False, "empty"
    if not cites:
        return False, "no valid citation"
    cited = [chunk_map[c] for c in cites if c in chunk_map]
    chunk_numbers: set[float] = set()
    for c in cited:
        chunk_numbers |= _nums(c.text)
    for n in _nums(text):
        if n not in allowed_numbers and n not in chunk_numbers:
            return False, f"unsupported number {n}"
    if cited and "report" not in cites:
        score = support_score(text, cited)
        if score < MIN_SUPPORT:
            return False, f"low support {score:.2f}"
    return True, "ok"


def filter_sentences(sentences: list[dict], chunk_map: dict[str, Chunk], allowed_numbers: set[float],
                     log: list[dict]) -> list[dict]:
    kept = []
    for s in sentences:
        ok, reason = check(s, chunk_map, allowed_numbers)
        if ok:
            kept.append(s)
        else:
            log.append({"text": s.get("text", ""), "reason": reason})
    return kept
