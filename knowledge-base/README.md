# Knowledge base

Curated patient-education content that ReportLens is allowed to say. Nothing else.

- `analytes/<id>.json`: one document per lab test, with the sections `about`, `high`, `low`, `brain`, `actions` and `questions` in `en`, `ms` and `ur`.
- `general/<id>.json`: shared context (Lancet 2024 risk factors, WHO lifestyle guidance, urgent care, why ranges differ).

Every document lists its `sources`. Each section is retrieved as its own chunk (`<id>#<section>@<lang>`) and cited in the app.

## Review workflow (required before launch)
1. A medical advisor reads the English text against the cited source and sets `reviewed.status` to `"approved"` and `reviewed.date`.
2. A native-speaking clinician reviews `ms` and `ur`.
3. Source URLs were written offline: open and verify each one.
4. Text is paraphrased in plain language. Never paste copyrighted source text.

## Adding a test
1. Add an `Analyte(...)` entry in `services/api/app/pipeline/catalog.py` with its aliases, units, ranges and plausible bounds.
2. Add `analytes/<kb_id>.json` here.
3. Add it to `scripts/make_synthetic_reports.py` `TESTS`, regenerate, and run `make eval`.
