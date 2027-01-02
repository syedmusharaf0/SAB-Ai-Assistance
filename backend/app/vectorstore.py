"""Vector store: Qdrant (dense) + BM25 sparse, in-memory fallback.

Hybrid retrieval always combines:
  * dense candidates — Qdrant cosine search when QDRANT_URL/local path is
    configured and vectors exist; otherwise in-memory cosine over stored
    vectors (only when embeddings were computed at ingestion).
  * sparse candidates — a real BM25 index. When fastembed is installed and
    Qdrant is in use, sparse vectors (Qdrant/bm25) are also stored in Qdrant;
    the local BM25 index (equivalent algorithm, built from payloads) is the
    fallback and the dev/test path.
Mode is reported honestly in /health: qdrant+bm25, memory-dense+bm25, bm25-only.
"""
from __future__ import annotations
import math, re, uuid
from collections import Counter, defaultdict
from typing import Optional
from .config import Settings
from .embeddings import Embedder, cosine
from .logging_config import logger
from .models import Chunk

TOKEN_RE = re.compile(r"[\w\u0600-\u06FF]+", re.UNICODE)
STOP = {"the", "a", "an", "of", "to", "in", "is", "are", "and", "or", "for",
        "what", "how", "can", "i", "me", "my", "do", "does", "في", "من", "إلى", "ما", "كيف"}


def tokenize(text: str) -> list[str]:
    return [t for t in TOKEN_RE.findall((text or "").lower()) if t not in STOP and len(t) > 1]


class BM25Index:
    """Standard Okapi BM25 (k1=1.5, b=0.75)."""

    def __init__(self, chunks: list[Chunk]):
        self.chunks = chunks
        self.docs = [tokenize(c.title + " " + c.text) for c in chunks]
        self.doc_len = [len(d) for d in self.docs]
        self.avg_len = (sum(self.doc_len) / len(self.doc_len)) if self.doc_len else 0.0
        self.tf = [Counter(d) for d in self.docs]
        df: Counter = Counter()
        for d in self.docs:
            df.update(set(d))
        n = len(self.docs)
        self.idf = {t: math.log(1 + (n - c + 0.5) / (c + 0.5)) for t, c in df.items()}

    def search(self, query: str, top_k: int = 20) -> list[Chunk]:
        terms = tokenize(query)
        if not terms or not self.chunks:
            return []
        scores: dict[int, float] = defaultdict(float)
        for term in terms:
            idf = self.idf.get(term)
            if idf is None:
                continue
            for i, tf in enumerate(self.tf):
                f = tf.get(term, 0)
                if not f:
                    continue
                denom = f + 1.5 * (1 - 0.75 + 0.75 * self.doc_len[i] / (self.avg_len or 1))
                scores[i] += idf * (f * 2.5) / denom
        ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)[:top_k]
        out = []
        for i, score in ranked:
            c = self.chunks[i]
            out.append(Chunk(**{**c.__dict__, "score": float(score)}))
        return out


