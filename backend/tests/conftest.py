"""
Shared fixtures for the pgvector test suite.

Goals:
- Don't connect to real Postgres, Supabase, S3, or load CLIP weights.
- Provide a FakePgVectorStore that mimics the SQL semantics of the live
  PgVectorIndex so we can exercise the upload + similarity pipelines.
"""

from __future__ import annotations

import os
import sys
from collections import defaultdict
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import pytest


# Make sure backend/ is on sys.path so `import ann.ann_index` etc. work
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


# ── Env stubs (must be set BEFORE app modules are imported) ──────────

os.environ.setdefault("DATABASE_URL", "postgresql://stub:stub@localhost:5432/stub")
os.environ.setdefault("SUPABASE_URL", "http://stub.supabase.co")
os.environ.setdefault("SUPABASE_KEY", "stub-key")
os.environ.setdefault("JWT_SECRET_KEY", "stub-jwt")


# ── In-memory fake of the PgVectorIndex SQL semantics ────────────────


class FakePgVectorStore:
    """
    Mimics the closet_items.embedding column behavior in memory.

    Stores one row per (user_id, image_id) and supports cosine similarity
    search the same way the real pgvector query does.
    """

    def __init__(self):
        # (user_id, image_id) -> {"vector": ndarray, "model": str}
        self._rows: Dict[Tuple[str, str], dict] = {}
        # (user_id, image_id) -> bool that the row exists in closet_items.
        # Mirrors the precondition that add() updates a row that must
        # already have been inserted by the upload pipeline.
        self._row_exists: Dict[Tuple[str, str], bool] = defaultdict(bool)

    # Test setup helpers (not part of the production API)
    def seed_row(self, user_id: str, image_id: str) -> None:
        self._row_exists[(user_id, image_id)] = True

    def has_embedding(self, user_id: str, image_id: str) -> bool:
        return (user_id, image_id) in self._rows

    def get_vector(self, user_id: str, image_id: str) -> Optional[np.ndarray]:
        entry = self._rows.get((user_id, image_id))
        return entry["vector"] if entry else None

    # PgVectorIndex-shaped API the production code calls
    def add(self, user_id: str, image_id: str, vector: np.ndarray) -> None:
        if not self._row_exists[(user_id, image_id)]:
            # Matches PgVectorIndex.add raising on rowcount == 0
            raise LookupError(
                f"No closet_items row for user_id={user_id} image_id={image_id}"
            )
        self._rows[(user_id, image_id)] = {
            "vector": np.asarray(vector, dtype=np.float32),
            "model": "clip_vit_b32_openai",
        }

    def add_batch(self, user_id, items):
        for image_id, vec in items:
            self.add(user_id, image_id, vec)

    def query(
        self,
        user_id: str,
        vector: np.ndarray,
        k: int = 5,
    ) -> Tuple[List[str], np.ndarray]:
        q = np.asarray(vector, dtype=np.float32)
        q_norm = q / (np.linalg.norm(q) + 1e-12)

        scored = []
        for (uid, image_id), entry in self._rows.items():
            if uid != user_id:
                continue
            v = entry["vector"]
            v_norm = v / (np.linalg.norm(v) + 1e-12)
            score = float(np.dot(q_norm, v_norm))
            scored.append((image_id, score))

        scored.sort(key=lambda x: -x[1])
        scored = scored[:k]
        if not scored:
            return [], np.array([], dtype=np.float32)
        ids = [s[0] for s in scored]
        scores = np.array([s[1] for s in scored], dtype=np.float32)
        return ids, scores

    def delete(self, user_id: str, image_id: str) -> None:
        self._rows.pop((user_id, image_id), None)

    def delete_user(self, user_id: str) -> None:
        for key in list(self._rows.keys()):
            if key[0] == user_id:
                del self._rows[key]


# ── Pytest fixtures ───────────────────────────────────────────────────


@pytest.fixture
def fake_store():
    return FakePgVectorStore()


