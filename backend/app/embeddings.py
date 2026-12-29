"""BAAI/bge-m3 embeddings via sentence-transformers (lazy-loaded).

Importing this module never imports torch. If the ML stack is absent or the
model cannot load, `available` is False and retrieval degrades explicitly to
BM25-only (reported in /health) — never to fabricated vectors.
"""
from __future__ import annotations
import math
from typing import Optional
from .logging_config import logger


class Embedder:
    def __init__(self, model_name: str = "BAAI/bge-m3", device: str = "cpu", batch_size: int = 16):
        self.model_name = model_name
        self.device = device
        self.batch_size = batch_size
        self._model = None
        self._load_error: Optional[str] = None
        self._tried = False

    def _load(self):
        if self._tried:
            return self._model
        self._tried = True
        try:
            from sentence_transformers import SentenceTransformer
            self._model = SentenceTransformer(self.model_name, device=self.device)
            logger.info("embedding model loaded: %s", self.model_name)
        except Exception as exc:  # torch/model absent -> BM25-only mode
            self._load_error = f"{type(exc).__name__}: {exc}"
            logger.warning("embeddings unavailable, BM25-only mode: %s", self._load_error)
        return self._model

    @property
    def available(self) -> bool:
        return self._load() is not None

    @property
    def status(self) -> dict:
        # Do not force a multi-GB download just for /health: report config and
        # load state; `loaded` becomes True after first real embed call.
        return {"model": self.model_name, "device": self.device,
                "loaded": self._model is not None,
                "load_error": self._load_error}

    def embed(self, texts: list[str]) -> Optional[list[list[float]]]:
        model = self._load()
        if model is None or not texts:
            return None
        vectors = model.encode(texts, batch_size=self.batch_size,
                               normalize_embeddings=True, show_progress_bar=False)
        return [[float(x) for x in v] for v in vectors]

    def embed_query(self, text: str) -> Optional[list[float]]:
        result = self.embed([text])
        return result[0] if result else None


def cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a)) or 1.0
    nb = math.sqrt(sum(y * y for y in b)) or 1.0
    return dot / (na * nb)
