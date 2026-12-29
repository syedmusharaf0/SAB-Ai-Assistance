"""Groq generation via langchain-groq (lazy) + extractive grounded fallback.

If GROQ_API_KEY is absent the system does NOT fabricate an LLM answer: it
composes an extractive answer from the retrieved, compressed context with
citations, and reports generation_mode="extractive-fallback" in the response
and /health.
"""
from __future__ import annotations
import re
from typing import Optional
from .config import Settings
from .logging_config import logger
from .models import Chunk

SYSTEM_PROMPT = """You are the Saudi Awwal Bank (SAB) banking assistant demo.
Answer ONLY from the numbered context passages provided. Never use outside
knowledge about banking products, rates, fees, eligibility or policies.
Rules:
- Cite every factual claim with [1], [2] etc. matching the context numbers.
- If the context does not contain the answer, say you couldn't verify it.
- For fees/rates/APR, add "as published on 29 Dec 2026, subject to eligibility
  and SAB confirmation" (or the as_of date in the context).
- If context is marked GAP or UNVERIFIED, state SAB has not published/confirmed
  it in the collected official sources; do not present it as fact.
- Never request passwords, PINs, CVVs, OTPs or full card numbers.
- Do not execute transactions or access accounts; direct users to SAB Mobile,
  SAB Online, a branch, or 800 124 8888.
- Answer in the user's language (English or Arabic).
- This is a demonstration unless officially authorised by SAB; do not claim
  to be an official SAB channel."""


class LLMService:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._chat = None
        self._error: Optional[str] = None

    @property
    def configured(self) -> bool:
        return bool(self.settings.groq_api_key)

    @property
    def mode(self) -> str:
        return f"groq:{self.settings.groq_model}" if self.configured else "extractive-fallback"

    def _load(self):
        if self._chat is not None or not self.configured:
            return self._chat
        try:
            from langchain_groq import ChatGroq
            self._chat = ChatGroq(
                api_key=self.settings.groq_api_key, model=self.settings.groq_model,
                temperature=self.settings.groq_temperature,
                max_tokens=self.settings.groq_max_tokens)
        except Exception as exc:
            self._error = f"{type(exc).__name__}: {exc}"
            logger.warning("groq client unavailable: %s", self._error)
        return self._chat

    async def rewrite_query(self, query: str, history: list[dict]) -> Optional[str]:
        chat = self._load()
        if chat is None:
            return None
        try:
            from langchain_core.messages import HumanMessage, SystemMessage
            recent = "\n".join(f"{m['role']}: {m['content']}" for m in history[-4:])
            resp = await chat.ainvoke([
                SystemMessage(content="Rewrite the user's SAB banking question as a standalone "
                                      "search query, expanding abbreviations. Return only the query."),
                HumanMessage(content=f"History:\n{recent}\n\nQuestion: {query}")])
            text = (resp.content or "").strip()
            return text or None
        except Exception as exc:
            logger.warning("query rewrite failed: %s", exc)
            return None

    async def generate(self, query: str, chunks: list[Chunk], language: str,
                       history: list[dict]) -> tuple[str, str]:
        chat = self._load()
        if chat is not None:
            try:
                from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
                context = "\n\n".join(
                    f"[{i}] ({c.title}, as of {c.as_of})\n{c.text}"
                    for i, c in enumerate(chunks, start=1))
                messages = [SystemMessage(content=SYSTEM_PROMPT)]
                for m in history[-6:]:
                    messages.append(HumanMessage(content=m["content"]) if m["role"] == "user"
                                    else AIMessage(content=m["content"]))
                messages.append(HumanMessage(content=(
                    f"Context:\n{context}\n\nQuestion ({language}): {query}")))
                resp = await chat.ainvoke(messages)
                return (resp.content or "").strip(), self.mode
            except Exception as exc:
                logger.warning("groq generation failed, extractive fallback: %s", exc)
        return self._extractive(query, chunks, language), "extractive-fallback"

    @staticmethod
    def _extractive(query: str, chunks: list[Chunk], language: str) -> str:
        lines = []
        intro = ("Based on SAB's official resources:" if language == "en"
                 else "استناداً إلى موارد SAB الرسمية:")
        lines.append(intro)
        from .vectorstore import tokenize
        q_terms = set(tokenize(query))
        for i, c in enumerate(chunks[:3], start=1):
            units = [re.sub(r"\s+", " ", u).strip(" -#")
                     for u in re.split(r"\n|(?<=[.!؟])\s+", c.text) if len(u.strip()) > 20]
            if not units:
                units = [re.sub(r"\s+", " ", c.text).strip()]
            ranked = sorted(range(len(units)),
                            key=lambda j: len(q_terms & set(tokenize(units[j]))),
                            reverse=True)
            keep = sorted(ranked[:4])
            joined = " ".join(units[j] for j in keep)
            if len(joined) <= 520:
                snippet = joined.rstrip()
            else:
                # Best 520-char window by query-term coverage (+ digit bonus
                # for fee/number questions) so figures deep in a table row
                # are not truncated away.
                wants_number = bool(q_terms & {"fee", "fees", "number", "phone",
                                               "call", "much", "amount", "limit"})
                best_start, best_score = 0, -1.0
                for start in range(0, len(joined) - 520 + 1, 40):
                    window = joined[start:start + 520]
                    score = len(q_terms & set(tokenize(window)))
                    if wants_number and re.search(r"\d", window):
                        score += 1.5
                    if score > best_score:
                        best_start, best_score = start, score
                snippet = joined[best_start:best_start + 520].strip()
            lines.append(f"- {snippet} [{i}]")
        if any(re.search(r"fee|rate|apr|charge|رسوم", (query + " ".join(c.text for c in chunks)).lower())
               for _ in [0]):
            lines.append("Fees/rates as published on 29 Dec 2026, subject to eligibility and SAB confirmation."
                         if language == "en" else
                         "الرسوم/المعدلات كما نُشرت في 29 ديسمبر 2026، وتخضع للأهلية وتأكيد SAB.")
        return "\n".join(lines)


def groundedness_check(answer: str, chunks: list[Chunk]) -> bool:
    """Heuristic verification: answer must cite sources and its content words
    must substantially overlap the retrieved context. Extractive answers pass
    by construction; free-form LLM answers that drift fail -> exact fallback."""
    if not answer or not chunks:
        return False
    if not re.search(r"\[\d+\]", answer):
        return False
    from .vectorstore import tokenize
    context_terms: set[str] = set()
    for c in chunks:
        context_terms.update(tokenize(c.text))
    answer_terms = [t for t in tokenize(re.sub(r"\[\d+\]", "", answer)) if len(t) > 2]
    if not answer_terms:
        return False
    overlap = sum(1 for t in answer_terms if t in context_terms) / len(answer_terms)
    return overlap >= 0.45
