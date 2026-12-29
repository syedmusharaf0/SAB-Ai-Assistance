# SAB Advanced RAG Assistant

Production-grade, modular **Advanced RAG** system for Saudi Awwal Bank (SAB), Saudi Arabia — built by **Syed Musharaf** as an independent demonstration/portfolio project.

> **Disclaimer:** This application is a demonstration and is **not officially authorized by Saudi Awwal Bank**. It answers only from public official SAB resources collected on 29 Dec 2026 (see `data/`), never executes transactions, never accesses customer accounts, and never asks for passwords, PINs, CVVs or OTPs. For official banking, use https://www.sab.com/ or call SAB on 800 124 8888.

## Architecture

```
User → Next.js chat UI (EN/AR RTL, streaming, citations)
     → FastAPI /query (JWT session isolation)
     → LangGraph workflow:
         input guardrails (injection / PII / topic / secrets)
         → conversation memory → query rewriting/expansion (EN/AR)
         → permission-aware Redis cache lookup
         → hybrid search: Qdrant dense (BAAI/bge-m3) + BM25 sparse, Top 20
         → Reciprocal Rank Fusion (k=60)
         → FlashRank reranking → Top 5
         → contextual compression → relevance grading
         → Groq LLM generation (llama-3.3-70b-versatile, configurable)
         → groundedness verification → output guardrails
         → source citations → memory/cache update → SSE streaming
```

If Groq/Qdrant/Redis/ML models are not configured, the system degrades **honestly and visibly** (reported in `GET /health`): real BM25 retrieval over the seeded SAB chunks + extractive grounded answers, in-memory cache, SQLite sessions. It never fabricates an answer; insufficient evidence returns:

> "I couldn't verify this information from SAB's official resources. Please contact SAB customer support for further assistance."

## Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.12, FastAPI (async), LangChain, LangGraph |
| LLM | Groq (`langchain-groq`) |
| Embeddings | BAAI/bge-m3 multilingual (sentence-transformers) |
| Vector DB | Qdrant (dense + BM25 hybrid, RRF fusion) |
| Reranking | FlashRank |
| Document processing | Docling, PyMuPDF fallback |
| Chunking | Paragraph-based + RecursiveCharacterTextSplitter, 512 tokens / 80 overlap |
| Cache / memory | Redis, LangGraph checkpointer, SQLite fallback |
| Frontend | Next.js 14, React, TypeScript, Tailwind CSS, EN/AR RTL |
| Deployment | Docker, Render (`render.yaml`), GitHub Actions CI |

## Repository layout

```
backend/    FastAPI app, LangGraph workflow, guardrails, retrieval, tests
frontend/   Next.js chat UI
data/       SAB knowledge base (65 sections), 61 RAG chunks, 83-source inventory
eval/       Test questions + automated evaluation script
docs/       Architecture and deployment notes
render.yaml Render Blueprint (API + frontend + Redis)
Dockerfile  Backend container (INSTALL_ML=true adds bge-m3/Docling/FlashRank)
docker-compose.yml  Local full stack (API + frontend + Qdrant + Redis)
```

## Quick start (local, lightweight mode)

```bash
# Backend — BM25 + extractive mode, no keys needed
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
# GET http://localhost:8000/health

# Frontend
cd ../frontend
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm install && npm run dev   # http://localhost:3000
```

## Full production mode

1. Create accounts: [Groq](https://console.groq.com) (API key), [Qdrant Cloud](https://cloud.qdrant.io) (cluster URL + API key), Redis (Upstash or Render Key Value).
2. Install ML deps: `pip install -r backend/requirements.txt -r backend/requirements-ml.txt` (bge-m3 + torch + Docling + FlashRank need **≥4 GB RAM, prefer 8 GB**).
3. Set env vars (see `backend/.env.example`): `GROQ_API_KEY`, `QDRANT_URL`, `QDRANT_API_KEY`, `REDIS_URL`, strong `JWT_SECRET` and `ADMIN_API_KEY`, `CORS_ORIGINS`, `EMBED_ON_SEED=true`.
4. Seed Qdrant: `cd backend && python scripts/ingest.py`
5. Run backend + frontend as above.

## API

| Endpoint | Description | Auth |
|---|---|---|
| `POST /session` | Create conversation session, returns JWT | — |
| `POST /query` | Conversational RAG (`stream:true` → SSE) | Bearer JWT |
| `POST /upload` | Ingest PDF/DOCX/TXT/MD document | `X-API-Key` admin |
| `GET /history/{session_id}` | Conversation history | Bearer JWT (owner only) |
| `DELETE /session/{session_id}` | Clear conversation | Bearer JWT (owner only) |
| `GET /health` | Component health + active modes | — |
| `POST /feedback` | Thumbs up/down + comment | Bearer JWT |

## Deploy on Render

1. Push this repo to GitHub, then in Render: **New → Blueprint**, select the repo (`render.yaml` creates `sab-rag-api`, `sab-rag-web`, and a Redis key-value store).
2. Set secret env vars in Render dashboard: `GROQ_API_KEY`, `QDRANT_URL`, `QDRANT_API_KEY`, `ADMIN_API_KEY`, and `NEXT_PUBLIC_API_URL=https://sab-rag-api.onrender.com` (your actual API URL; must be set **before** the frontend builds, it is inlined into the client bundle). `JWT_SECRET` is auto-generated by the blueprint.
3. Backend Docker build defaults to lightweight mode (`INSTALL_ML=false`: BM25 + Groq + Qdrant Cloud). For in-container bge-m3/Docling/FlashRank, set Docker build arg `INSTALL_ML=true` and use a Render instance with ≥4 GB RAM.
4. Verify `https://<api>.onrender.com/health`, then open the frontend URL and ask a question.

## Evaluation

```bash
python eval/evaluate.py --api http://localhost:8000
```
Checks grounded answers + citations for known questions, exact fallback for gap questions, and guardrail refusals (OTP sharing, off-topic, transaction requests). Writes `eval/report.json`.

Backend unit tests (no network/keys needed): `cd backend && pytest tests -q`
Frontend: `cd frontend && npm run typecheck && npm run build`

## Security

- JWT session isolation; admin-only upload; rate limiting; CORS allow-list
- Prompt-injection patterns (EN/AR), PII redaction (Saudi IBAN, Iqama/ID, phone, email, card), secret-sharing refusal before storage
- SAB-banking-only topic restriction; no transactions or account access
- Secrets only via environment variables; `.env` is git-ignored; never commit keys

## Data provenance

`data/SAB_RAG_Knowledge_Base.md` was compiled 29 Dec 2026 from https://www.sab.com/en/personal/ and the wider SAB site, SAB Invest, SAMA, Saudi Exchange, HSBC and Fitch. Items marked `GAP`/`UNVERIFIED` in the data must not be presented as official fact; the assistant is instructed to flag them. Fees/rates/offers change — re-verify against sab.com and refresh the corpus regularly.

## Author

Syed Musharaf — AI Engineer, Riyadh, Saudi Arabia.
LinkedIn: https://www.linkedin.com/in/syed-musharaf-5250372a6/
