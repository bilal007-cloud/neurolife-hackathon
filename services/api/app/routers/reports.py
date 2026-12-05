from __future__ import annotations

from typing import Optional

from collections import defaultdict

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import vault
from ..auth import current_user, resolve_token
from ..config import settings
from ..db import LabValue, Report, User, get_db
from ..pipeline import orchestrator, prepsheet, retrieve
from ..pipeline.catalog import BY_KEY, FACTORS

router = APIRouter(prefix="/v1", tags=["reports"])
MAX_BYTES = 15 * 1024 * 1024


def report_card(r: Report) -> dict:
    return {
        "id": r.id, "filename": r.filename, "status": r.status, "error": r.error,
        "lab_name": r.lab_name, "collected_on": r.collected_on.isoformat() if r.collected_on else None,
        "created_at": r.created_at.isoformat(), "has_critical": r.has_critical,
        "flagged_count": r.flagged_count, "value_count": r.value_count, "ingest_method": r.ingest_method,
        "has_file": bool(r.vault_path),
    }


def value_out(v: LabValue) -> dict:
    return {
        "analyte_key": v.analyte_key, "name": v.name, "raw_name": v.raw_name, "value": v.value, "unit": v.unit,
        "value_as_reported": v.value_as_reported, "unit_as_reported": v.unit_as_reported,
        "ref_low": v.ref_low, "ref_high": v.ref_high, "range_source": v.range_source,
        "status": v.status, "severity": v.severity, "deviation_pct": v.deviation_pct,
        "factor": v.factor, "line": v.line, "needs_review": v.needs_review,
        "review_reason": v.review_reason, "confirmed_by_user": v.confirmed_by_user,
    }


def _own(db: Session, user: User, report_id: str) -> Report:
    r = db.get(Report, report_id)
    if not r or r.user_id != user.id:
        raise HTTPException(404, "Report not found")
    return r


