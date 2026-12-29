#!/usr/bin/env python3
"""CLI ingestion.

Usage (from backend/):
  python scripts/ingest.py                      # seed ../data/SAB_RAG_Chunks.jsonl
  python scripts/ingest.py --file doc.pdf --source-url https://www.sab.com/...
  EMBED_ON_SEED=true python scripts/ingest.py   # also compute bge-m3 vectors
"""
from __future__ import annotations
import argparse, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.config import get_settings
from app.embeddings import Embedder
from app.ingestion import ingest_file, seed_store
from app.vectorstore import VectorStore


def main() -> int:
    parser = argparse.ArgumentParser(description="Ingest documents into the SAB RAG store")
    parser.add_argument("--file", help="PDF/DOCX/MD/TXT/CSV file to ingest")
    parser.add_argument("--source-url", default="")
    parser.add_argument("--title", default="")
    args = parser.parse_args()
    settings = get_settings()
    store = VectorStore(settings, Embedder(settings.embedding_model, settings.embedding_device))
    if args.file:
        with open(args.file, "rb") as fh:
            count = ingest_file(store, settings, os.path.basename(args.file),
                                fh.read(), source_url=args.source_url, title=args.title)
    else:
        count = seed_store(store, settings)
    print(f"ingested={count} collection_count={store.count()} mode={store.mode} "
          f"version={store.collection_version}")
    return 0 if count else 1


if __name__ == "__main__":
    raise SystemExit(main())
