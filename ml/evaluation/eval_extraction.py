"""Phase 0 evaluation harness.

Measures the two things that matter most for ReportLens safety:
1. Extraction accuracy: did we read the right test, value, unit, range and date?
   A wrong number is the dangerous failure, so value accuracy is gated hard.
2. Grounding: how many generated sentences fail verification (proxy for
   hallucination rate; the roadmap target is under 2%).

Usage (from repo root):
  python ml/evaluation/eval_extraction.py            # digital PDFs
  python ml/evaluation/eval_extraction.py --ocr      # render to images first, exercise OCR
  python ml/evaluation/eval_extraction.py --json out.json

Exit code 1 if any gate fails, so CI can block a regression.
"""
from __future__ import annotations

import argparse
import io
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "services" / "api"))

from app.pipeline import compose, extract, flags, ingest  # noqa: E402
from app.pipeline.catalog import normalize_unit  # noqa: E402

LABELS = ROOT / "ml" / "evaluation" / "labels"
REPORT_DIRS = [ROOT / "data" / "synthetic_reports" / d for d in ("eval", "persona", "samples")]
# value errors that the misread guard caught (status "unverified", user asked to confirm) are
# safe; "silent" errors are wrong numbers shown as if they were right, and must stay near zero.
GATES = {"analyte_recall": 0.98, "analyte_precision": 0.98, "date_accuracy": 0.95,
         "silent_value_error_rate_max": 0.005, "unsupported_sentence_rate_max": 0.02}


def find_file(name: str) -> Path | None:
    for d in REPORT_DIRS:
        if (d / name).exists():
            return d / name
    return None


def as_image(pdf: Path) -> bytes:
    import pypdfium2 as pdfium
    img = pdfium.PdfDocument(str(pdf))[0].render(scale=2.2).to_pil()
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ocr", action="store_true")
    ap.add_argument("--json")
    args = ap.parse_args()

    tp = fp = fn = value_ok = unit_ok = range_ok = date_ok = n_reports = 0
    caught = silent = false_review = 0
    sentences = unsupported = 0
    errors: list[str] = []
    for label_path in sorted(LABELS.glob("*.json")):
        label = json.loads(label_path.read_text())
        f = find_file(label["file"])
        if f is None:
            continue
        n_reports += 1
        data = as_image(f) if args.ocr else f.read_bytes()
        text, _ = ingest.extract_text(data, f.name if not args.ocr else "x.png", None)
        out = extract.extract_values(text)
        got = {v.analyte_key: v for v in out["values"]}
        want = {v["analyte_key"]: v for v in label["values"]}
        for k, w in want.items():
            if k not in got:
                fn += 1
                errors.append(f"{f.name}: missed {k}")
                continue
            tp += 1
            g = got[k]
            review = flags.classify(g, ocr=args.ocr).needs_review
            if abs(g.value - w["value"]) < 1e-6:
                value_ok += 1
                false_review += int(review)
            elif review:
                caught += 1
                errors.append(f"{f.name}: {k} value {g.value} != {w['value']} (caught, user asked to confirm)")
            else:
                silent += 1
                errors.append(f"{f.name}: {k} value {g.value} != {w['value']} (SILENT)")
            unit_ok += int(normalize_unit(g.unit_raw) == normalize_unit(w["unit"]))
            lo_hi = [float(x) for x in w["range"].replace("<", "").replace(">", "").split(" - ")]
            got_rng = [x for x in (g.ref_low_raw, g.ref_high_raw) if x is not None]
            range_ok += int(sorted(got_rng) == sorted(lo_hi))
        for k in got:
            if k not in want:
                fp += 1
                errors.append(f"{f.name}: extra {k}")
        if str(out["collected_on"]) == label["collected_on"]:
            date_ok += 1
        else:
            errors.append(f"{f.name}: date {out['collected_on']} != {label['collected_on']}")

        # grounding check on the generated summary (all three languages)
        fl = flags.classify_all(out["values"], ocr=args.ocr)
        for lang in ("en", "ms", "ur"):
            s = compose.compose(fl, [], lang, out["collected_on"])
            kept = s["verification"]["kept"]
            removed = s["verification"]["removed_count"]
            sentences += kept + removed
            unsupported += removed

    metrics = {
        "reports": n_reports,
        "analyte_recall": tp / max(tp + fn, 1),
        "analyte_precision": tp / max(tp + fp, 1),
        "value_accuracy": value_ok / max(tp, 1),
        "misreads_caught": caught,
        "silent_value_error_rate": silent / max(tp, 1),
        "false_review_rate": false_review / max(tp, 1),
        "unit_accuracy": unit_ok / max(tp, 1),
        "range_accuracy": range_ok / max(tp, 1),
        "date_accuracy": date_ok / max(n_reports, 1),
        "unsupported_sentence_rate": unsupported / max(sentences, 1),
        "sentences_checked": sentences,
        "mode": "ocr" if args.ocr else "pdf-text",
    }
    failed = [k for k, v in GATES.items()
              if (k.endswith("_max") and metrics[k[:-4]] > v) or (not k.endswith("_max") and metrics[k] < v)]
    print(json.dumps(metrics, indent=2))
    if errors:
        print(f"\n{len(errors)} issues (first 15):")
        for e in errors[:15]:
            print("  -", e)
    print("\nGATES:", "PASS" if not failed else "FAIL " + ", ".join(failed))
    if args.json:
        Path(args.json).write_text(json.dumps({"metrics": metrics, "errors": errors, "failed": failed}, indent=2))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
