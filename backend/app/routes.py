"""FastAPI routes: /query (+SSE), /upload, /session, /history, /health, /feedback."""
from __future__ import annotations
import asyncio, json, os, time, uuid
from pathlib import Path
from collections import defaultdict, deque
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from .config import Settings, get_settings
from .graph import RAGWorkflow
from .ingestion import ingest_file
from .logging_config import logger
from .models import FeedbackRequest, QueryRequest, QueryResponse, SessionCreate, SessionResponse
from .security import check_admin_key, create_token, verify_token

router = APIRouter()
_rate_buckets: dict[str, deque] = defaultdict(deque)


def _services(request: Request):
    return request.app.state.services


def _rate_limit(request: Request, settings: Settings) -> None:
    key = request.client.host if request.client else "unknown"
    now = time.time()
    bucket = _rate_buckets[key]
    while bucket and bucket[0] < now - 60:
        bucket.popleft()
    if len(bucket) >= settings.rate_limit_per_minute:
        raise HTTPException(status_code=429, detail="Rate limit exceeded. Please retry shortly.")
    bucket.append(now)


def _auth(request: Request, authorization: str | None) -> dict:
    settings: Settings = _services(request)["settings"]
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token. Create a session first.")
    claims = verify_token(settings.jwt_secret, authorization.split(" ", 1)[1].strip())
    if not claims:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
    return claims


def _owned_session(request: Request, session_id: str, claims: dict) -> dict:
    sessions = _services(request)["sessions"]
    session = sessions.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found.")
    if session["user_id"] != claims.get("sub"):
        raise HTTPException(status_code=403, detail="Session belongs to another user.")
    return session


@router.get("/")
async def root(request: Request):
    # All-in-one: serve the frontend UI at / when a static export is present.
    frontend_dir = os.getenv("FRONTEND_DIR", "")
    index = Path(frontend_dir) / "index.html" if frontend_dir else None
    if index is not None and index.is_file():
        return FileResponse(index, media_type="text/html")
    s = _services(request)["settings"]
    return {"service": s.app_name, "version": s.app_version,
            "description": "Advanced RAG assistant demo for Saudi Awwal Bank (SAB). "
                           "Not an official SAB channel unless authorised by SAB.",
            "docs": "/docs", "health": "/health"}


@router.get("/health")
async def health(request: Request):
    svc = _services(request)
    settings: Settings = svc["settings"]
    store, cache, sessions, llm = svc["store"], svc["cache"], svc["sessions"], svc["llm"]
    return {
        "status": "ok", "version": settings.app_version, "environment": settings.environment,
        "workflow_mode": svc["workflow"].workflow_mode,
        "retrieval_mode": store.mode, "collection": settings.qdrant_collection,
        "collection_count": store.count(), "collection_version": store.collection_version,
        "qdrant": {"configured": bool(settings.qdrant_url or settings.qdrant_local_path),
                   "connected": store.qdrant is not None, "error": store.qdrant_error},
        "redis": {"configured": bool(settings.redis_url),
                  "cache_mode": cache.mode, "session_mode": sessions.mode},
        "groq": {"configured": llm.configured, "model": settings.groq_model,
                 "generation_mode": llm.mode},
        "embeddings": svc["embedder"].status,
        "reranker": svc["reranker"].mode,
        "allow_anonymous": settings.allow_anonymous,
    }


@router.post("/session", response_model=SessionResponse)
async def create_session(payload: SessionCreate, request: Request):
    svc = _services(request)
    settings: Settings = svc["settings"]
    _rate_limit(request, settings)
    user_id = (payload.user_id or "").strip()
    if not user_id:
        if not settings.allow_anonymous:
            raise HTTPException(status_code=401, detail="user_id is required (anonymous disabled).")
        user_id = f"anon-{uuid.uuid4().hex[:16]}"
    session_id = svc["sessions"].create_session(user_id, payload.language)
    token = create_token(settings.jwt_secret, user_id, session_id, settings.jwt_expiry_hours)
    return SessionResponse(session_id=session_id, access_token=token,
                           user_id=user_id, language=payload.language)


@router.post("/query")
async def query(payload: QueryRequest, request: Request,
                authorization: str | None = Header(default=None)):
    svc = _services(request)
    settings: Settings = svc["settings"]
    _rate_limit(request, settings)
    claims = _auth(request, authorization)
    _owned_session(request, payload.session_id, claims)
    if not payload.text:
        raise HTTPException(status_code=422, detail="Provide 'query' or 'message'.")
    workflow: RAGWorkflow = svc["workflow"]
    result = await workflow.run(payload.session_id, claims["sub"], payload.text, payload.language, payload.segment)
    if payload.stream:
        async def events():
            try:
                for token in result["answer"].split(" "):
                    yield f"event: token\ndata: {json.dumps({'token': token + ' '}, ensure_ascii=False)}\n\n"
                    await asyncio.sleep(0)
                yield f"event: citations\ndata: {json.dumps({'citations': result['citations']}, ensure_ascii=False)}\n\n"
                yield ("event: done\ndata: " + json.dumps(
                    {k: result[k] for k in ("session_id", "language", "answer", "grounded",
                                            "latency_ms", "cached", "message_id",
                                            "retrieval_mode", "generation_mode")},
                    ensure_ascii=False) + "\n\n")
            except Exception as exc:  # pragma: no cover
                yield f"event: error\ndata: {json.dumps({'error': str(exc)})}\n\n"
        return StreamingResponse(events(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
    return QueryResponse(**result)


@router.get("/history/{session_id}")
async def history(session_id: str, request: Request,
                  authorization: str | None = Header(default=None)):
    claims = _auth(request, authorization)
    _owned_session(request, session_id, claims)
    messages = _services(request)["sessions"].history(session_id)
    return {"session_id": session_id, "messages": messages}


@router.delete("/session/{session_id}")
async def delete_session(session_id: str, request: Request,
                         authorization: str | None = Header(default=None)):
    claims = _auth(request, authorization)
    _owned_session(request, session_id, claims)
    deleted = _services(request)["sessions"].delete_session(session_id)
    return {"session_id": session_id, "deleted": deleted}


@router.post("/feedback")
async def feedback(payload: FeedbackRequest, request: Request,
                   authorization: str | None = Header(default=None)):
    claims = _auth(request, authorization)
    _owned_session(request, payload.session_id, claims)
    feedback_id = _services(request)["sessions"].add_feedback(
        payload.session_id, payload.message_id, payload.rating, payload.comment)
    return {"feedback_id": feedback_id, "status": "recorded"}


@router.post("/upload")
async def upload(request: Request, file: UploadFile = File(...),
                 source_url: str = Form(default=""), title: str = Form(default=""),
                 x_api_key: str | None = Header(default=None)):
    svc = _services(request)
    settings: Settings = svc["settings"]
    if not settings.admin_api_key:
        raise HTTPException(status_code=503, detail="Upload disabled: ADMIN_API_KEY not configured.")
    if not check_admin_key(settings.admin_api_key, x_api_key):
        raise HTTPException(status_code=403, detail="Invalid admin API key.")
    data = await file.read()
    if len(data) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File too large (max 25 MB).")
    try:
        count = ingest_file(svc["store"], settings, file.filename or "document",
                            data, source_url=source_url, title=title)
    except RuntimeError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    logger.info("ingested %d chunks from %s", count, file.filename)
    return {"filename": file.filename, "chunks_ingested": count,
            "collection_count": svc["store"].count(),
            "collection_version": svc["store"].collection_version}
