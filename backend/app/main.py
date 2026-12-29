"""FastAPI application factory: middleware, CORS, errors, service wiring."""
from __future__ import annotations
import os, time, uuid
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from .cache import AnswerCache
from .config import Settings, get_settings
from .embeddings import Embedder
from .graph import RAGWorkflow
from .ingestion import seed_store
from .llm import LLMService
from .logging_config import logger, setup_logging
from .rerank import Reranker
from .routes import router
from .sessions import SessionStore
from .vectorstore import VectorStore


def build_services(settings: Settings) -> dict:
    embedder = Embedder(settings.embedding_model, settings.embedding_device,
                        settings.embedding_batch_size)
    store = VectorStore(settings, embedder)
    sessions = SessionStore(settings.redis_url, settings.session_db_path)
    cache = AnswerCache(settings.redis_url, settings.cache_ttl_seconds)
    llm = LLMService(settings)
    reranker = Reranker()
    workflow = RAGWorkflow(settings, store, sessions, cache, llm, reranker)
    return {"settings": settings, "embedder": embedder, "store": store,
            "sessions": sessions, "cache": cache, "llm": llm,
            "reranker": reranker, "workflow": workflow}


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    setup_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if settings.auto_seed and app.state.services["store"].count() == 0:
            try:
                seed_store(app.state.services["store"], settings)
            except Exception as exc:
                logger.warning("auto-seed failed: %s", exc)
        logger.info("SAB RAG backend ready (retrieval=%s, generation=%s, workflow=%s)",
                    app.state.services["store"].mode,
                    app.state.services["llm"].mode,
                    app.state.services["workflow"].workflow_mode)
        yield

    app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)
    app.state.services = build_services(settings)
    if settings.auto_seed and app.state.services["store"].count() == 0:
        try:
            seed_store(app.state.services["store"], settings)
        except Exception as exc:
            logger.warning("auto-seed failed: %s", exc)
    origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
    app.add_middleware(CORSMiddleware, allow_origins=origins or ["*"],
                       allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex
        started = time.time()
        response = await call_next(request)
        response.headers["x-request-id"] = request_id
        logger.info("%s %s -> %s", request.method, request.url.path, response.status_code,
                    extra={"request_id": request_id,
                           "latency_ms": round((time.time() - started) * 1000, 1)})
        return response

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        logger.exception("unhandled error on %s", request.url.path)
        return JSONResponse(status_code=500,
                            content={"detail": "Internal server error. Please retry shortly."})

    app.include_router(router)

    # All-in-one deployment: serve the exported Next.js frontend from the
    # same container/process when FRONTEND_DIR points at the static export.
    frontend_dir = os.getenv("FRONTEND_DIR", "")
    if frontend_dir and Path(frontend_dir).is_dir():
        app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")
    return app


app = create_app()
