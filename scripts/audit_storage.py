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


def fetch_closet_items() -> list[dict]:
    """
    Pull closet_items rows needed for storage auditing.
    """
    supabase = get_supabase_client()
    response = (
        supabase.table("closet_items")
        .select("image_id,user_id,s3_key,thumbnail_key")
        .execute()
    )
    return response.data or []


def extract_expected_s3_keys(rows: list[dict]) -> set[str]:
    keys: set[str] = set()

    for row in rows:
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


def find_rows_with_missing_s3_objects(rows: list[dict], actual_keys: list[str]) -> list[dict]:
    actual_key_set = set(actual_keys)
    dangling_rows: list[dict] = []

    for row in rows:
        missing_fields = []
        for field in ("s3_key", "thumbnail_key"):
            key = row.get(field)
            if key and key not in actual_key_set:
                missing_fields.append(field)

        if missing_fields:
            dangling_rows.append(
                {
                    "image_id": row.get("image_id"),
                    "user_id": row.get("user_id"),
                    "missing_fields": missing_fields,
                    "s3_key": row.get("s3_key"),
                    "thumbnail_key": row.get("thumbnail_key"),
                }
            )

    return dangling_rows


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


def delete_rows_with_missing_s3_objects(dangling_rows: list[dict]) -> int:
    if not dangling_rows:
        return 0

    supabase = get_supabase_client()
    deleted = 0

    for row in dangling_rows:
        (
            supabase.table("closet_items")
            .delete()
            .eq("image_id", row["image_id"])
            .execute()
        )
        logger.info(
            "Deleted Supabase row with missing S3 objects: image_id=%s user_id=%s missing_fields=%s",
            row["image_id"],
            row["user_id"],
            ",".join(row["missing_fields"]),
        )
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
        help="Delete orphaned S3 keys and delete Supabase rows whose S3 objects are missing.",
    )
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    try:
        rows = fetch_closet_items()
        expected_keys = extract_expected_s3_keys(rows)
        actual_keys = list_bucket_keys(prefix="users/")
        orphaned_keys = find_orphaned_keys(expected_keys, actual_keys)
        dangling_rows = find_rows_with_missing_s3_objects(rows, actual_keys)
    except (ClientError, BotoCoreError, Exception) as exc:
        logger.error("Storage audit failed: %s", exc)
        return 1

    logger.info("Supabase closet_items rows: %d", len(rows))
    logger.info("Supabase referenced keys: %d", len(expected_keys))
    logger.info("S3 keys under users/: %d", len(actual_keys))
    logger.info("Orphaned S3 keys: %d", len(orphaned_keys))
    logger.info("Supabase rows with missing S3 objects: %d", len(dangling_rows))

    if orphaned_keys:
        print("Orphaned S3 keys:")
        for key in orphaned_keys:
            print(key)

    if dangling_rows:
        print("Supabase rows with missing S3 objects:")
        for row in dangling_rows:
            print(
                "image_id={image_id} user_id={user_id} missing={missing}".format(
                    image_id=row["image_id"],
                    user_id=row["user_id"],
                    missing=",".join(row["missing_fields"]),
                )
            )

    if args.fix:
        try:
            deleted_orphaned = delete_orphaned_keys(orphaned_keys)
            deleted_rows = delete_rows_with_missing_s3_objects(dangling_rows)
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.error("Failed while applying storage fixes: %s", exc)
            return 1
        logger.info("Deleted orphaned S3 keys: %d", deleted_orphaned)
        logger.info("Deleted Supabase rows with missing S3 objects: %d", deleted_rows)
    else:
        logger.info(
            "Dry run only. Re-run with --fix to delete orphaned S3 objects and dangling Supabase rows."
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
