# Architecture — SAB Advanced RAG

Independent demonstration; not officially authorized by Saudi Awwal Bank.

## Request flow

1. **Frontend (Next.js)** creates a session (`POST /session`), stores the JWT, sends `POST /query` with `stream:true`, renders SSE tokens, citations, markdown/tables, EN/AR RTL.
2. **FastAPI** validates JWT session ownership, rate-limits, assigns request-id, structured JSON logs.
3. **LangGraph workflow** (`backend/app/graph.py`): guardrails → memory → query rewrite → cache → hybrid retrieval → RRF → rerank → compression → relevance grading → Groq generation → groundedness verification → output guardrails → citations → memory/cache update. Identical nodes run sequentially if LangGraph is unavailable; mode reported in `/health`.
4. **Retrieval**: Qdrant dense vectors (BAAI/bge-m3, 1024-dim, cosine) + BM25 sparse, Top 20 each, Reciprocal Rank Fusion (k=60), FlashRank cross-encoder rerank to Top 5, extractive contextual compression.
5. **Generation**: Groq `llama-3.3-70b-versatile` (configurable), temperature 0.1, context-only system prompt with `[n]` citations, fee/rate date-stamping, GAP/UNVERIFIED flagging. No Groq key → extractive grounded answer labelled `extractive-fallback`.
6. **Hallucination control**: relevance threshold, groundedness check (lexical overlap + citation presence; LLM grading when configured), exact fallback sentence when evidence is insufficient.
7. **Memory/cache**: Redis permission-aware answer cache (user + language + normalized query + collection version); conversation store Redis or SQLite; LangGraph checkpointer (SqliteSaver → MemorySaver).

## Scaling notes

- Stateless API: scale horizontally behind a load balancer; sessions/cache in Redis, vectors in Qdrant Cloud.
- Embedding/reranking are the heavy parts: bge-m3 + torch + Docling + FlashRank need ≥4 GB RAM (prefer 8 GB) per instance, or move embeddings to a dedicated service. Lightweight mode (BM25 + Groq + Qdrant Cloud) runs on small instances.
- Corpus growth: move BM25 into Qdrant sparse vectors (fastembed) when chunks exceed ~100k; current local BM25 index is rebuilt from payloads.
- Refresh corpus monthly from sab.com; offers/fees need expiry/as-of metadata; re-run `eval/evaluate.py` after every corpus or model change.

## Security model

- JWT (HS256) binds session to user; history/delete/query enforce ownership (401/403 otherwise).
- Upload requires admin `X-API-Key`; anonymous demo sessions only when `ALLOW_ANONYMOUS=true`.
- Input guardrails: EN/AR prompt injection, PII redaction before storage (Saudi IBAN, Iqama/ID, card, phone, email), secret-sharing refusal, SAB-only topics, no transactions/account access.
- Secrets via environment only; CORS allow-list; structured logs without PII.

## Known limitations (honest)

- Groq/Qdrant/Redis/bge-m3/FlashRank/Docling paths are code-complete with lazy imports but were not live-tested without keys/services; verify in staging with real credentials.
- SSE streams after generation completes (not token-by-token from Groq yet).
- Session JWT in frontend localStorage — use httpOnly cookie/BFF for real authenticated production.
- Arabic corpus: UI and query expansion are bilingual; knowledge base is English-first with Arabic aliases — ingest sab.com/ar for full Arabic grounding.
