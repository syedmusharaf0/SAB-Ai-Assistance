"""Configuration via pydantic-settings (.env), with a stdlib fallback.

Core app must import with only lightweight deps, so if pydantic-settings is
absent we read the same env vars with os.environ. Secrets are never logged.
"""
from __future__ import annotations
import os
from functools import lru_cache

try:
    from pydantic_settings import BaseSettings, SettingsConfigDict

    class Settings(BaseSettings):
        model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")
        app_name: str = "SAB Advanced RAG"
        app_version: str = "1.0.0"
        environment: str = "development"
        # LLM
        groq_api_key: str = ""
        groq_model: str = "llama-3.3-70b-versatile"
        groq_temperature: float = 0.1
        groq_max_tokens: int = 1024
        # Embeddings
        embedding_provider: str = "gemini"  # gemini | local (bge-m3)
        embedding_model: str = "gemini-embedding-001"
        embedding_device: str = "cpu"
        embedding_batch_size: int = 16
        embedding_dim: int = 768
        gemini_api_key: str = ""
        embed_on_seed: bool = True
        # Qdrant
        qdrant_url: str = ""
        qdrant_api_key: str = ""
        qdrant_local_path: str = ""
        qdrant_collection: str = "sab_knowledge"
        # Redis / sessions / cache
        redis_url: str = ""
        session_db_path: str = "data/sessions.db"
        cache_ttl_seconds: int = 3600
        # Auth
        jwt_secret: str = "dev-only-change-me"
        jwt_expiry_hours: int = 24
        admin_api_key: str = ""
        allow_anonymous: bool = True
        # Chunking / retrieval
        chunk_size_tokens: int = 512
        chunk_overlap_tokens: int = 80
        retrieval_top_k: int = 20
        rerank_top_k: int = 5
        rrf_k: int = 60
        relevance_threshold: float = 0.08
        memory_window: int = 8  # previous exchanges remembered
        # Misc
        cors_origins: str = "http://localhost:3000"
        rate_limit_per_minute: int = 60
        auto_seed: bool = True
        seed_chunks_path: str = "../data/SAB_RAG_Chunks.jsonl"
        log_level: str = "INFO"

except Exception:  # pragma: no cover - fallback when pydantic-settings missing
    from pydantic import BaseModel

    def _b(v: str, d: bool) -> bool:
        return v.lower() in ("1", "true", "yes") if v else d

    class Settings(BaseModel):  # type: ignore[no-redef]
        app_name: str = os.getenv("APP_NAME", "SAB Advanced RAG")
        app_version: str = os.getenv("APP_VERSION", "1.0.0")
        environment: str = os.getenv("ENVIRONMENT", "development")
        groq_api_key: str = os.getenv("GROQ_API_KEY", "")
        groq_model: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
        groq_temperature: float = float(os.getenv("GROQ_TEMPERATURE", "0.1"))
        groq_max_tokens: int = int(os.getenv("GROQ_MAX_TOKENS", "1024"))
        embedding_provider: str = os.getenv("EMBEDDING_PROVIDER", "gemini")
        embedding_model: str = os.getenv("EMBEDDING_MODEL", "gemini-embedding-001")
        embedding_device: str = os.getenv("EMBEDDING_DEVICE", "cpu")
        embedding_batch_size: int = int(os.getenv("EMBEDDING_BATCH_SIZE", "16"))
        embedding_dim: int = int(os.getenv("EMBEDDING_DIM", "768"))
        gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
        embed_on_seed: bool = _b(os.getenv("EMBED_ON_SEED", ""), True)
        qdrant_url: str = os.getenv("QDRANT_URL", "")
        qdrant_api_key: str = os.getenv("QDRANT_API_KEY", "")
        qdrant_local_path: str = os.getenv("QDRANT_LOCAL_PATH", "")
        qdrant_collection: str = os.getenv("QDRANT_COLLECTION", "sab_knowledge")
        redis_url: str = os.getenv("REDIS_URL", "")
        session_db_path: str = os.getenv("SESSION_DB_PATH", "data/sessions.db")
        cache_ttl_seconds: int = int(os.getenv("CACHE_TTL_SECONDS", "3600"))
        jwt_secret: str = os.getenv("JWT_SECRET", "dev-only-change-me")
        jwt_expiry_hours: int = int(os.getenv("JWT_EXPIRY_HOURS", "24"))
        admin_api_key: str = os.getenv("ADMIN_API_KEY", "")
        allow_anonymous: bool = _b(os.getenv("ALLOW_ANONYMOUS", ""), True)
        chunk_size_tokens: int = int(os.getenv("CHUNK_SIZE_TOKENS", "512"))
        chunk_overlap_tokens: int = int(os.getenv("CHUNK_OVERLAP_TOKENS", "80"))
        retrieval_top_k: int = int(os.getenv("RETRIEVAL_TOP_K", "20"))
        rerank_top_k: int = int(os.getenv("RERANK_TOP_K", "5"))
        rrf_k: int = int(os.getenv("RRF_K", "60"))
        relevance_threshold: float = float(os.getenv("RELEVANCE_THRESHOLD", "0.08"))
        memory_window: int = int(os.getenv("MEMORY_WINDOW", "8"))
        cors_origins: str = os.getenv("CORS_ORIGINS", "http://localhost:3000")
        rate_limit_per_minute: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "60"))
        auto_seed: bool = _b(os.getenv("AUTO_SEED", ""), True)
        seed_chunks_path: str = os.getenv("SEED_CHUNKS_PATH", "../data/SAB_RAG_Chunks.jsonl")
        log_level: str = os.getenv("LOG_LEVEL", "INFO")


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    # Accept common alias env names (e.g. QDRANT_Cluster_Endpoint from the
    # Qdrant Cloud dashboard) so a naming variant never silently disables
    # Qdrant storage.
    if not settings.qdrant_url:
        settings.qdrant_url = (os.getenv("QDRANT_Cluster_Endpoint", "")
                               or os.getenv("QDRANT_CLUSTER_ENDPOINT", "")
                               or os.getenv("QDRANT_ENDPOINT", ""))
    if not settings.qdrant_api_key:
        settings.qdrant_api_key = (os.getenv("QDRANT_API_Key", "")
                                   or os.getenv("QDRANT_APIKEY", ""))
    return settings


FALLBACK_ANSWER_EN = (
    "I couldn't verify this information from SAB's official resources. "
    "Please contact SAB customer support for further assistance."
)
FALLBACK_ANSWER_AR = (
    "لم أتمكن من التحقق من هذه المعلومات من موارد SAB الرسمية. "
    "يرجى التواصل مع خدمة عملاء SAB للحصول على مزيد من المساعدة."
)
