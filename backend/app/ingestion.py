"""Document ingestion: Docling primary (PDF/DOCX), PyMuPDF fallback.

Plain text/markdown/JSONL/CSV are parsed with the stdlib. Heavy parsers are
lazy-imported; if neither Docling nor PyMuPDF is installed, PDF/DOCX upload
fails with an explicit error (never a fake success).
"""
from __future__ import annotations
import csv, io, json, os, re
from typing import Optional
from .chunking import make_chunks
from .config import Settings
from .logging_config import logger
from .models import Chunk
from .vectorstore import VectorStore


def extract_text(filename: str, data: bytes) -> str:
    ext = os.path.splitext(filename.lower())[1]
    if ext in (".txt", ".md", ".markdown"):
        return data.decode("utf-8", errors="replace")
    if ext == ".csv":
        rows = list(csv.reader(io.StringIO(data.decode("utf-8", errors="replace"))))
        return "\n".join(" | ".join(r) for r in rows)
    if ext in (".pdf", ".docx", ".pptx", ".html"):
        text = _docling_extract(filename, data)
        if text:
            return text
        if ext == ".pdf":
            text = _pymupdf_extract(data)
            if text:
                return text
        raise RuntimeError(
            f"Cannot parse {ext}: install Docling (requirements-ml.txt) or PyMuPDF.")
    raise RuntimeError(f"Unsupported file type: {ext or filename}")


def _docling_extract(filename: str, data: bytes) -> Optional[str]:
    try:
        import tempfile
        from docling.document_converter import DocumentConverter
        suffix = os.path.splitext(filename)[1] or ".pdf"
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp.write(data)
            path = tmp.name
        try:
            result = DocumentConverter().convert(path)
            return result.document.export_to_markdown()
        finally:
            os.unlink(path)
    except Exception as exc:
        logger.warning("docling unavailable/failed: %s", exc)
        return None


def _pymupdf_extract(data: bytes) -> Optional[str]:
    try:
        import fitz  # PyMuPDF
        doc = fitz.open(stream=data, filetype="pdf")
        return "\n\n".join(page.get_text() for page in doc)
    except Exception as exc:
        logger.warning("pymupdf unavailable/failed: %s", exc)
        return None


def load_seed_chunks(path: str) -> list[Chunk]:
    chunks: list[Chunk] = []
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            chunks.append(Chunk(
                id=str(row.get("id") or len(chunks)), text=row.get("text", ""),
                title=row.get("title", "SAB knowledge base"),
                source_urls=row.get("source_urls", []),
                as_of=row.get("as_of", "2026-12-29"),
                language=row.get("language", "en"),
                contains_unverified_or_gap=bool(row.get("contains_unverified_or_gap"))))
    return chunks


def ingest_file(store: VectorStore, settings: Settings, filename: str, data: bytes,
                source_url: str = "", title: str = "") -> int:
    text = extract_text(filename, data)
    if not text.strip():
        raise RuntimeError("No extractable text in document.")
    urls = [source_url] if source_url else sorted(set(re.findall(r"https://www\.sab\.com[^\s);|]*", text)))[:5]
    chunks = make_chunks(
        text, title=title or filename, source_urls=urls,
        chunk_size=settings.chunk_size_tokens, overlap=settings.chunk_overlap_tokens)
    return store.upsert(chunks, embed=settings.embed_on_seed)


def seed_store(store: VectorStore, settings: Settings) -> int:
    path = settings.seed_chunks_path
    candidates = [path,
                  os.path.join(os.path.dirname(__file__), "..", "..", "data", "SAB_RAG_Chunks.jsonl"),
                  os.path.join(os.getcwd(), "data", "SAB_RAG_Chunks.jsonl")]
    for candidate in candidates:
        if candidate and os.path.exists(candidate):
            chunks = load_seed_chunks(candidate)
            # Segment chunks (SME/Corporate/Private/Invest/About) live beside
            # the main seed file and are seeded into the same Qdrant collection.
            seg_path = os.path.join(os.path.dirname(os.path.abspath(candidate)),
                                    "SAB_Segments_Chunks.jsonl")
            if os.path.exists(seg_path):
                seg_chunks = load_seed_chunks(seg_path)
                known = {c.id for c in chunks}
                chunks += [c for c in seg_chunks if c.id not in known]
                logger.info("seed includes %d segment chunks", len(seg_chunks))
            # Only embed/upsert chunks not already in the store/Qdrant, so
            # restarts don't re-embed everything but new segment data lands.
            missing = [c for c in chunks if c.id not in store.chunks]
            if missing:
                count = store.upsert(missing, embed=settings.embed_on_seed)
            else:
                # Still register payloads for BM25 when Qdrant was empty.
                count = store.upsert(chunks, embed=False) if store.count() == 0 else 0
            logger.info("seeded %d new chunks from %s (mode=%s, total=%d)",
                        count, candidate, store.mode, store.count())
            return count
    logger.warning("seed chunks not found (looked in %s)", candidates)
    return 0
