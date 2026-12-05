# Hugging Face Spaces entry point (Spaces build the Dockerfile at the repo root).
# Same image as services/api/Dockerfile, but data lives in /tmp because Spaces run as a non-root user.

# ---- 1. build the web app (Expo → static files) ----
FROM node:22-slim AS web
WORKDIR /web
COPY apps/mobile/package.json apps/mobile/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY apps/mobile ./
RUN npx expo export --platform web

# ---- 2. API + OCR ----
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY services/api/requirements.txt services/api/requirements.txt
RUN pip install --no-cache-dir -r services/api/requirements.txt
COPY services/api services/api
COPY knowledge-base knowledge-base
COPY data/synthetic_reports data/synthetic_reports
COPY --from=web /web/dist apps/mobile/dist
WORKDIR /app/services/api
ENV DATA_DIR=/tmp/neurolife-data
ENV PORT=7860
EXPOSE 7860
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
