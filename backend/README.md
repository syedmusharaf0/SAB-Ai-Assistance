# SAB Advanced RAG — Backend

Production-grade Advanced RAG API for Saudi Awwal Bank (SAB): FastAPI +
LangGraph workflow, hybrid dense (BAAI/bge-m3 + Qdrant) and BM25 retrieval,
RRF fusion, FlashRank reranking, Groq generation, guardrails, groundedness
verification, citations, Redis/SQLite sessions and permission-aware caching.
English + Arabic. **Demonstration only — not an official SAB channel unless
authorised by SAB.** Answers come strictly from the seeded official-source
knowledge base (`../data/SAB_RAG_Knowledge_Base.md`, as of 29 Dec 2026) and
admin-uploaded documents; insufficient context returns the exact verified
fallback instead of fabricating banking facts.

## Quick start (lightweight, BM25 + extractive fallback)
```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # set JWT_SECRET, ADMIN_API_KEY, GROQ_API_KEY
uvicorn app.main:app --reload --port 8000
curl localhost:8000/health
```
Without `GROQ_API_KEY` the API still answers — extractively from retrieved
context with citations — and reports `generation_mode: extractive-fallback`.
Without Qdrant/Redis/torch it uses in-memory BM25 + SQLite sessions; every
degradation is explicit in `GET /health`, never faked.

## Full production mode
```bash
pip install -r requirements-ml.txt   # torch, bge-m3, Docling, FlashRank, fastembed
# .env: GROQ_API_KEY=..., QDRANT_URL=..., QDRANT_API_KEY=..., REDIS_URL=...,
#       EMBED_ON_SEED=true
python scripts/ingest.py             # seed + embed knowledge base into Qdrant
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```
Resource warning: bge-m3 + torch + Docling + FlashRank need **≥4 GB RAM
(prefer 8 GB)** and several GB disk for model weights. On small Render
instances, run the core API there and use Qdrant Cloud + Groq remotely, or
host embeddings separately. First ML request downloads model weights.

## API
| Endpoint | Auth | Description |
|---|---|---|
| `POST /session` `{user_id?, language}` | — | Create session → `{session_id, access_token, user_id, language}` |
| `POST /query` `{session_id, query, language, stream}` | Bearer | RAG answer `{answer, citations[], grounded, latency_ms, cached, …}`; `stream:true` → SSE `token/citations/done/error` |
| `POST /upload` multipart `file, source_url?, title?` | `X-API-Key` admin | Ingest PDF/DOCX/MD/TXT/CSV (Docling → PyMuPDF fallback) |
| `GET /history/{session_id}` | Bearer (owner) | Conversation history |
| `DELETE /session/{session_id}` | Bearer (owner) | Clear conversation |
| `POST /feedback` `{session_id, message_id?, rating, comment}` | Bearer (owner) | Record feedback |
| `GET /health` | — | Qdrant/Redis/Groq/embeddings/reranker/workflow modes + counts |
| `GET /` | — | Service info |

Anonymous demo users are allowed only when `ALLOW_ANONYMOUS=true` (default
for demo; set `false` in production). Session endpoints enforce JWT
owner isolation. Upload is disabled until `ADMIN_API_KEY` is set.

## Workflow (LangGraph)
Session validation → input guardrails (injection EN/AR, PII/secret refusal,
SAB-only topic, no transactions) → memory → query rewrite/expansion →
permission-aware cache → hybrid search (dense + BM25, Top 20) → RRF (k=60) →
FlashRank rerank (Top 5) → contextual compression → relevance grading →
Groq generation → groundedness verification → output guardrails → citations →
memory/cache update. Checkpointer: SqliteSaver/MemorySaver when LangGraph is
installed; identical nodes run sequentially otherwise (see `/health`).

## Tests
```bash
pip install fastapi httpx pytest pydantic pydantic-settings python-multipart
python -m pytest tests -q   # no network/Groq/Qdrant/torch needed
```

## Layout
`app/` config, models, security (JWT), guardrails, embeddings, vectorstore
(Qdrant+BM25), retrieval (RRF/compression/grading), rerank, ingestion,
chunking (512/80 tokens), cache, sessions, llm (Groq), graph (LangGraph),
routes, main, logging. `scripts/ingest.py` seed/CLI ingestion.
