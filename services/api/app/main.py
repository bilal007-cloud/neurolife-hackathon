"""NeuroLife API. Prototype of all ten roadmap phases (P0 ReportLens to P9 Digital Twin).

Run:  uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
Docs: http://localhost:8000/docs
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .config import settings
from .db import init_db
from .pipeline.catalog import ANALYTES, FACTORS
from .pipeline.retrieve import load_kb
from .routers import account, demo, phases, reports

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")



@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    load_kb()
    yield


app = FastAPI(title="NeuroLife API", version="0.9.0", lifespan=lifespan,
              description="NeuroLife prototype: ReportLens, MindCheck, VoiceSense, BodySync, FamilyCircle, NeuroRisk, HomeAware, NeuroVerse, NeuroClinic, Digital Twin.")
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
                   allow_methods=["*"], allow_headers=["*"])

app.include_router(account.router)
app.include_router(reports.router)
app.include_router(demo.router)
app.include_router(phases.router)


@app.get("/health")
def health():
    return {"ok": True, "version": app.version}


@app.get("/v1/meta")
def meta():
    docs, chunks = load_kb()
    return {
        "version": app.version,
        "phase": "Prototype P0-P9",
        "languages": ["en", "ms", "ur"],
        "llm": {"enabled": settings.llm_enabled, "model": settings.llm_model or None},
        "free_reports_per_month": settings.free_reports_per_month or None,
        "knowledge_base": {"documents": len(docs), "chunks": len(chunks)},
        "analytes": [{"key": a.key, "name": a.name, "unit": a.unit, "factor": a.factor} for a in ANALYTES],
        "factors": FACTORS,
    }


# ---------------------------------------------------------------- web app
# If the Expo web build exists, serve it from the same origin as the API. Any path that is
# not a file falls back to index.html so client-side routes (/report/123) survive a refresh.
@app.get("/{path:path}", include_in_schema=False)
def web_app(path: str):
    root = Path(settings.web_dir)
    index = root / "index.html"
    if path.startswith("v1/") or not index.exists():
        raise HTTPException(404, "Not found")
    target = (root / path).resolve()
    if path and target.is_file() and root.resolve() in target.parents:
        return FileResponse(target)
    return FileResponse(index, headers={"Cache-Control": "no-cache"})
