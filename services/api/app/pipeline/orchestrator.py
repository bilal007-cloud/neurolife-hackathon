"""ReportLens pipeline: Upload -> OCR/parse -> extract -> flag -> retrieve -> compose -> verify.

Runs as a FastAPI background task in the prototype. Move `process_report` to a
Redis + arq worker when uploads get heavy; the function signature stays the same.
"""
from __future__ import annotations

import logging
from datetime import date

from sqlalchemy.orm import Session

from ..db import LabValue, Report, SessionLocal, Summary
from . import compose, extract, flags, ingest

log = logging.getLogger(__name__)
PIPELINE_VERSION = "p0-1"


def _row_to_flagged(v: LabValue) -> flags.FlaggedValue:
    return flags.FlaggedValue(
        analyte_key=v.analyte_key, name=v.name, raw_name=v.raw_name, value=v.value, unit=v.unit,
        value_as_reported=v.value_as_reported, unit_as_reported=v.unit_as_reported,
        ref_low=v.ref_low, ref_high=v.ref_high, range_source=v.range_source, status=v.status,
        severity=v.severity, deviation_pct=v.deviation_pct, factor=v.factor, kb_id=v.kb_id, line=v.line,
        needs_review=v.needs_review, review_reason=v.review_reason,
    )


def previous_values(db: Session, report: Report) -> dict[str, tuple[float, date]]:
    """Most recent earlier value of each analyte for this user (for trend sentences)."""
    q = (db.query(LabValue, Report)
         .join(Report, Report.id == LabValue.report_id)
         .filter(LabValue.user_id == report.user_id, Report.id != report.id, Report.status == "ready"))
    out: dict[str, tuple[float, date]] = {}
    for v, r in q.all():
        when = r.collected_on or r.created_at.date()
        mine = report.collected_on or report.created_at.date()
        if when >= mine:
            continue
        if v.analyte_key not in out or when > out[v.analyte_key][1]:
            out[v.analyte_key] = (v.value, when)
    return out


def build_summary(db: Session, report: Report, lang: str) -> dict:
    cached = db.query(Summary).filter_by(report_id=report.id, lang=lang).first()
    if cached:
        return cached.body
    flagged = [_row_to_flagged(v) for v in report.values]
    flagged.sort(key=lambda f: (-f.severity, f.name))
    trends = compose.compute_trends(flagged, previous_values(db, report))
    body = compose.compose(flagged, trends, lang, report.collected_on)
    db.add(Summary(report_id=report.id, lang=lang, mode=body["mode"], body=body))
    db.commit()
    return body


def invalidate_summaries(db: Session, report: Report) -> None:
    """Drop cached summaries for this report and any later report (their trends depend on it)."""
    ids = [report.id]
    if report.collected_on:
        ids += [r.id for r in db.query(Report.id).filter(Report.user_id == report.user_id, Report.id != report.id,
                                                          Report.collected_on > report.collected_on).all()]
    db.query(Summary).filter(Summary.report_id.in_(ids)).delete(synchronize_session=False)


def refresh_counts(report: Report) -> None:
    report.value_count = len(report.values)
    report.flagged_count = sum(1 for v in report.values if v.severity >= 1)
    report.has_critical = any(v.severity >= 3 for v in report.values)


def confirm_value(db: Session, report: Report, analyte_key: str, value: float) -> LabValue:
    """User checked a value against their paper report: re-classify it without OCR doubt."""
    row = next((v for v in report.values if v.analyte_key == analyte_key), None)
    if row is None:
        raise KeyError(analyte_key)
    ev = extract.parse_line(row.line)
    if ev is None:
        raise KeyError(analyte_key)
    ev.value = value
    f = flags.classify(ev, ocr=False)
    for k, v in f.to_dict().items():
        setattr(row, k, v)
    row.confirmed_by_user = True
    refresh_counts(report)
    invalidate_summaries(db, report)
    db.commit()
    return row


def run_pipeline(db: Session, report: Report, data: bytes, lang: str) -> None:
    text, method = ingest.extract_text(data, report.filename, report.content_type)
    parsed = extract.extract_values(text)
    flagged = flags.classify_all(parsed["values"], ocr=(method == "ocr"))
    if not flagged:
        raise ingest.IngestError(
            "We couldn't find any lab values we recognise in this file. Try a clearer photo, or a PDF from your lab.")

    report.ingest_method = method
    report.collected_on = parsed["collected_on"]
    report.lab_name = parsed["lab_name"]
    report.value_count = len(flagged)
    report.flagged_count = sum(1 for f in flagged if f.severity >= 1)
    report.has_critical = flags.has_critical(flagged)
    report.pipeline_version = PIPELINE_VERSION
    for f in flagged:
        d = f.to_dict()
        db.add(LabValue(report_id=report.id, user_id=report.user_id, collected_on=report.collected_on, **d))
    db.flush()
    db.refresh(report)
    invalidate_summaries(db, report)
    build_summary(db, report, lang)
    report.status = "ready"
    db.commit()


def process_report(report_id: str, data: bytes, lang: str) -> None:
    db = SessionLocal()
    try:
        report = db.get(Report, report_id)
        if report is None:
            return
        try:
            run_pipeline(db, report, data, lang)
        except Exception as exc:  # surface a friendly error to the app
            db.rollback()
            report = db.get(Report, report_id)
            report.status = "failed"
            report.error = str(exc) if isinstance(exc, ingest.IngestError) else "Something went wrong reading this report."
            log.exception("pipeline failed for %s", report_id)
            db.commit()
    finally:
        db.close()
