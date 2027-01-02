"""API request/response models and internal document types."""
from __future__ import annotations
from dataclasses import dataclass, field
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


@dataclass
class Chunk:
    id: str
    text: str
    title: str = ""
    source_urls: list[str] = field(default_factory=list)
    as_of: str = "2026-12-29"
    language: str = "en"
    contains_unverified_or_gap: bool = False
    vector: Optional[list[float]] = None
    score: float = 0.0
    metadata: dict[str, Any] = field(default_factory=dict)

    def payload(self) -> dict[str, Any]:
        return {
            "chunk_id": self.id, "text": self.text, "title": self.title,
            "source_urls": self.source_urls, "as_of": self.as_of,
            "language": self.language,
            "contains_unverified_or_gap": self.contains_unverified_or_gap,
            **self.metadata,
        }


class SessionCreate(BaseModel):
    user_id: Optional[str] = Field(default=None, max_length=128)
    language: Literal["en", "ar"] = "en"


class SessionResponse(BaseModel):
    session_id: str
    access_token: str
    token_type: str = "bearer"
    user_id: str
    language: str


class QueryRequest(BaseModel):
    session_id: str
    query: Optional[str] = Field(default=None, max_length=4000)
    message: Optional[str] = Field(default=None, max_length=4000)
    language: Literal["en", "ar"] = "en"
    stream: bool = False
    segment: str = "personal"  # personal|sme|corporate|private|invest|about

    @property
    def text(self) -> str:
        return (self.query or self.message or "").strip()


class Citation(BaseModel):
    title: str
    url: str
    snippet: str
    score: float


class QueryResponse(BaseModel):
    answer: str
    citations: list[Citation] = []
    session_id: str
    language: str
    grounded: bool
    latency_ms: float
    cached: bool = False
    message_id: Optional[str] = None
    retrieval_mode: str = ""
    generation_mode: str = ""


class FeedbackRequest(BaseModel):
    session_id: str
    message_id: Optional[str] = None
    rating: int = Field(ge=1, le=5)
    comment: Optional[str] = Field(default=None, max_length=2000)
