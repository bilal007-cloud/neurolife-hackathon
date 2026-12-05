---
title: NeuroLife 3D Brain Map
emoji: 🧠
colorFrom: indigo
colorTo: green
sdk: docker
app_port: 7860
pinned: false
short_description: Brain-health check-ins as a living 3D brain map
---

# NeuroLife: full prototype (v0.9, phases 0 to 9)

> "Your brain-health companion, in your language."

NeuroLife is a monorepo with an Expo app (iOS, Android and web from one codebase) and a FastAPI backend.
All ten phases of the roadmap run as modules of one app, on one account, feeding one Brain Health Score.

| Phase | Module | What it does in this prototype | Status |
|---|---|---|---|
| 0 | ReportLens | Upload a lab report (PDF or photo): values checked against ranges, cited plain-language explanation in EN / BM / UR, trends, urgent banner, Doctor Visit Prep Sheet | Works on real data |
| 1 | MindCheck | Four 3-minute tasks (word memory, pattern memory, colour focus, number trail), a 14-day personal baseline per device type, streaks, Student / Standard / 50+ pace | Works on real data. Tasks are not clinically validated |
| 2 | VoiceSense | Voice check-in analysed in the browser (pause length, time speaking, estimated pace). Only the numbers are stored. On the phone app: typed or dictated answer (word variety) | Works on real data (microphone path: web app) |
| 3 | BodySync | Sleep, steps, heart rate and stress; sleep vs MindCheck insight; nudges; guided breathing | Manual entry is real. **Watch sync is simulated** |
| 4 | FamilyCircle | Invite codes with per-item sharing scopes, "preview what they see", weekly digest (trends only), medicines checklist, memory book with recall practice | Works on real data |
| 5 | NeuroRisk | Transparent index over the 14 modifiable risk factors of the 2024 Lancet Commission, fed by labs, activity and a short questionnaire | Works on real data. Thresholds need medical review |
| 6 | HomeAware | Rooms, routine rules (no kitchen activity by noon, possible fall, door at night), scenes, alerts | **Simulated home.** A Home Assistant bridge is included but untested on hardware |
| 7 | NeuroVerse | Memory-palace exercise and a calm breathing space | **On-screen preview** of exercises planned for VR |
| 8 | NeuroClinic | Clinician view, consented patient list, one-click pre-visit summary, access log the patient can read, FHIR R4 export | Works. Clinician switch is self-declared; LOINC codes need verification |
| 9 | Digital Twin | What-if simulator that re-runs your own score; federated-learning simulation (FedAvg across 3 synthetic sites) | Works. A calculator, not a prediction |

Education and wellness support only. Not a diagnostic device. Nothing here has been clinically validated.

```
neurolife/
  apps/mobile/            Expo app (Expo Router, TypeScript): hub, 10 module screens, games
  services/api/           FastAPI
    app/pipeline/         ReportLens: ingest → extract → flags → retrieve → compose → verify
    app/phases/           Phases 1-9: models, score engine, signals, risk index, FHIR, federated sim, demo seed
    app/routers/          account, reports, demo, phases
  knowledge-base/         curated, cited explanations (EN / BM / UR)
  ml/evaluation/          extraction + grounding evaluation harness (CI gate)
  ml/federated/           federated-learning simulation (python ml/federated/sim_round.py)
  edge/home-hub/          Home Assistant → NeuroLife bridge for HomeAware (untested on hardware)
  scripts/                synthetic report generator (no real patient data)
  data/synthetic_reports/ demo persona, sample uploads, eval set
  docs/                   model guide, demo scripts
```

### 3D Brain Map (hackathon feature)

