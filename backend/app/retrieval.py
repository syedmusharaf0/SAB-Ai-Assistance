"""Hybrid retrieval: query expansion, RRF fusion, compression, grading."""
from __future__ import annotations
import re
from .models import Chunk
from .vectorstore import VectorStore, tokenize

SYNONYMS = {
    "advance": "Advance Account enrollment income balance",
    "premier": "Premier Account segment",
    "salary account": "salary transfer current account general banking",
    "loan": "personal finance Tawarruq",
    "mortgage": "home finance REDF Murabaha",
    "credit card": "ICSAB AQSAT cashback miles",
    "points": "ICSAB+ rewards redeem",
    "send money": "international remittance transfer",
    "fees": "tariff charges VAT schedule",
    "complain": "complaints feedback customer care contact number 800 116 6866",
    "complaint": "complaints feedback customer care contact number",
    "contact number": "phone call contact centre customer care 800",
    "call": "phone contact number customer care",
    "branch hours": "branch opening hours Sunday Thursday",
    "قرض": "تمويل شخصي تورق",
    "رهن": "تمويل عقاري سكني",
    "بطاقة ائتمانية": "بطاقة ائتمان مكافآت أقساط",
    "حوالة": "تحويل دولي",
    "حساب راتب": "تحويل راتب حساب جاري",
    # Arabic -> English bridge (knowledge base is English-first; bge-m3 dense
    # retrieval is multilingual, BM25 needs these expansions)
    "رسوم": "fees tariff charges", "تحويل": "transfer", "دولي": "international",
    "حساب": "account", "بطاقة": "card credit debit", "تمويل": "finance",
    "راتب": "salary", "فرع": "branch", "صراف": "atm", "وديعة": "deposit",
    "ادخار": "savings", "شكوى": "complaint", "مكافآت": "rewards icsab",
    "سكني": "home mortgage", "شخصي": "personal", "فتح": "open opening",
    "أهلية": "eligibility qualify", "دخل": "income", "حد": "limit",
}


def expand_query(query: str) -> str:
    low = query.lower()
    extra = [v for k, v in SYNONYMS.items() if k in low]
    return (query + " " + " ".join(extra)).strip() if extra else query


def reciprocal_rank_fusion(rankings: list[list[Chunk]], k: int = 60,
                           top_k: int = 20) -> list[Chunk]:
    """RRF: score(d) = sum over rankings of 1 / (k + rank)."""
    scores: dict[str, float] = {}
    by_id: dict[str, Chunk] = {}
    for ranking in rankings:
        for rank, chunk in enumerate(ranking, start=1):
            scores[chunk.id] = scores.get(chunk.id, 0.0) + 1.0 / (k + rank)
            by_id.setdefault(chunk.id, chunk)
    fused = sorted(by_id.values(), key=lambda c: scores[c.id], reverse=True)[:top_k]
    for c in fused:
        c.score = scores[c.id]
    return fused


def hybrid_search(store: VectorStore, query: str, top_k: int = 20, rrf_k: int = 60) -> list[Chunk]:
    expanded = expand_query(query)
    dense = store.dense_search(expanded, top_k)
    sparse = store.bm25_search(expanded, top_k)
    if dense and sparse:
        return reciprocal_rank_fusion([dense, sparse], k=rrf_k, top_k=top_k)
    return (dense or sparse)[:top_k]


def compress_context(query: str, chunks: list[Chunk], max_sentences: int = 6) -> list[Chunk]:
    """Extractive contextual compression: keep the most query-relevant
    sentences of each chunk (term-overlap scoring), preserving order."""
    q_terms = set(tokenize(query))
    out = []
    for chunk in chunks:
        sentences = [s.strip() for s in re.split(r"(?<=[.!؟])\s+|\n", chunk.text) if len(s.strip()) > 25]
        if len(sentences) <= max_sentences:
            out.append(chunk)
            continue
        wants_number = bool(q_terms & {"number", "phone", "call", "fee", "fees",
                                       "much", "amount", "limit", "hours", "رقم", "رسوم"})
        def _score(i: int) -> float:
            s = len(q_terms & set(tokenize(sentences[i])))
            if wants_number and re.search(r"\d", sentences[i]):
                s += 2  # prefer sentences carrying the actual figure/number
            return s
        scored = sorted(range(len(sentences)), key=_score, reverse=True)
        keep = sorted(scored[:max_sentences])
        compressed = "\n".join(sentences[i] for i in keep)
        out.append(Chunk(**{**chunk.__dict__, "text": compressed}))
    return out


def relevance_grade(query: str, chunks: list[Chunk], threshold: float = 0.08) -> tuple[bool, float]:
    """Grade retrieved context: fraction of query terms covered by top chunks,
    blended with the best chunk score. Below threshold -> insufficient context."""
    if not chunks:
        return False, 0.0
    q_terms = set(tokenize(query))
    if not q_terms:
        return False, 0.0
    context_terms: set[str] = set()
    for c in chunks[:5]:
        context_terms.update(tokenize(c.title + " " + c.text))
    coverage = len(q_terms & context_terms) / len(q_terms)
    return coverage >= threshold, round(coverage, 4)
