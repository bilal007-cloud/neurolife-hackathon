# Phase 0 (ReportLens): the AI / model work

**Owner:** Bilal (AI & hardware). **Goal:** a stranger uploads a lab report and gets a trustworthy, cited explanation.

## The short answer

You don't train a model in Phase 0. ReportLens is a pipeline, and most of its "intelligence" is deterministic code that you can test:

```
Upload → OCR/parse → extract values → compare ranges (code) → safety rules (code)
       → retrieve knowledge (BM25 ± embeddings) → write explanation (template or LLM)
       → verify every sentence → summary + Doctor Visit Prep Sheet
```

The LLM is optional and comes last. It only rewrites text that the retrieval step already found. It never reads, compares or decides numbers. That design is what lets you hit the roadmap's KPI of a hallucination rate under 2%.

## What is already built (in this repo)

| Stage | File | Status |
|---|---|---|
| PDF text / OCR | `services/api/app/pipeline/ingest.py` | pdfplumber for digital PDFs, Tesseract for photos and scans |
| Value extraction | `pipeline/extract.py` | Rule-based: 18 analytes, about 120 aliases, flags, 3 range styles, 4 date formats |
| Units + ranges | `pipeline/catalog.py`, `pipeline/flags.py` | SI ↔ conventional units; the lab's printed range wins over defaults |
| Safety | `flags.py` | Critical thresholds trigger an urgent banner; plausibility and OCR-decimal guards ask the user to confirm a value instead of raising a false alarm |
| Knowledge base | `knowledge-base/` | 22 documents in EN/BM/UR, each citing a source |
| Retrieval | `pipeline/retrieve.py` | Linked retrieval (each analyte → its own document) plus BM25; dense embeddings optional |
| Generation | `pipeline/compose.py` | `grounded-template` (offline, the default) or `llm` (any OpenAI-compatible API) |
| Verification | `pipeline/verify.py` | Drops any sentence without a citation, with a number not found in the report or source, or with low lexical support |
| Evaluation | `ml/evaluation/eval_extraction.py` | Field-level extraction metrics, silent-error rate and unsupported-sentence rate, with CI gates |

Current results on 35 synthetic reports: 100% extraction on digital PDFs. Through OCR, 6 decimal-point misreads, all of them caught and sent to the user to confirm, so 0 silent errors. 0% unsupported sentences.

## Your to-do list, in order

### 1. Real report formats (weeks 1–2), the biggest risk
Synthetic reports are too clean. Collect 50–100 reports in the formats your users will upload: the main private labs and government hospitals in Malaysia and Pakistan, photographed on cheap phones as well as digital PDFs.
- **Never commit real patient data.** Re-type the layouts with fake values, or redact everything and get consent.
- Label each one in the same JSON format as `ml/evaluation/labels/*.json`.
- Run `make eval` and `make eval-ocr`. Every miss becomes either a new alias or unit in `catalog.py` or a new layout rule in `extract.py`.
- Gates to hold: analyte recall ≥ 98%, **silent value error rate ≤ 0.5%**, date accuracy ≥ 95%.

### 2. Choose the OCR engine (week 2)
Benchmark three options on your photographed set with `eval-ocr`:
1. Tesseract (current, free, on-server).
2. PaddleOCR (free, better on photos; swap it in inside `_ocr_image_bytes`).
3. A managed document-AI service (best on tables, but costs money and sends data abroad).

Pick by the eval numbers and by PDPA. Option 3 needs explicit user consent and a data processing agreement first.

### 3. Grow and review the knowledge base (weeks 2–4)
- Extend from 18 analytes to about 40: full blood count parts, iron studies and ferritin, uric acid, liver panel, calcium, magnesium, urine albumin and others.
- Add Malaysian MOH Clinical Practice Guidelines and Pakistani guidance as sources, with version and date.
- A medical advisor reviews every JSON file and sets `reviewed.status` to `approved`, with a date. Check every URL (they were written offline and are unverified).
- A native-speaking clinician reviews the BM and Urdu text.
- Have the advisor review the critical thresholds and default ranges in `catalog.py`. Add age- and sex-specific ranges; the "Age/Sex" line is already on most reports, so extract it.

### 4. Decide on the LLM, or launch without one (week 3)
`grounded-template` mode is already readable and has zero hallucination by construction. **You can launch Phase 0 with no LLM at all.** Add one when you want more natural prose:
- Set `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` in `services/api/.env`. Any OpenAI-compatible endpoint works.
- For privacy and no data transfer, run a local Ollama model such as `qwen2.5:7b-instruct`. A cloud API is fine once a data processing agreement is signed.
- Compare models on the eval set by **unsupported_sentence_rate** (must stay under 2%), cost per report, and whether the BM and Urdu output is good.
- Use a small model to rewrite. Don't fine-tune.

### 5. Retrieval upgrade (only when needed)
BM25 is enough while each analyte maps to its own document. Turn on dense retrieval (`EMBEDDINGS_MODEL=BAAI/bge-m3`, which is multilingual) and add a reranker when either:
- the knowledge base grows past a few hundred chunks, or
- the "Ask" feature gets real free-text questions in BM or Urdu.

Then move the vectors to Postgres + pgvector.

### 6. The 200-report evaluation set (week 4 → launch gate)
The roadmap's KPI needs a test set of 200 anonymized reports that your medical advisor reviews. For each report, track:
- extraction (automatic, from `eval_extraction.py`),
- faithfulness (automatic verification, plus an LLM-judge or Ragas pass when the LLM is on),
- readability (grade level),
- whether the advisor rates the summary "helpful". The target is 80% or more.

Run it in CI on every pull request (`.github/workflows/ci.yml` already runs the extraction gate).

## What not to do in Phase 0
- Don't train a "dementia risk" or diagnostic model. There is no outcome data yet, and it is a regulatory risk. That belongs to Phase 5.
- Don't let the LLM read raw report text and pull out numbers. Extraction stays rule-based and tested.
- Don't fine-tune an LLM. Retrieval plus verification is cheaper, safer and easier to audit.

## Looking ahead to Phase 1 (MindCheck)
The Phase 1 "model" is a psychometric score engine, not a neural network:
- per-task scores (accuracy, median reaction time) → z-scores against age and education norms,
- a personal baseline after 14 days, with change flagged by a reliable-change index,
- a separate baseline per platform (phone vs web),
- a `score_version` column so a formula change never silently rewrites history.

The `lab_values` table built in Phase 0 is what lets the Brain Health Score v1 combine test results with report factors.
