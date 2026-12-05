# One image runs everything: the API and the web app it serves.
# Build from the repo root:  docker build -f services/api/Dockerfile -t neurolife .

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
ENV DATA_DIR=/data
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
