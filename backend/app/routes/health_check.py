from datetime import datetime, timezone
import logging

from botocore.exceptions import BotoCoreError, ClientError
from flask import Blueprint, jsonify

from database.supabase_client import supabase
from storage.aws_s3 import BUCKET_NAME, get_s3_client


logger = logging.getLogger(__name__)

health_bp = Blueprint("health", __name__)


def check_database_connectivity() -> dict:
    """
    Verify Supabase/Postgres is reachable with a lightweight metadata query.
    """
    try:
        supabase.table("closet_items").select("image_id").limit(1).execute()
        return {"status": "healthy"}
    except Exception as exc:
        logger.error("Database health check failed: %s", exc)
        return {"status": "unhealthy", "error": str(exc)}


def check_s3_connectivity() -> dict:
    """
    Verify S3 credentials and bucket access by listing a single object.
    """
    try:
        get_s3_client().list_objects_v2(Bucket=BUCKET_NAME, Prefix="users/", MaxKeys=1)
        return {"status": "healthy", "bucket": BUCKET_NAME}
    except (ClientError, BotoCoreError, Exception) as exc:
        logger.error("S3 health check failed for bucket %s: %s", BUCKET_NAME, exc)
        return {"status": "unhealthy", "bucket": BUCKET_NAME, "error": str(exc)}


@health_bp.route("/health", methods=["GET"])
def health():
    timestamp = datetime.now(timezone.utc).isoformat()
    db_status = check_database_connectivity()
    s3_status = check_s3_connectivity()

    healthy = db_status["status"] == "healthy" and s3_status["status"] == "healthy"
    status_code = 200 if healthy else 503

    return (
        jsonify(
            {
                "status": "healthy" if healthy else "unhealthy",
                "timestamp": timestamp,
                "checks": {
                    "database": db_status,
                    "s3": s3_status,
                },
            }
        ),
        status_code,
    )
