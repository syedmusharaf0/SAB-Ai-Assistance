"""LangGraph Advanced RAG workflow.

Nodes: auth/session validation -> input guardrails -> memory load ->
query rewriting -> permission-aware cache lookup -> hybrid search -> RRF
(inside hybrid) -> FlashRank rerank -> contextual compression -> relevance
grading -> Groq generation -> groundedness verification -> output guardrails
-> citations -> memory/cache update.

Compiled with a LangGraph checkpointer (MemorySaver; SqliteSaver when
langgraph-checkpoint-sqlite is installed). If LangGraph itself is absent,
the identical node functions run sequentially — degradation is explicit in
/health (workflow_mode), never a fake graph.
"""
from __future__ import annotations
import re, time, uuid
from typing import Any, Optional, TypedDict
from .cache import AnswerCache, cache_key
from .config import FALLBACK_ANSWER_AR, FALLBACK_ANSWER_EN, Settings
from .guardrails import check_input, check_output, redact_secrets
from .llm import LLMService, groundedness_check
from .logging_config import logger
from .models import Chunk
from .rerank import Reranker
from .retrieval import compress_context, expand_query, hybrid_search, relevance_grade
from .sessions import SessionStore
from .vectorstore import VectorStore


class RAGState(TypedDict, total=False):
    session_id: str
    user_id: str
    query: str
    language: str
    segment: str
    history: list[dict]
    rewritten_query: str
    cached_answer: Optional[dict]
    candidates: list[Chunk]
    reranked: list[Chunk]
    answer: str
    citations: list[dict]
    grounded: bool
    relevance: float
    generation_mode: str
    retrieval_mode: str
    message_id: str
    blocked: bool
    started_at: float


