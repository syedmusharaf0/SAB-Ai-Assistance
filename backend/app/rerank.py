"""FlashRank reranking (lazy) with a real lexical-overlap fallback reranker."""
from __future__ import annotations
from typing import Optional
from .logging_config import logger
from .models import Chunk
from .vectorstore import tokenize


class Reranker:
    def __init__(self, model_name: str = "ms-marco-MiniLM-L-12-v2"):
        self.model_name = model_name
        self._ranker = None
        self._tried = False
        self._error: Optional[str] = None

    def _load(self):
        if self._tried:
            return self._ranker
        self._tried = True
        try:
            from flashrank import Ranker
            self._ranker = Ranker(model_name=self.model_name)
        except Exception as exc:
            self._error = f"{type(exc).__name__}: {exc}"
            logger.warning("flashrank unavailable, lexical rerank: %s", self._error)
        return self._ranker

    @property
    def mode(self) -> str:
        return "flashrank" if self._ranker is not None else "lexical-fallback"

    def rerank(self, query: str, chunks: list[Chunk], top_k: int = 5) -> list[Chunk]:
        if not chunks:
            return []
        ranker = self._load()
        if ranker is not None:
            try:
                from flashrank import RerankRequest
                passages = [{"id": i, "text": c.title + "\n" + c.text, "meta": {}}
                            for i, c in enumerate(chunks)]
                results = ranker.rerank(RerankRequest(query=query, passages=passages))
                out = []
                for r in results[:top_k]:
                    c = chunks[int(r["id"])]
                    out.append(Chunk(**{**c.__dict__, "score": float(r["score"])}))
                return out
            except Exception as exc:
                logger.warning("flashrank rerank failed, lexical: %s", exc)
        q_terms = set(tokenize(query))
        def lexical(c: Chunk) -> float:
            terms = tokenize(c.title + " " + c.text)
            if not terms or not q_terms:
                return 0.0
            overlap = len(q_terms & set(terms)) / len(q_terms)
            title_bonus = 0.2 * len(q_terms & set(tokenize(c.title))) / max(1, len(q_terms))
            return overlap + title_bonus + min(c.score, 1.0) * 0.1
        ranked = sorted(chunks, key=lexical, reverse=True)[:top_k]
        for c in ranked:
            c.score = round(lexical(c), 4)
        return ranked
