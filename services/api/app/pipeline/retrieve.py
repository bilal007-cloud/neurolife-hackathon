"""Knowledge-base loading and retrieval.

Two retrieval paths:
* Linked retrieval: each extracted analyte points to its own KB document
  (catalog.kb_id), so the explanation for "HbA1c high" always comes from the
  HbA1c document, never from a lookalike chunk. This is deterministic.
* Search retrieval: BM25 (+ optional dense embeddings fused with reciprocal
  rank fusion) for free-text questions and general context.

Set EMBEDDINGS_MODEL=BAAI/bge-m3 (and pip install sentence-transformers) to turn on
the dense half of the hybrid search. BM25 alone works offline with no downloads.
"""
from __future__ import annotations

import json
import math
import os
import re
from collections import Counter
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from ..config import settings

SECTIONS = ("about", "high", "low", "brain", "actions", "questions", "body")
TOKEN_RE = re.compile(r"[\w؀-ۿ]+", re.UNICODE)
STOP = set("""a an the and or of to in is are be for on with your you it this that as by can may
from at not if have has was were more most often its their they which such any some""".split())


@dataclass(frozen=True)
class Chunk:
    chunk_id: str      # e.g. "hba1c#brain@en"
    doc_id: str
    section: str
    lang: str
    title: str
    text: str
    source_name: str
    source_url: str


def _tokens(text: str) -> list[str]:
    return [t for t in (m.group(0).lower() for m in TOKEN_RE.finditer(text)) if t not in STOP]


@lru_cache(maxsize=1)
def load_kb() -> tuple[dict[str, dict], list[Chunk]]:
    root = Path(settings.kb_dir)
    docs: dict[str, dict] = {}
    chunks: list[Chunk] = []
    for path in sorted(root.glob("*/*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        docs[doc["id"]] = doc
        src = doc["sources"][0]
        for lang, body in doc["text"].items():
            for section in SECTIONS:
                if section not in body:
                    continue
                val = body[section]
                text = " ".join(val) if isinstance(val, list) else val
                chunks.append(Chunk(
                    chunk_id=f"{doc['id']}#{section}@{lang}", doc_id=doc["id"], section=section,
                    lang=lang, title=doc["title"], text=text,
                    source_name=src["name"], source_url=src["url"],
                ))
    return docs, chunks


class BM25:
    def __init__(self, chunks: list[Chunk], k1: float = 1.4, b: float = 0.75):
        self.chunks = chunks
        self.k1, self.b = k1, b
        self.docs = [Counter(_tokens(c.title + " " + c.text)) for c in chunks]
        self.lens = [sum(d.values()) for d in self.docs]
        self.avg = sum(self.lens) / max(len(self.lens), 1)
        df: Counter = Counter()
        for d in self.docs:
            df.update(d.keys())
        n = len(self.docs)
        self.idf = {t: math.log(1 + (n - f + 0.5) / (f + 0.5)) for t, f in df.items()}

    def search(self, query: str, k: int = 5) -> list[tuple[Chunk, float]]:
        q = _tokens(query)
        scores = []
        for i, d in enumerate(self.docs):
            s = 0.0
            for t in q:
                if t not in d:
                    continue
                tf = d[t]
                s += self.idf.get(t, 0) * tf * (self.k1 + 1) / (
                    tf + self.k1 * (1 - self.b + self.b * self.lens[i] / self.avg))
            if s > 0:
                scores.append((i, s))
        scores.sort(key=lambda x: -x[1])
        return [(self.chunks[i], s) for i, s in scores[:k]]


@lru_cache(maxsize=4)
def _bm25(lang: str) -> BM25:
    _, chunks = load_kb()
    return BM25([c for c in chunks if c.lang == lang])


@lru_cache(maxsize=1)
def _dense():
    model_name = os.getenv("EMBEDDINGS_MODEL")
    if not model_name:
        return None
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError:
        return None
    model = SentenceTransformer(model_name)
    _, chunks = load_kb()
    vecs = model.encode([c.title + ". " + c.text for c in chunks], normalize_embeddings=True)
    return model, chunks, vecs


def search(query: str, lang: str = "en", k: int = 5) -> list[Chunk]:
    """Hybrid search: BM25 always; dense embeddings fused with RRF when configured."""
    bm = [c for c, _ in _bm25(lang).search(query, k=k * 3)]
    dense = _dense()
    if dense is None:
        return bm[:k]
    model, chunks, vecs = dense
    qv = model.encode([query], normalize_embeddings=True)[0]
    sims = sorted(((float(v @ qv), c) for v, c in zip(vecs, chunks) if c.lang == lang),
                  key=lambda x: -x[0])[: k * 3]
    ranks: dict[str, float] = {}
    lookup: dict[str, Chunk] = {}
    for lst in (bm, [c for _, c in sims]):
        for r, c in enumerate(lst):
            ranks[c.chunk_id] = ranks.get(c.chunk_id, 0) + 1 / (60 + r)
            lookup[c.chunk_id] = c
    return [lookup[cid] for cid, _ in sorted(ranks.items(), key=lambda x: -x[1])[:k]]


def linked(doc_id: str, sections: tuple[str, ...], lang: str) -> list[Chunk]:
    """Exact chunks for a KB document, falling back to English if a translation is missing."""
    _, chunks = load_kb()
    out = []
    for section in sections:
        hit = next((c for c in chunks if c.doc_id == doc_id and c.section == section and c.lang == lang), None)
        if hit is None:
            hit = next((c for c in chunks if c.doc_id == doc_id and c.section == section and c.lang == "en"), None)
        if hit:
            out.append(hit)
    return out


def get_section(doc_id: str, section: str, lang: str):
    docs, _ = load_kb()
    doc = docs.get(doc_id)
    if not doc:
        return None
    body = doc["text"].get(lang) or doc["text"]["en"]
    return body.get(section, doc["text"]["en"].get(section))
