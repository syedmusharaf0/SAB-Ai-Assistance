# Backend container. Default: lightweight mode (BM25 + Groq + Qdrant Cloud).
# Full ML mode (bge-m3 embeddings, Docling, FlashRank):
#   docker build --build-arg INSTALL_ML=true -t sab-rag-api .
# ML mode needs >=4 GB RAM (prefer 8 GB) for torch + model weights.
FROM python:3.12-slim

ARG INSTALL_ML=false
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 SEED_CHUNKS_PATH=/app/data/SAB_RAG_Chunks.jsonl

WORKDIR /app/backend
COPY backend/requirements.txt backend/requirements-ml.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt \
 && if [ "$INSTALL_ML" = "true" ]; then pip install -r requirements-ml.txt; fi

COPY backend/ /app/backend/
COPY data/ /app/data/

RUN useradd --create-home appuser && chown -R appuser /app
USER appuser
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
