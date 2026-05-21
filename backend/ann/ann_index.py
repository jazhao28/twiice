"""
pgvector-backed similarity search.

Embeddings live in the `embedding` column on closet_items; per-user scoping
is a `where user_id = %s` filter instead of a separate index per user.

Connects to Postgres via DATABASE_URL (use the Supabase transaction-mode
pooler — port 6543 — so the connection count stays sane on Cloud Run).
"""

import logging
import os
from typing import List, Optional, Sequence, Tuple

import numpy as np
from pgvector.psycopg import register_vector
from psycopg_pool import ConnectionPool


logger = logging.getLogger(__name__)

DEFAULT_DIMENSION = 512
DEFAULT_MODEL_ID = "clip_vit_b32_openai"

_pool: Optional[ConnectionPool] = None


def _get_pool() -> ConnectionPool:
    global _pool
    if _pool is None:
        conninfo = os.environ.get("DATABASE_URL")
        if not conninfo:
            raise RuntimeError(
                "DATABASE_URL is not set. Use the Supabase transaction pooler URI "
                "(port 6543) from Project Settings → Database."
            )
        _pool = ConnectionPool(
            conninfo=conninfo,
            min_size=1,
            max_size=int(os.environ.get("PG_POOL_MAX", "3")),
            kwargs={"autocommit": True},
            configure=lambda conn: register_vector(conn),
        )
    return _pool


class PgVectorIndex:
    """
    Thin wrapper around closet_items.embedding for similarity search.

    Cosine similarity = 1 - (embedding <=> query). Since CLIP vectors are
    L2-normalized on the way in, this matches what FAISS IndexFlatIP returned.
    """

    def __init__(
        self,
        dimension: int = DEFAULT_DIMENSION,
        model_id: str = DEFAULT_MODEL_ID,
    ):
        self.dimension = dimension
        self.model_id = model_id

    # ── Writes ───────────────────────────────────────────────────

    def add(self, user_id: str, image_id: str, vector: np.ndarray) -> None:
        vec = self._prepare(vector)
        with _get_pool().connection() as conn:
            result = conn.execute(
                """
                update closet_items
                   set embedding = %s,
                       embedding_model = %s,
                       embedding_updated_at = now()
                 where user_id = %s and image_id = %s
                """,
                (vec, self.model_id, user_id, image_id),
            )
            if result.rowcount == 0:
                raise LookupError(
                    f"No closet_items row for user_id={user_id} image_id={image_id}"
                )

    def add_batch(
        self,
        user_id: str,
        items: Sequence[Tuple[str, np.ndarray]],
    ) -> None:
        if not items:
            return
        rows = [
            (self._prepare(vec), self.model_id, user_id, image_id)
            for image_id, vec in items
        ]
        with _get_pool().connection() as conn, conn.cursor() as cur:
            cur.executemany(
                """
                update closet_items
                   set embedding = %s,
                       embedding_model = %s,
                       embedding_updated_at = now()
                 where user_id = %s and image_id = %s
                """,
                rows,
            )

    def delete(self, user_id: str, image_id: str) -> None:
        with _get_pool().connection() as conn:
            conn.execute(
                """
                update closet_items
                   set embedding = null,
                       embedding_model = null,
                       embedding_updated_at = now()
                 where user_id = %s and image_id = %s
                """,
                (user_id, image_id),
            )

    def delete_user(self, user_id: str) -> None:
        with _get_pool().connection() as conn:
            conn.execute(
                """
                update closet_items
                   set embedding = null,
                       embedding_model = null,
                       embedding_updated_at = now()
                 where user_id = %s
                """,
                (user_id,),
            )

    # ── Reads ────────────────────────────────────────────────────

    def query(
        self,
        user_id: str,
        vector: np.ndarray,
        k: int = 5,
    ) -> Tuple[List[str], np.ndarray]:
        vec = self._prepare(vector)
        with _get_pool().connection() as conn:
            rows = conn.execute(
                """
                select image_id, 1 - (embedding <=> %s) as score
                  from closet_items
                 where user_id = %s
                   and embedding is not null
                   and embedding_model = %s
                 order by embedding <=> %s
                 limit %s
                """,
                (vec, user_id, self.model_id, vec, k),
            ).fetchall()

        if not rows:
            return [], np.array([], dtype=np.float32)
        return (
            [r[0] for r in rows],
            np.array([float(r[1]) for r in rows], dtype=np.float32),
        )

    def count(self, user_id: str) -> int:
        with _get_pool().connection() as conn:
            row = conn.execute(
                """
                select count(*) from closet_items
                 where user_id = %s and embedding is not null
                """,
                (user_id,),
            ).fetchone()
        return int(row[0]) if row else 0

    # ── Helpers ──────────────────────────────────────────────────

    def _prepare(self, vector: np.ndarray) -> np.ndarray:
        vec = np.ascontiguousarray(vector, dtype=np.float32).reshape(-1)
        if vec.shape[0] != self.dimension:
            raise ValueError(
                f"Expected {self.dimension}-dim vector, got {vec.shape[0]}"
            )
        return vec