@router.get("/reports")
def list_reports(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.query(Report).filter(Report.user_id == user.id).all()
    rows.sort(key=lambda r: (r.collected_on or r.created_at.date(), r.created_at), reverse=True)
    return [report_card(r) for r in rows]


@router.post("/reports", status_code=202)
async def upload_report(background: BackgroundTasks, file: UploadFile = File(...), lang: str = Form("en"),
                        user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not user.consent_processing:
        raise HTTPException(403, "Please accept the data processing consent first.")
    from .account import usage_for
    use = usage_for(db, user)
    if use["remaining"] is not None and use["remaining"] <= 0:
        raise HTTPException(402, f"You've used your {use['limit']} free reports this month. "
                                 "They reset on the 1st.")
    data = await file.read()
    if not data:
        raise HTTPException(400, "The file is empty.")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File too large (max 15 MB).")
    if lang not in ("en", "ms", "ur"):
        lang = "en"
    report = Report(user_id=user.id, filename=file.filename or "report", content_type=file.content_type)
    db.add(report)
    db.flush()
    report.vault_path = vault.store(report.id, data)
    db.commit()
    background.add_task(orchestrator.process_report, report.id, data, lang)
    return report_card(report)


@router.get("/reports/{report_id}")
def get_report(report_id: str, lang: str = Query("en", pattern="^(en|ms|ur)$"),
               user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = _own(db, user, report_id)
    out = report_card(r)
    if r.status != "ready":
        return out
    values = sorted(r.values, key=lambda v: (-v.severity, v.name))
    out["values"] = [value_out(v) for v in values]
    out["summary"] = orchestrator.build_summary(db, r, lang)
    return out


class ConfirmIn(BaseModel):
    value: float = Field(gt=0, lt=100000, description="value exactly as printed on the report, in its printed unit")


@router.patch("/reports/{report_id}/values/{analyte_key}")
def confirm_value(report_id: str, analyte_key: str, body: ConfirmIn,
                  user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = _own(db, user, report_id)
    try:
        row = orchestrator.confirm_value(db, r, analyte_key, body.value)
    except KeyError:
        raise HTTPException(404, "Value not found on this report")
    return value_out(row)


@router.delete("/reports/{report_id}")
def delete_report(report_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = _own(db, user, report_id)
    vault.delete(r.vault_path)
    db.delete(r)
    db.commit()
    return {"deleted": True}


def _user_from(token: Optional[str], authorization: Optional[str], db: Session) -> User:
    """Token from the header (native app) or a query parameter (web app opens a new tab)."""
    raw = token or (authorization[7:].strip() if authorization and authorization.lower().startswith("bearer ") else None)
    user = resolve_token(db, raw)
    if not user:
        raise HTTPException(401, "Missing or invalid token")
    return user


@router.get("/reports/{report_id}/file")
def original_file(report_id: str, token: Optional[str] = Query(None),
                  authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    """The original upload, decrypted from the vault for its owner."""
    user = _user_from(token, authorization, db)
    r = _own(db, user, report_id)
    if not r.vault_path:
        raise HTTPException(404, "The original file is no longer stored.")
    try:
        data = vault.load(r.vault_path)
    except Exception:
        raise HTTPException(404, "The original file could not be read.")
    name = (r.filename or "report").replace('"', "")
    return Response(data, media_type=r.content_type or "application/octet-stream",
                    headers={"Content-Disposition": f'inline; filename="{name}"', "Cache-Control": "no-store"})


@router.get("/reports/{report_id}/prep-sheet", response_class=HTMLResponse)
def prep_sheet(report_id: str, lang: str = Query("en", pattern="^(en|ms|ur)$"),
               token: Optional[str] = Query(None, description="for opening in a browser tab"),
               authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    user = _user_from(token, authorization, db)
    r = _own(db, user, report_id)
    if r.status != "ready":
        raise HTTPException(409, "Report is still processing")
    summary = orchestrator.build_summary(db, r, lang)
    flagged = sorted((orchestrator._row_to_flagged(v) for v in r.values), key=lambda f: (-f.severity, f.name))
    return prepsheet.render(flagged, summary, lang, lab_name=r.lab_name, collected_on=r.collected_on,
                            person=user.display_name)


@router.get("/trends")
def trends(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Every analyte the user has, with its full time series across reports."""
    rows = (db.query(LabValue, Report).join(Report, Report.id == LabValue.report_id)
            .filter(LabValue.user_id == user.id, Report.status == "ready").all())
    series: dict[str, list] = defaultdict(list)
    meta: dict[str, LabValue] = {}
    for v, r in rows:
        when = (r.collected_on or r.created_at.date()).isoformat()
        series[v.analyte_key].append({"date": when, "value": v.value, "status": v.status,
                                      "severity": v.severity, "report_id": r.id})
        meta[v.analyte_key] = v
    out = []
    for key, pts in series.items():
        pts.sort(key=lambda p: p["date"])
        a = BY_KEY[key]
        latest = pts[-1]
        change = None
        if len(pts) > 1 and pts[-2]["value"]:
            change = round((latest["value"] - pts[-2]["value"]) / pts[-2]["value"] * 100, 1)
        out.append({"analyte_key": key, "name": a.name, "unit": meta[key].unit,
                    "ref_low": meta[key].ref_low, "ref_high": meta[key].ref_high, "factor": a.factor,
                    "factor_label": FACTORS[a.factor], "points": pts, "latest": latest, "change_pct": change})
    out.sort(key=lambda s: (-s["latest"]["severity"], -len(s["points"]), s["name"]))
    return out


class AskIn(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    lang: str = Field(default="en", pattern="^(en|ms|ur)$")


@router.post("/ask")
def ask(body: AskIn, user: User = Depends(current_user)):
    """Free-text question over the curated knowledge base (RAG).

    Without an LLM configured it returns the best matching reviewed passages.
    """
    chunks = retrieve.search(body.question, lang=body.lang, k=4)
    passages = [{"id": c.chunk_id, "title": c.title, "text": c.text, "source_name": c.source_name,
                 "source_url": c.source_url} for c in chunks]
    if not settings.llm_enabled or not chunks:
        return {"mode": "retrieval-only", "answer": None, "passages": passages}
    from ..pipeline.compose import _llm_chat
    from ..pipeline import verify
    numbered = {f"C{i+1}": c for i, c in enumerate(chunks)}
    prompt = ("Answer the QUESTION in 2-4 short sentences using ONLY the CONTEXT. Language: " + body.lang +
              ". If the context does not answer it, say you don't know and suggest asking a doctor. "
              'Return JSON {"sentences":[{"text":"...","cites":["C1"]}]}.')
    import json
    try:
        raw = _llm_chat([{"role": "system", "content": prompt},
                         {"role": "user", "content": json.dumps({"QUESTION": body.question,
                          "CONTEXT": {k: c.text for k, c in numbered.items()}}, ensure_ascii=False)}])
        sentences = json.loads(raw).get("sentences", [])
    except Exception:
        return {"mode": "retrieval-only", "answer": None, "passages": passages}
    for s in sentences:
        s["cites"] = [numbered[c].chunk_id for c in s.get("cites", []) if c in numbered]
    removed: list = []
    kept = verify.filter_sentences(sentences, {c.chunk_id: c for c in chunks}, set(), removed)
    return {"mode": "llm", "answer": kept, "removed": removed, "passages": passages}