`/brain` in the web app: a procedural 3D brain (three.js, custom shader) coloured by the person's own signals via `GET /v1/brain`.
Each MindCheck task, VoiceSense, BodySync, the lab report and the NeuroRisk factors are placed on the brain area they mostly
involve; areas that dropped versus the person's own past weeks pulse amber. Modes: **This week**, **Over time** (9-week
time-lapse), **Future you** (habit inputs changed, test results untouched). Extras: spoken guided tour (browser voices,
EN / BM / UR captions), blood-vessel overlay for lab factors, export as PNG, print-ready STL (about 90 mm) and colour GLB.
three.js is vendored in `apps/mobile/public/vendor/` (MIT, see the licence file there), so it works offline and adds no npm dependency.
It is an illustration for learning, not a scan. The native app shows the same map as a list. Demo script: `docs/demos/hackathon_3d_brain_map.md`.

### The Brain Health Score (0 to 1000)

A weighted mean of up to six pillars, each 0 to 100: thinking tests 30%, lab factors 20%, sleep 15%, risk factors 15%,
activity 10%, voice 10%. Pillars with no data are left out and the rest are re-weighted, and the app always shows which
pillars the score is built from. Formulas live in `services/api/app/phases/scoring.py` and carry a `score_version`
so history is never silently rewritten. These weights are a starting point chosen for the prototype, not a validated model.

## 1. Prerequisites (one time)

| Tool | Why | Install |
|---|---|---|
| Python 3.9+ (3.12 recommended) | backend | python.org or `brew install python` |
| Tesseract OCR | reading photos of reports | macOS: `brew install tesseract` · Windows: UB-Mannheim installer · Ubuntu: `sudo apt install tesseract-ocr` |
| Node.js 20+ | app | nodejs.org or `brew install node` |
| Expo Go app | run on your phone | App Store / Play Store (must match **SDK 58**) |

## 2. Run the backend (this also serves the web app)