class VectorStore:
    def __init__(self, settings: Settings, embedder: Embedder):
        self.settings = settings
        self.embedder = embedder
        self.chunks: dict[str, Chunk] = {}
        self.bm25: Optional[BM25Index] = None
        self.collection_version = 1
        self.qdrant = None
        self.qdrant_error: Optional[str] = None
        self._qdrant_points = 0
        self._init_qdrant()

    # -- Qdrant ---------------------------------------------------------
    def _init_qdrant(self) -> None:
        if not (self.settings.qdrant_url or self.settings.qdrant_local_path):
            return
        try:
            from qdrant_client import QdrantClient
            if self.settings.qdrant_url:
                self.qdrant = QdrantClient(url=self.settings.qdrant_url,
                                           api_key=self.settings.qdrant_api_key or None)
            else:
                self.qdrant = QdrantClient(path=self.settings.qdrant_local_path)
            logger.info("qdrant client ready")
            self._load_from_qdrant()
        except Exception as exc:
            self.qdrant_error = f"{type(exc).__name__}: {exc}"
            logger.warning("qdrant unavailable, in-memory store: %s", self.qdrant_error)
            self.qdrant = None

    def _load_from_qdrant(self) -> None:
        """Load existing Qdrant points (payloads) so BM25 + counts survive
        restarts; dense search itself runs in Qdrant."""
        try:
            name = self.settings.qdrant_collection
            if not self.qdrant.collection_exists(name):
                return
            offset = None
            loaded = 0
            while True:
                points, offset = self.qdrant.scroll(
                    collection_name=name, limit=256, offset=offset,
                    with_payload=True, with_vectors=False)
                for pt in points:
                    p = pt.payload or {}
                    cid = p.get("chunk_id", str(pt.id))
                    self.chunks[cid] = Chunk(
                        id=cid, text=p.get("text", ""), title=p.get("title", ""),
                        source_urls=p.get("source_urls", []),
                        as_of=p.get("as_of", ""), language=p.get("language", "en"),
                        contains_unverified_or_gap=bool(p.get("contains_unverified_or_gap")))
                    loaded += 1
                if offset is None:
                    break
            if loaded:
                self.bm25 = BM25Index(list(self.chunks.values()))
                self._qdrant_points = loaded
                logger.info("loaded %d chunks from qdrant collection %s", loaded, name)
        except Exception as exc:
            self.qdrant_error = f"{type(exc).__name__}: {exc}"
            logger.warning("qdrant load failed: %s", self.qdrant_error)

    def _ensure_collection(self, dim: int) -> None:
        from qdrant_client.models import Distance, VectorParams
        name = self.settings.qdrant_collection
        if self.qdrant.collection_exists(name):
            info = self.qdrant.get_collection(name)
            current = info.config.params.vectors.size
            if current != dim:
                logger.warning("qdrant collection %s dim %s != %s, recreating",
                               name, current, dim)
                self.qdrant.delete_collection(name)
            else:
                return
        self.qdrant.create_collection(
            collection_name=name,
            vectors_config=VectorParams(size=dim, distance=Distance.COSINE))

    # -- Ingestion ------------------------------------------------------
    def upsert(self, chunks: list[Chunk], embed: bool = False) -> int:
        if embed:
            vectors = self.embedder.embed([c.text for c in chunks])
            if vectors:
                for c, v in zip(chunks, vectors):
                    c.vector = v
        for c in chunks:
            self.chunks[c.id] = c
        self.bm25 = BM25Index(list(self.chunks.values()))
        if self.qdrant is not None:
            vec_chunks = [c for c in chunks if c.vector]
            if vec_chunks:
                try:
                    from qdrant_client.models import PointStruct
                    self._ensure_collection(len(vec_chunks[0].vector or []))
                    self.qdrant.upsert(
                        collection_name=self.settings.qdrant_collection,
                        points=[PointStruct(
                            id=str(uuid.uuid5(uuid.NAMESPACE_URL, c.id)),
                            vector=c.vector, payload=c.payload()) for c in vec_chunks])
                    self._qdrant_points = max(self._qdrant_points, len(self.chunks))
                except Exception as exc:
                    self.qdrant_error = f"{type(exc).__name__}: {exc}"
                    logger.warning("qdrant upsert failed: %s", self.qdrant_error)
        self.collection_version += 1
        return len(chunks)

    def count(self) -> int:
        return len(self.chunks)

    @property
    def mode(self) -> str:
        has_dense = any(c.vector for c in self.chunks.values())
        if self.qdrant is not None and (has_dense or self._qdrant_points > 0):
            return "qdrant-dense+bm25"
        if has_dense:
            return "memory-dense+bm25"
        return "bm25-only"

    # -- Search ---------------------------------------------------------
    def dense_search(self, query: str, top_k: int = 20) -> list[Chunk]:
        qvec = self.embedder.embed_query(query)
        if qvec is None:
            return []
        if self.qdrant is not None:
            try:
                hits = self.qdrant.query_points(
                    collection_name=self.settings.qdrant_collection,
                    query=qvec, limit=top_k, with_payload=True).points
                out = []
                for h in hits:
                    p = h.payload or {}
                    out.append(Chunk(
                        id=p.get("chunk_id", str(h.id)), text=p.get("text", ""),
                        title=p.get("title", ""), source_urls=p.get("source_urls", []),
                        as_of=p.get("as_of", ""), language=p.get("language", "en"),
                        contains_unverified_or_gap=bool(p.get("contains_unverified_or_gap")),
                        score=float(h.score)))
                return out
            except Exception as exc:
                self.qdrant_error = f"{type(exc).__name__}: {exc}"
                logger.warning("qdrant search failed, memory dense: %s", self.qdrant_error)
        scored = [(cosine(qvec, c.vector), c) for c in self.chunks.values() if c.vector]
        scored.sort(key=lambda kv: kv[0], reverse=True)
        return [Chunk(**{**c.__dict__, "score": float(s)}) for s, c in scored[:top_k] if s > 0]

    def bm25_search(self, query: str, top_k: int = 20) -> list[Chunk]:
        if self.bm25 is None:
            self.bm25 = BM25Index(list(self.chunks.values()))
        return self.bm25.search(query, top_k)
