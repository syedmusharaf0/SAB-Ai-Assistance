# SAB Advanced RAG — ALL-IN-ONE image.
# One container runs everything: Next.js frontend (static export served by
# FastAPI) + FastAPI/LangGraph backend + Redis (cache/sessions).
# Qdrant is external (Qdrant Cloud) or omitted (BM25 fallback);
# Groq is an external API. Secrets come from environment variables.
#
#   docker build -t sab-rag .
#   docker run -p 8000:8000 --env-file .env sab-rag
#   open http://localhost:8000

# ---------- Stage 1: build the frontend (static export) ----------
FROM node:20-alpine AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ENV NEXT_STATIC_EXPORT=1 NEXT_PUBLIC_API_URL=
RUN npm run build

# ---------- Stage 2: runtime (backend + frontend + redis) ----------
FROM python:3.12-slim

ARG INSTALL_ML=false
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 \
    SEED_CHUNKS_PATH=/app/data/SAB_RAG_Chunks.jsonl \
    FRONTEND_DIR=/app/frontend-out \
    REDIS_URL=redis://localhost:6379/0

RUN apt-get update \
 && apt-get install -y --no-install-recommends redis-server \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app/backend
COPY backend/requirements.txt backend/requirements-ml.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt \
 && if [ "$INSTALL_ML" = "true" ]; then pip install -r requirements-ml.txt; fi

COPY backend/ /app/backend/
COPY data/ /app/data/
COPY --from=frontend /build/out /app/frontend-out

RUN useradd --create-home appuser && chown -R appuser /app
USER appuser
EXPOSE 8000
# Start Redis in the background, then the API (which also serves the UI).
CMD ["sh", "-c", "redis-server --daemonize yes --save '' --appendonly no --dir /tmp && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
