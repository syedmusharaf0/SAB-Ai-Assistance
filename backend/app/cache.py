"""Permission-aware answer cache: Redis when configured, in-memory TTL else.

Cache key includes user_id + language + normalised query + collection
version, so one user's cached answer is never served to another user and
ingestion (version bump) invalidates stale answers.
"""
from __future__ import annotations
import hashlib, json, re, time
from typing import Any, Optional
from .logging_config import logger


def cache_key(user_id: str, language: str, query: str, collection_version: int) -> str:
    normalised = re.sub(r"\s+", " ", query.lower().strip())
    digest = hashlib.sha256(
        f"{user_id}|{language}|{normalised}|v{collection_version}".encode()).hexdigest()
    return f"sab_rag:answer:{digest}"


class AnswerCache:
    def __init__(self, redis_url: str = "", ttl_seconds: int = 3600):
        self.ttl = ttl_seconds
        self._memory: dict[str, tuple[float, Any]] = {}
        self._redis = None
        self.redis_error: Optional[str] = None
        if redis_url:
            try:
                import redis
                self._redis = redis.Redis.from_url(redis_url, decode_responses=True,
                                                   socket_connect_timeout=2, socket_timeout=3, retry_on_timeout=False)
                self._redis.ping()
            except Exception as exc:
                self.redis_error = f"{type(exc).__name__}: {exc}"
                logger.warning("redis cache unavailable, in-memory: %s", self.redis_error)
                self._redis = None

    @property
    def mode(self) -> str:
        return "redis" if self._redis is not None else "in-memory"

    def get(self, key: str) -> Optional[dict]:
        try:
            if self._redis is not None:
                raw = self._redis.get(key)
                return json.loads(raw) if raw else None
        except Exception as exc:
            logger.warning("cache get failed: %s", exc)
            return None
        entry = self._memory.get(key)
        if entry and entry[0] > time.time():
            return entry[1]
        self._memory.pop(key, None)
        return None

    def set(self, key: str, value: dict) -> None:
        try:
            if self._redis is not None:
                self._redis.setex(key, self.ttl, json.dumps(value, ensure_ascii=False))
                return
        except Exception as exc:
            logger.warning("cache set failed: %s", exc)
        self._memory[key] = (time.time() + self.ttl, value)
