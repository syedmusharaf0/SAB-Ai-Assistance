"""Session + conversation store: Redis when configured, SQLite fallback.

Sessions carry their owner user_id; routes enforce token/session-owner match
on every access (authenticated user isolation).
"""
from __future__ import annotations
import json, os, sqlite3, threading, time, uuid
from typing import Any, Optional
from .logging_config import logger


class SessionStore:
    def __init__(self, redis_url: str = "", db_path: str = "data/sessions.db"):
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
                logger.warning("redis sessions unavailable, sqlite: %s", self.redis_error)
                self._redis = None
        self._lock = threading.Lock()
        self._db: Optional[sqlite3.Connection] = None
        if self._redis is None:
            if db_path != ":memory:":
                os.makedirs(os.path.dirname(db_path) or ".", exist_ok=True)
            self._db = sqlite3.connect(db_path, check_same_thread=False)
            self._db.execute(
                "CREATE TABLE IF NOT EXISTS sessions (session_id TEXT PRIMARY KEY, "
                "user_id TEXT, language TEXT, created_at REAL)")
            self._db.execute(
                "CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, session_id TEXT, "
                "role TEXT, content TEXT, citations TEXT, created_at REAL)")
            self._db.execute(
                "CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, session_id TEXT, "
                "message_id TEXT, rating INTEGER, comment TEXT, created_at REAL)")
            self._db.commit()

    @property
    def mode(self) -> str:
        return "redis" if self._redis is not None else "sqlite"

    def create_session(self, user_id: str, language: str) -> str:
        session_id = uuid.uuid4().hex
        record = {"session_id": session_id, "user_id": user_id,
                  "language": language, "created_at": time.time()}
        if self._redis is not None:
            self._redis.set(f"sab_rag:session:{session_id}", json.dumps(record))
        else:
            with self._lock:
                self._db.execute("INSERT INTO sessions VALUES (?,?,?,?)",
                                 (session_id, user_id, language, record["created_at"]))
                self._db.commit()
        return session_id

    def get_session(self, session_id: str) -> Optional[dict[str, Any]]:
        if self._redis is not None:
            raw = self._redis.get(f"sab_rag:session:{session_id}")
            return json.loads(raw) if raw else None
        with self._lock:
            row = self._db.execute(
                "SELECT session_id,user_id,language,created_at FROM sessions WHERE session_id=?",
                (session_id,)).fetchone()
        if not row:
            return None
        return {"session_id": row[0], "user_id": row[1], "language": row[2], "created_at": row[3]}

    def delete_session(self, session_id: str) -> bool:
        if self.get_session(session_id) is None:
            return False
        if self._redis is not None:
            self._redis.delete(f"sab_rag:session:{session_id}",
                               f"sab_rag:history:{session_id}")
        else:
            with self._lock:
                self._db.execute("DELETE FROM messages WHERE session_id=?", (session_id,))
                self._db.execute("DELETE FROM sessions WHERE session_id=?", (session_id,))
                self._db.commit()
        return True

    def add_message(self, session_id: str, role: str, content: str,
                    citations: Optional[list] = None) -> str:
        message_id = uuid.uuid4().hex
        record = {"id": message_id, "role": role, "content": content,
                  "citations": citations or [], "created_at": time.time()}
        if self._redis is not None:
            self._redis.rpush(f"sab_rag:history:{session_id}", json.dumps(record, ensure_ascii=False))
        else:
            with self._lock:
                self._db.execute("INSERT INTO messages VALUES (?,?,?,?,?,?)",
                                 (message_id, session_id, role, content,
                                  json.dumps(citations or []), record["created_at"]))
                self._db.commit()
        return message_id

    def history(self, session_id: str, limit: int = 50) -> list[dict[str, Any]]:
        if self._redis is not None:
            rows = self._redis.lrange(f"sab_rag:history:{session_id}", -limit, -1)
            return [json.loads(r) for r in rows]
        with self._lock:
            rows = self._db.execute(
                "SELECT id,role,content,citations,created_at FROM messages "
                "WHERE session_id=? ORDER BY created_at DESC LIMIT ?",
                (session_id, limit)).fetchall()
        return [{"id": r[0], "role": r[1], "content": r[2],
                 "citations": json.loads(r[3] or "[]"), "created_at": r[4]}
                for r in reversed(rows)]

    def add_feedback(self, session_id: str, message_id: Optional[str],
                     rating: int, comment: Optional[str]) -> str:
        feedback_id = uuid.uuid4().hex
        if self._redis is not None:
            self._redis.rpush("sab_rag:feedback", json.dumps(
                {"id": feedback_id, "session_id": session_id, "message_id": message_id,
                 "rating": rating, "comment": comment, "created_at": time.time()}))
        else:
            with self._lock:
                self._db.execute("INSERT INTO feedback VALUES (?,?,?,?,?,?)",
                                 (feedback_id, session_id, message_id, rating, comment, time.time()))
                self._db.commit()
        return feedback_id
