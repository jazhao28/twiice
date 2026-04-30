#!/usr/bin/env python3
import argparse
import logging
import sys
from pathlib import Path

from botocore.exceptions import BotoCoreError, ClientError
from dotenv import load_dotenv


ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

load_dotenv(ROOT_DIR / ".env")
load_dotenv(BACKEND_DIR / ".env")


logger = logging.getLogger("audit_storage")


def get_supabase_client():
    from database.supabase_client import supabase

    return supabase


def get_s3_dependencies():
    from storage.aws_s3 import BUCKET_NAME, get_s3_client

    return BUCKET_NAME, get_s3_client


def fetch_expected_s3_keys() -> set[str]:
    """
    Pull all S3 object keys referenced by closet_items rows.
    """
    supabase = get_supabase_client()
    response = supabase.table("closet_items").select("s3_key,thumbnail_key").execute()
    keys: set[str] = set()

    for row in response.data or []:
        for field in ("s3_key", "thumbnail_key"):
            value = row.get(field)
            if value:
                keys.add(value)

    return keys


def list_bucket_keys(prefix: str = "users/") -> list[str]:
    """
    List all S3 objects under the user-managed prefix.
    """
    bucket_name, get_s3_client = get_s3_dependencies()
    s3 = get_s3_client()
    paginator = s3.get_paginator("list_objects_v2")
    keys: list[str] = []

    for page in paginator.paginate(Bucket=bucket_name, Prefix=prefix):
        for obj in page.get("Contents", []):
            key = obj.get("Key")
            if key and not key.endswith("/") and key != prefix:
                keys.append(key)

    return keys


def find_orphaned_keys(expected_keys: set[str], actual_keys: list[str]) -> list[str]:
    return sorted(set(actual_keys) - expected_keys)


def delete_orphaned_keys(orphaned_keys: list[str]) -> int:
    if not orphaned_keys:
        return 0

    bucket_name, get_s3_client = get_s3_dependencies()
    s3 = get_s3_client()
    deleted = 0

    for key in orphaned_keys:
        s3.delete_object(Bucket=bucket_name, Key=key)
        logger.info("Deleted orphaned S3 object: %s", key)
        deleted += 1

    return deleted


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Audit S3 objects under users/ against Supabase closet_items metadata.",
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--dry-run",
        action="store_true",
        help="List orphaned S3 keys without deleting anything.",
    )
    mode.add_argument(
        "--fix",
        action="store_true",
        help="Delete orphaned S3 keys from the bucket.",
    )
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    try:
        expected_keys = fetch_expected_s3_keys()
        actual_keys = list_bucket_keys(prefix="users/")
        orphaned_keys = find_orphaned_keys(expected_keys, actual_keys)
    except (ClientError, BotoCoreError, Exception) as exc:
        logger.error("Storage audit failed: %s", exc)
        return 1

    logger.info("Supabase referenced keys: %d", len(expected_keys))
    logger.info("S3 keys under users/: %d", len(actual_keys))
    logger.info("Orphaned S3 keys: %d", len(orphaned_keys))

    if orphaned_keys:
        for key in orphaned_keys:
            print(key)

    if args.fix:
        try:
            deleted = delete_orphaned_keys(orphaned_keys)
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.error("Failed while deleting orphaned keys: %s", exc)
            return 1
        logger.info("Deleted orphaned S3 keys: %d", deleted)
    else:
        logger.info("Dry run only. Re-run with --fix to delete orphaned objects.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