class RAGWorkflow:
    def __init__(self, settings: Settings, store: VectorStore, sessions: SessionStore,
                 cache: AnswerCache, llm: LLMService, reranker: Reranker):
        self.settings = settings
        self.store = store
        self.sessions = sessions
        self.cache = cache
        self.llm = llm
        self.reranker = reranker
        self._graph = None
        self.workflow_mode = "sequential-fallback"
        self._build_graph()

    # -- graph construction ---------------------------------------------
    def _nodes(self):
        return [
            ("validate_session", self._validate_session),
            ("input_guardrails", self._input_guardrails),
            ("load_memory", self._load_memory),
            ("rewrite_query", self._rewrite_query),
            ("cache_lookup", self._cache_lookup),
            ("hybrid_search", self._hybrid_search),
            ("rerank", self._rerank),
            ("compress", self._compress),
            ("grade_relevance", self._grade_relevance),
            ("generate", self._generate),
            ("verify_groundedness", self._verify_groundedness),
            ("output_guardrails", self._output_guardrails),
            ("build_citations", self._build_citations),
            ("update_memory_cache", self._update_memory_cache),
        ]

    def _build_graph(self) -> None:
        try:
            from langgraph.graph import END, StateGraph
            builder = StateGraph(RAGState)
            nodes = self._nodes()
            for name, fn in nodes:
                builder.add_node(name, fn)
            builder.set_entry_point(nodes[0][0])
            for (name, _), (nxt, _) in zip(nodes, nodes[1:]):
                builder.add_edge(name, nxt)
            builder.add_edge(nodes[-1][0], END)
            # NOTE: the sync SqliteSaver does not support ainvoke(); use the
            # async-compatible MemorySaver. Durable conversation history is
            # kept in the session store (Redis/SQLite), not the checkpointer.
            checkpointer = None
            try:
                from langgraph.checkpoint.memory import MemorySaver
                checkpointer = MemorySaver()
                self.workflow_mode = "langgraph+memory-checkpointer"
            except Exception:
                self.workflow_mode = "langgraph"
            self._graph = builder.compile(checkpointer=checkpointer) if checkpointer else builder.compile()
        except Exception as exc:
            logger.warning("langgraph unavailable, sequential workflow: %s", exc)
            self._graph = None
            self.workflow_mode = "sequential-fallback"

    async def run(self, session_id: str, user_id: str, query: str, language: str, segment: str = "personal") -> dict[str, Any]:
        state: RAGState = {
            "session_id": session_id, "user_id": user_id, "query": query,
            "language": language, "segment": segment, "history": [], "citations": [], "grounded": False,
            "cached_answer": None, "blocked": False, "started_at": time.time(),
            "retrieval_mode": self.store.mode, "generation_mode": self.llm.mode,
        }
        if self._graph is not None:
            result = await self._graph.ainvoke(
                state, config={"configurable": {"thread_id": session_id}})
        else:
            result = state
            for _name, fn in self._nodes():
                update = await fn(result)
                if update:
                    result.update(update)
        return {
            "answer": result.get("answer", ""), "citations": result.get("citations", []),
            "session_id": session_id, "language": language,
            "grounded": bool(result.get("grounded")),
            "latency_ms": round((time.time() - state["started_at"]) * 1000, 1),
            "cached": bool(result.get("cached_answer")),
            "message_id": result.get("message_id"),
            "retrieval_mode": result.get("retrieval_mode", self.store.mode),
            "generation_mode": result.get("generation_mode", self.llm.mode),
        }

    # -- nodes ------------------------------------------------------------
    async def _validate_session(self, state: RAGState) -> dict:
        session = self.sessions.get_session(state["session_id"])
        if session is None or session["user_id"] != state["user_id"]:
            return {"blocked": True, "answer": self._fallback(state), "grounded": False}
        return {}

    async def _input_guardrails(self, state: RAGState) -> dict:
        if state.get("blocked"):
            return {}
        history = self.sessions.history(state["session_id"], limit=self.settings.memory_window * 2)
        result = check_input(state["query"], has_history=bool(history))
        if not result.allowed:
            msg = result.message_ar if state["language"] == "ar" else result.message_en
            return {"blocked": True, "answer": msg, "grounded": False,
                    "query": result.redacted_text, "history": history}
        if result.reason == "greeting":
            msg = ("Hello! I'm the SAB banking assistant demo. Ask me about SAB accounts, "
                   "cards, finance, fees, branches or digital banking."
                   if state["language"] == "en" else
                   "مرحباً! أنا مساعد SAB المصرفي التجريبي. اسألني عن حسابات وبطاقات وتمويل ورسوم وفروع SAB.")
            return {"blocked": True, "answer": msg, "grounded": True, "history": history}
        return {"query": result.redacted_text, "history": history}

    async def _load_memory(self, state: RAGState) -> dict:
        if state.get("history"):
            return {}
        return {"history": self.sessions.history(state["session_id"], limit=self.settings.memory_window * 2)}

    async def _rewrite_query(self, state: RAGState) -> dict:
        if state.get("blocked"):
            return {}
        rewritten = await self.llm.rewrite_query(state["query"], state.get("history", []))
        base = rewritten or expand_query(state["query"])
        segment = state.get("segment", "personal")
        if segment and segment != "personal" and segment.lower() not in base.lower():
            base = f"SAB {segment} {base}"
        return {"rewritten_query": base}

    async def _cache_lookup(self, state: RAGState) -> dict:
        if state.get("blocked"):
            return {}
        key = cache_key(state["user_id"], state["language"], state["query"],
                        self.store.collection_version)
        cached = self.cache.get(key)
        if cached:
            return {"cached_answer": cached, "answer": cached["answer"],
                    "citations": cached.get("citations", []), "grounded": True,
                    "generation_mode": cached.get("generation_mode", "cache")}
        return {}

    async def _hybrid_search(self, state: RAGState) -> dict:
        if state.get("blocked") or state.get("cached_answer"):
            return {}
        candidates = hybrid_search(
            self.store, state.get("rewritten_query") or state["query"],
            top_k=self.settings.retrieval_top_k, rrf_k=self.settings.rrf_k)
        return {"candidates": candidates, "retrieval_mode": self.store.mode}

    async def _rerank(self, state: RAGState) -> dict:
        if state.get("blocked") or state.get("cached_answer"):
            return {}
        reranked = self.reranker.rerank(
            state.get("rewritten_query") or state["query"], state.get("candidates", []), top_k=self.settings.rerank_top_k)
        return {"reranked": reranked}

    async def _compress(self, state: RAGState) -> dict:
        if state.get("blocked") or state.get("cached_answer"):
            return {}
        return {"reranked": compress_context(state.get("rewritten_query") or state["query"], state.get("reranked", []))}

    async def _grade_relevance(self, state: RAGState) -> dict:
        if state.get("blocked") or state.get("cached_answer"):
            return {}
        ok, score = relevance_grade(state.get("rewritten_query") or state["query"], state.get("reranked", []),
                                    self.settings.relevance_threshold)
        if not ok:
            return {"blocked": True, "answer": self._fallback(state),
                    "grounded": False, "relevance": score, "citations": []}
        return {"relevance": score}

    async def _generate(self, state: RAGState) -> dict:
        if state.get("blocked") or state.get("cached_answer"):
            return {}
        answer, mode = await self.llm.generate(
            state["query"], state.get("reranked", []), state["language"],
            state.get("history", []))
        return {"answer": answer, "generation_mode": mode}

    async def _verify_groundedness(self, state: RAGState) -> dict:
        if state.get("blocked") or state.get("cached_answer"):
            return {}
        if groundedness_check(state.get("answer", ""), state.get("reranked", [])):
            return {"grounded": True}
        logger.info("groundedness check failed; returning verified fallback")
        return {"blocked": True, "answer": self._fallback(state),
                "grounded": False, "citations": []}

    async def _output_guardrails(self, state: RAGState) -> dict:
        return {"answer": check_output(state.get("answer", ""))}

    async def _build_citations(self, state: RAGState) -> dict:
        if state.get("cached_answer") or state.get("citations"):
            return {}
        if not state.get("grounded"):
            return {"citations": []}
        citations = []
        for chunk in state.get("reranked", [])[:5]:
            url = chunk.source_urls[0] if chunk.source_urls else "https://www.sab.com/en/personal/"
            snippet = re.sub(r"\s+", " ", chunk.text).strip()[:280]
            citations.append({"title": chunk.title, "url": url,
                              "snippet": snippet, "score": round(float(chunk.score), 4)})
        return {"citations": citations}

    async def _update_memory_cache(self, state: RAGState) -> dict:
        # Persist redacted user query + answer; never persist secrets (guardrails
        # already redacted/refused them before this point).
        self.sessions.add_message(state["session_id"], "user", redact_secrets(state["query"]))
        message_id = self.sessions.add_message(
            state["session_id"], "assistant", state.get("answer", ""),
            citations=state.get("citations", []))
        if state.get("grounded") and not state.get("cached_answer"):
            key = cache_key(state["user_id"], state["language"], state["query"],
                            self.store.collection_version)
            self.cache.set(key, {"answer": state.get("answer", ""),
                                 "citations": state.get("citations", []),
                                 "generation_mode": state.get("generation_mode", "")})
        return {"message_id": message_id}

    @staticmethod
    def _fallback(state: RAGState) -> str:
        return FALLBACK_ANSWER_AR if state.get("language") == "ar" else FALLBACK_ANSWER_EN