```bash
cd services/api
python3 -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- **Web app:** open http://localhost:8000. The built web app in `apps/mobile/dist` is served by the API, so one command runs both.
- **API docs:** http://localhost:8000/docs.

Python 3.9 or newer works. Stop the server with Ctrl+C (not Ctrl+Z).

## 3. Run the mobile app

```bash
cd apps/mobile
npm install
npx expo start
```

Scan the QR code with Expo Go (SDK 58). The phone must be on the same Wi-Fi as your computer. The app finds the API on your computer automatically (same IP, port 8000); if it can't, set the address in **Settings → Server**.

`npx expo start` also serves a live-reloading web version on http://localhost:8081 (press **w**) while you develop. After changing app code, rebuild the copy the API serves with `npm run export:web`.

### Accounts

| Kind | How | What it's for |
|---|---|---|
| Member | **Create free account** (email + password) | Same reports on the web and on the phone |
| Guest | **Continue as guest** | Try it without an email; upgrade later in Settings and keep the reports |
| Demo | **Explore with demo data** | "Aishah", a synthetic 68-year-old with three reports and 60 days of check-ins, sleep, medicines and home activity. Her daughter Sara (caregiver) and Dr. Lim (clinician) are linked: switch between them with **Demo: view as** on the Home screen |

Try uploading the files in `data/synthetic_reports/samples/`:
- `sample_critical_potassium.pdf` shows the urgent banner,
- `sample_photo_of_report.png` goes through the OCR path,
- `sample_student_colon_layout.pdf` has a different layout and SI units.

On a desktop browser you can drag a file onto the upload box.

## 4. Tests and evaluation

```bash
make test        # 24 backend tests: ReportLens pipeline, accounts, and phases 1-9 (scoring, sharing scopes, audit, simulator, export, delete)
make eval        # extraction + grounding metrics with pass/fail gates
make eval-ocr    # same, through the OCR path
make synthetic   # regenerate synthetic reports + labels
```

## 5. Turning on an LLM (optional)

By default the API runs in **grounded-template** mode. Every sentence is either written by code from the extracted numbers, or copied from a reviewed knowledge-base entry, so there is nothing to hallucinate.

To get more natural prose, set any OpenAI-compatible endpoint in `services/api/.env`. A local Ollama model keeps all data on your machine:

```
LLM_BASE_URL=http://localhost:11434/v1
LLM_MODEL=qwen2.5:7b-instruct
```

The model only rewrites retrieved text. Numbers, flags, trends and urgent banners always come from code, and every sentence the model writes is verified. If the model fails, the API falls back to template mode automatically.

See **docs/PHASE0_MODEL_GUIDE.md** for the full AI/model plan.

## 6. Deploying

**Web app + API (one service).** `services/api/Dockerfile` builds the web app and runs the API that serves it.
- Render: push this repo to GitHub, then New → Blueprint and pick the repo (`render.yaml` is ready; Singapore region, 1 GB disk for the database and vault).
- Anywhere else: `docker build -f services/api/Dockerfile -t neurolife . && docker run -p 8000:8000 -v nl-data:/data neurolife`.
- Set `VAULT_KEY` (see `.env.example`) so uploads stay readable across deploys. Set `FREE_REPORTS_PER_MONTH=3` to turn on the free-plan limit. Use `DATABASE_URL` for Postgres.

**Mobile app.** Put your deployed URL in `apps/mobile/eas.json` (`EXPO_PUBLIC_API_URL`), then:
```bash
cd apps/mobile
npx eas-cli@latest build --profile preview --platform android   # installable APK for testers
npx eas-cli@latest build --profile production --platform all    # store builds
```
iOS builds need an Apple Developer account.

## Architecture decisions (prototype vs production)

| Prototype (now) | Production (later) | Why |
|---|---|---|
| SQLite | Postgres + pgvector (`DATABASE_URL`) | Zero setup now; the SQLAlchemy models are unchanged |
| Built-in email + password accounts (PBKDF2, bearer tokens), guest and demo accounts | Supabase Auth or Clerk, plus password reset by email | Works offline with no third party; swap only `app/auth.py` |
| FastAPI BackgroundTasks | Redis + arq worker | Same `process_report()` function |
| Local Fernet-encrypted vault | S3 + server-side encryption + KMS | Same `vault.py` interface |
| Prep Sheet as HTML → PDF on device | same | A browser engine shapes Urdu right-to-left text correctly |
| Hand-rolled StyleSheet design system | NativeWind optional | Fewer moving parts across SDK upgrades |

## Safety rules built in
1. Numbers are compared by code, never by the LLM.
2. The lab's printed reference range wins over default ranges.
3. Critical values (e.g. potassium ≥ 6.2, glucose ≤ 54) show an urgent banner.
4. Values outside physiological limits, or likely OCR decimal misreads (e.g. 4.5 → 45), are **never** flagged as critical. The user is asked to confirm them against the paper report.
5. Every sentence in a summary carries a citation and passes verification.
6. Consent is required before upload. "Export my data" downloads everything as one file; "Delete all my data" removes the account, every report, every value and every vault file.
7. Passwords are stored hashed, sign-in locks for 15 minutes after 5 wrong attempts, and one user can never read another user's report or file.

8. Family and clinicians only ever see what the person chose to share, every view by someone else is written to an access log the person can read, and sharing stops the moment it is revoked.
9. VoiceSense stores numbers only. The recording never leaves the device and no cloud speech-to-text is used.

**Simulated or preview in this prototype:** watch sync (BodySync), the smart home (HomeAware), VR (NeuroVerse runs on screen).

**Not built yet:** password reset by email, email verification, payments, push notifications and reminders, real HealthKit / Health Connect sync, microphone analysis inside the phone app, clinician licence verification, caregivers adding to the memory book, photos and voice notes.

**Before any public launch:** a medical advisor must review `knowledge-base/`, the thresholds in `services/api/app/pipeline/catalog.py`, the risk rules in `services/api/app/phases/risk.py` and the score weights in `scoring.py`. The MindCheck tasks and voice features need a validation study before any claim is made about them. A native-speaking clinician must review the BM and Urdu text (module screens for phases 1-9 are translated for headings and instructions; detailed analytics text is English).