@pytest.fixture
def stub_embeddings(monkeypatch):
    """
    Replace CLIP image/text embedding calls with deterministic stand-ins.

    Image bytes b"red"  -> [1, 0, 0, ...]
    Image bytes b"blue" -> [0, 1, 0, ...]
    Text  "red"         -> [1, 0, 0, ...]
    Text  "blue"        -> [0, 1, 0, ...]
    Anything else       -> random-but-stable vector seeded by the input.
    """
    DIM = 512

    def _vec_for(seed: bytes | str) -> np.ndarray:
        if isinstance(seed, str):
            seed_bytes = seed.encode()
        else:
            seed_bytes = bytes(seed)
        if seed_bytes == b"red":
            v = np.zeros(DIM, dtype=np.float32); v[0] = 1.0; return v
        if seed_bytes == b"blue":
            v = np.zeros(DIM, dtype=np.float32); v[1] = 1.0; return v
        if seed_bytes == b"green":
            v = np.zeros(DIM, dtype=np.float32); v[2] = 1.0; return v
        # Stable hash → deterministic vector
        rng = np.random.default_rng(abs(hash(seed_bytes)) % (2**32))
        v = rng.standard_normal(DIM).astype(np.float32)
        return v / (np.linalg.norm(v) + 1e-12)

    def fake_get_image_embedding(image_bytes: bytes) -> np.ndarray:
        return _vec_for(image_bytes)

    def fake_get_text_embedding(text: str) -> np.ndarray:
        return _vec_for(text)

    # Patch at every import site the production code touches
    import embeddings.extractor as extractor_mod
    import app.services.similarity_service as sim_mod

    monkeypatch.setattr(extractor_mod, "get_image_embedding", fake_get_image_embedding)
    monkeypatch.setattr(extractor_mod, "get_text_embedding", fake_get_text_embedding)
    monkeypatch.setattr(sim_mod, "get_image_embedding", fake_get_image_embedding)
    monkeypatch.setattr(sim_mod, "get_text_embedding", fake_get_text_embedding)
    return {"image": fake_get_image_embedding, "text": fake_get_text_embedding}


@pytest.fixture
def wired_index(monkeypatch, fake_store):
    """
    Swap the module-level `index` in similarity_service for the in-memory fake.
    Use this when you want to exercise add_item_embedding / find_similar_items
    end-to-end without hitting Postgres.
    """
    import app.services.similarity_service as sim_mod
    monkeypatch.setattr(sim_mod, "index", fake_store)
    return fake_store


# ── Mock pool for PgVectorIndex unit tests ───────────────────────────


class _MockResult:
    def __init__(self, rows=None, rowcount=1):
        self._rows = rows or []
        self.rowcount = rowcount

    def fetchall(self):
        return self._rows

    def fetchone(self):
        return self._rows[0] if self._rows else None


class _MockCursor:
    def __init__(self, calls):
        self._calls = calls

    def executemany(self, sql, params_seq):
        self._calls.append(("executemany", sql, list(params_seq)))

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False


class _MockConn:
    def __init__(self, calls, result_factory):
        self._calls = calls
        self._result_factory = result_factory

    def execute(self, sql, params=None):
        self._calls.append(("execute", sql, params))
        return self._result_factory(sql, params)

    def cursor(self):
        return _MockCursor(self._calls)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False


class MockPool:
    """Records every execute/executemany call for assertions."""

    def __init__(self, result_factory=None):
        self.calls: List[Tuple[str, str, object]] = []
        self._result_factory = result_factory or (lambda _sql, _params: _MockResult())

    def set_result(self, rows=None, rowcount=1):
        self._result_factory = lambda _sql, _params: _MockResult(rows=rows, rowcount=rowcount)

    def connection(self):
        return _MockConn(self.calls, self._result_factory)


@pytest.fixture
def mock_pool(monkeypatch):
    pool = MockPool()
    import ann.ann_index as ann_mod
    monkeypatch.setattr(ann_mod, "_get_pool", lambda: pool)
    # Also reset the cached pool so a stale one from another test doesn't bleed in
    monkeypatch.setattr(ann_mod, "_pool", None)
    return pool
