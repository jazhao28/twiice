"""
One-time backfill for the pgvector migration.

Finds every closet_items row whose `embedding` column is empty (or was
written by a different model than the one we're using now), downloads the
S3 image, computes the CLIP vector, and writes it onto the row.

Safe to re-run: only touches rows that still need work, and uses the same
add_item_embedding path that the live upload pipeline uses.

Usage (run from backend/):
    python -m scripts.backfill_embeddings
    python -m scripts.backfill_embeddings --dry-run
    python -m scripts.backfill_embeddings --user-id <uuid>
    python -m scripts.backfill_embeddings --limit 50

Requires the same env vars as the Flask app: DATABASE_URL, SUPABASE_URL,
SUPABASE_KEY, AWS credentials.
"""

from __future__ import annotations

import argparse
import logging
import os
import sys
import time
from pathlib import Path
from typing import Iterator, Optional

from dotenv import load_dotenv

# Load .env from backend/ so the script works from any cwd
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

# Stabilize OpenMP before importing the ML stack (mirrors app/main.py)
os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

from app.services.similarity_service import add_item_embedding  # noqa: E402
from database.supabase_client import supabase  # noqa: E402
from embeddings.extractor import MODEL_ID, load_model  # noqa: E402
from storage.aws_s3 import download_image  # noqa: E402


logger = logging.getLogger("backfill")

PAGE_SIZE = 100


def _fetch_pending_rows(user_id: Optional[str]) -> Iterator[dict]:
    """
    Yield closet_items rows whose embedding is missing or stale.

    Stale = embedding_model differs from the current MODEL_ID. That makes
    the script also serve as the rebuild path after a model upgrade.
    """
    start = 0
    while True:
        end = start + PAGE_SIZE - 1
        q = (
            supabase.table("closet_items")
            .select("image_id, user_id, s3_key, embedding_model")
            .or_(f"embedding_model.is.null,embedding_model.neq.{MODEL_ID}")
            .order("image_id")
            .range(start, end)
        )
        if user_id:
            q = q.eq("user_id", user_id)
        page = q.execute().data or []
        if not page:
            return
        for row in page:
            yield row
        if len(page) < PAGE_SIZE:
            return
        start += PAGE_SIZE


def backfill(
    user_id: Optional[str] = None,
    dry_run: bool = False,
    limit: Optional[int] = None,
) -> dict:
    load_model()  # Pay CLIP load cost once, up front

    counts = {"scanned": 0, "embedded": 0, "skipped": 0, "failed": 0}
    started = time.time()

    for row in _fetch_pending_rows(user_id):
        if limit is not None and counts["scanned"] >= limit:
            break

        counts["scanned"] += 1
        image_id = row["image_id"]
        row_user = row["user_id"]
        s3_key = row.get("s3_key")

        if not s3_key:
            logger.warning("Row user=%s image_id=%s missing s3_key", row_user, image_id)
            counts["skipped"] += 1
            continue

        if dry_run:
            logger.info("[dry-run] would embed user=%s image_id=%s", row_user, image_id)
            counts["embedded"] += 1
            continue

        try:
            image_bytes = download_image(s3_key)
            if not image_bytes:
                logger.warning("S3 download empty for s3_key=%s", s3_key)
                counts["skipped"] += 1
                continue
            add_item_embedding(
                user_id=row_user,
                image_id=image_id,
                image_bytes=image_bytes,
            )
            counts["embedded"] += 1
        except Exception:
            logger.exception("Backfill failed for user=%s image_id=%s", row_user, image_id)
            counts["failed"] += 1

        if counts["scanned"] % 25 == 0:
            logger.info("Progress: %s", counts)

    counts["elapsed_sec"] = round(time.time() - started, 2)
    return counts


def main(argv: Optional[list] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--user-id", default=None, help="Only backfill rows for this user")
    parser.add_argument("--dry-run", action="store_true", help="Log work without writing")
    parser.add_argument("--limit", type=int, default=None, help="Stop after N rows (useful for testing)")
    parser.add_argument("--verbose", "-v", action="store_true")
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )

    summary = backfill(user_id=args.user_id, dry_run=args.dry_run, limit=args.limit)
    logger.info("Backfill complete: %s", summary)
    return 0 if summary["failed"] == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
