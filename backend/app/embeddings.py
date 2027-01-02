"""Embeddings: Gemini API (default) or local BAAI/bge-m3.

Default provider is Google Gemini `gemini-embedding-001` via the REST API
(free tier, strong Arabic/English), producing 768-dim L2-normalised vectors
stored in Qdrant. Set EMBEDDING_PROVIDER=local to use sentence-transformers
BAAI/bge-m3 in-container instead (needs the ML deps / >=4 GB RAM).

If no provider is usable, `available` is False and retrieval degrades
explicitly to BM25-only (reported in /health) — never fabricated vectors.
"""
from __future__ import annotations
import math
from typing import Optional
from .logging_config import logger

GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta"


def _normalise(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in vec)) or 1.0
    return [x / norm for x in vec]


class Embedder:
    def __init__(self, settings=None, model_name: str = "gemini-embedding-001",
                 device: str = "cpu", batch_size: int = 16):
        if settings is not None:
            self.provider = (settings.embedding_provider or "gemini").lower()
            self.model_name = settings.embedding_model
            self.device = settings.embedding_device
            self.batch_size = settings.embedding_batch_size
            self.dim = settings.embedding_dim
            self._gemini_key = settings.gemini_api_key
        else:
            self.provider = "local"
            self.model_name = model_name
            self.device = device
            self.batch_size = batch_size
            self.dim = 1024
            self._gemini_key = ""
        self._model = None
        self._load_error: Optional[str] = None
        self._tried = False
        self._gemini_ok: Optional[bool] = None

    # -- local bge-m3 ----------------------------------------------------
    def _load_local(self):
        if self._tried:
            return self._model
        self._tried = True
        try:
            from sentence_transformers import SentenceTransformer
            self._model = SentenceTransformer(self.model_name, device=self.device)
            logger.info("embedding model loaded: %s", self.model_name)
        except Exception as exc:
            self._load_error = f"{type(exc).__name__}: {exc}"
            logger.warning("embeddings unavailable, BM25-only mode: %s", self._load_error)
        return self._model

    # -- Gemini API --------------------------------------------------------
    def _embed_gemini(self, texts: list[str], task_type: str) -> Optional[list[list[float]]]:
        if not self._gemini_key:
            self._load_error = "GEMINI_API_KEY not configured"
            return None
        try:
            import httpx
            vectors: list[list[float]] = []
            for i in range(0, len(texts), self.batch_size):
                batch = texts[i:i + self.batch_size]
                payload = {"requests": [
                    {"model": f"models/{self.model_name}",
                     "content": {"parts": [{"text": t[:8000]}]},
                     "taskType": task_type,
                     "outputDimensionality": self.dim}
                    for t in batch]}
                resp = httpx.post(
                    f"{GEMINI_BASE}/models/{self.model_name}:batchEmbedContents",
                    headers={"x-goog-api-key": self._gemini_key,
                             "Content-Type": "application/json"},
                    json=payload, timeout=60)
                resp.raise_for_status()
                embeddings = resp.json().get("embeddings", [])
                if len(embeddings) != len(batch):
                    raise RuntimeError(f"gemini returned {len(embeddings)} vectors for {len(batch)} texts")
                vectors.extend(_normalise([float(x) for x in e["values"]]) for e in embeddings)
            self._gemini_ok = True
            self._load_error = None
            return vectors
        except Exception as exc:
            self._gemini_ok = False
            self._load_error = f"{type(exc).__name__}: {exc}"
            logger.warning("gemini embeddings failed: %s", self._load_error)
            return None

    @property
    def available(self) -> bool:
        if self.provider == "gemini":
            return bool(self._gemini_key)
        return self._load_local() is not None

    @property
    def status(self) -> dict:
        return {"provider": self.provider, "model": self.model_name,
                "dim": self.dim, "device": self.device,
                "configured": bool(self._gemini_key) if self.provider == "gemini" else self._model is not None,
                "loaded": self._gemini_ok is True if self.provider == "gemini" else self._model is not None,
                "load_error": self._load_error}

    def embed(self, texts: list[str]) -> Optional[list[list[float]]]:
        """Embed documents for storage in Qdrant."""
        if not texts:
            return None
        if self.provider == "gemini":
            return self._embed_gemini(texts, "RETRIEVAL_DOCUMENT")
        model = self._load_local()
        if model is None:
            return None
        vectors = model.encode(texts, batch_size=self.batch_size,
                               normalize_embeddings=True, show_progress_bar=False)
        return [[float(x) for x in v] for v in vectors]

    def embed_query(self, text: str) -> Optional[list[float]]:
        if self.provider == "gemini":
            result = self._embed_gemini([text], "RETRIEVAL_QUERY")
            return result[0] if result else None
        result = self.embed([text])
        return result[0] if result else None


def cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a)) or 1.0
    nb = math.sqrt(sum(y * y for y in b)) or 1.0
    return dot / (na * nb)
