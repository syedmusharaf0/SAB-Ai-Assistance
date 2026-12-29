"""Paragraph-based pre-split + RecursiveCharacterTextSplitter (512/80 tokens).

Token counting uses a regex tokeniser approximation (words + punctuation),
which also covers Arabic script; if LangChain's splitter is installed it is
used with this length function, otherwise an equivalent recursive splitter
implemented here is used. No torch required.
"""
from __future__ import annotations
import hashlib, re
from .models import Chunk

TOKEN_RE = re.compile(r"\w+|[^\w\s]", re.UNICODE)


def count_tokens(text: str) -> int:
    return len(TOKEN_RE.findall(text or ""))


def _split_recursive(text: str, size: int, overlap: int) -> list[str]:
    if count_tokens(text) <= size:
        return [text] if text.strip() else []
    for sep in ("\n\n", "\n", ". ", "، ", " "):
        if sep in text:
            parts, cur = [], ""
            for piece in text.split(sep):
                cand = (cur + sep + piece) if cur else piece
                if count_tokens(cand) <= size:
                    cur = cand
                else:
                    if cur:
                        parts.append(cur)
                    if count_tokens(piece) > size:
                        parts.extend(_split_recursive(piece, size, overlap))
                        cur = ""
                    else:
                        cur = piece
            if cur:
                parts.append(cur)
            if len(parts) > 1:
                return _apply_overlap(parts, overlap)
    # Hard token window fallback (very long unbroken text).
    toks = TOKEN_RE.findall(text)
    step = max(1, size - overlap)
    return [" ".join(toks[i:i + size]) for i in range(0, len(toks), step)]


def _apply_overlap(parts: list[str], overlap: int) -> list[str]:
    if overlap <= 0 or len(parts) < 2:
        return parts
    out = [parts[0]]
    for prev, cur in zip(parts, parts[1:]):
        tail = TOKEN_RE.findall(prev)[-overlap:]
        out.append((" ".join(tail) + " " + cur).strip() if tail else cur)
    return out


def split_text(text: str, chunk_size: int = 512, overlap: int = 80) -> list[str]:
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text or "") if p.strip()]
    pieces: list[str] = []
    buf = ""
    for para in paragraphs:
        if count_tokens(buf) + count_tokens(para) <= chunk_size:
            buf = (buf + "\n\n" + para) if buf else para
        else:
            if buf:
                pieces.append(buf)
            if count_tokens(para) > chunk_size:
                pieces.extend(_langchain_or_recursive(para, chunk_size, overlap))
                buf = ""
            else:
                buf = para
    if buf:
        pieces.append(buf)
    return _apply_overlap(pieces, overlap) if len(pieces) > 1 else pieces


def _langchain_or_recursive(text: str, size: int, overlap: int) -> list[str]:
    try:
        from langchain_text_splitters import RecursiveCharacterTextSplitter
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=size, chunk_overlap=overlap, length_function=count_tokens,
            separators=["\n\n", "\n", ". ", "، ", " ", ""])
        return splitter.split_text(text)
    except Exception:
        return _split_recursive(text, size, overlap)


def make_chunks(text: str, title: str = "", source_urls: list[str] | None = None,
                as_of: str = "2026-12-29", language: str = "en",
                chunk_size: int = 512, overlap: int = 80) -> list[Chunk]:
    chunks = []
    for i, piece in enumerate(split_text(text, chunk_size, overlap)):
        cid = hashlib.sha1(f"{title}|{i}|{piece[:120]}".encode()).hexdigest()[:16]
        chunks.append(Chunk(
            id=cid, text=piece, title=title or "SAB document",
            source_urls=source_urls or [], as_of=as_of, language=language,
            contains_unverified_or_gap=bool(re.search(r"UNVERIFIED|\bGAP\b", piece))))
    return chunks
