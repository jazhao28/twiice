"""
Unit tests for PgVectorIndex: verify the new code issues the right SQL with
the right parameters. Uses MockPool to capture every execute/executemany.
"""

from __future__ import annotations

import numpy as np
import pytest

from ann.ann_index import (
    DEFAULT_DIMENSION,
    DEFAULT_MODEL_ID,
    PgVectorIndex,
)


def _unit(dim=DEFAULT_DIMENSION):
    v = np.zeros(dim, dtype=np.float32)
    v[0] = 1.0
    return v


def test_add_issues_update_with_vector_user_image(mock_pool):
    idx = PgVectorIndex()
    idx.add(user_id="u1", image_id="abc", vector=_unit())

    assert len(mock_pool.calls) == 1
    op, sql, params = mock_pool.calls[0]
    assert op == "execute"
    assert "update closet_items" in sql.lower()
    assert "set embedding = %s" in sql.lower()
    vector, model_id, user_id, image_id = params
    assert isinstance(vector, np.ndarray)
    assert vector.shape == (DEFAULT_DIMENSION,)
    assert model_id == DEFAULT_MODEL_ID
    assert user_id == "u1"
    assert image_id == "abc"


def test_add_raises_when_row_missing(mock_pool):
    mock_pool.set_result(rowcount=0)
    idx = PgVectorIndex()
    with pytest.raises(LookupError, match="No closet_items row"):
        idx.add(user_id="u1", image_id="missing", vector=_unit())


def test_add_rejects_wrong_dimension(mock_pool):
    idx = PgVectorIndex()
    with pytest.raises(ValueError, match="Expected 512-dim"):
        idx.add(user_id="u1", image_id="abc", vector=np.zeros(10, dtype=np.float32))


def test_query_returns_image_ids_and_scores(mock_pool):
    # Postgres returns (image_id, score) tuples — score is already
    # 1 - cosine_distance, i.e. cosine similarity.
    mock_pool.set_result(rows=[("img_a", 0.91), ("img_b", 0.42)])
    idx = PgVectorIndex()

    ids, scores = idx.query(user_id="u1", vector=_unit(), k=5)

    assert ids == ["img_a", "img_b"]
    assert isinstance(scores, np.ndarray)
    np.testing.assert_allclose(scores, [0.91, 0.42], rtol=1e-5)

    op, sql, params = mock_pool.calls[0]
    sql_l = sql.lower()
    assert "select image_id" in sql_l
    assert "1 - (embedding <=> %s)" in sql_l
    assert "where user_id = %s" in sql_l
    assert "embedding is not null" in sql_l
    assert "order by embedding <=> %s" in sql_l
    assert "limit %s" in sql_l
    # 5 params: query vec, user_id, model_id, query vec, k
    assert len(params) == 5
    assert params[1] == "u1"
    assert params[2] == DEFAULT_MODEL_ID
    assert params[4] == 5


def test_query_returns_empty_when_no_rows(mock_pool):
    mock_pool.set_result(rows=[])
    idx = PgVectorIndex()
    ids, scores = idx.query(user_id="u1", vector=_unit(), k=5)
    assert ids == []
    assert scores.size == 0


def test_delete_clears_embedding(mock_pool):
    idx = PgVectorIndex()
    idx.delete(user_id="u1", image_id="abc")

    op, sql, params = mock_pool.calls[0]
    sql_l = sql.lower()
    assert "update closet_items" in sql_l
    assert "embedding = null" in sql_l
    assert params == ("u1", "abc")


def test_delete_user_clears_all_for_user(mock_pool):
    idx = PgVectorIndex()
    idx.delete_user(user_id="u1")

    op, sql, params = mock_pool.calls[0]
    assert "embedding = null" in sql.lower()
    assert params == ("u1",)


def test_add_batch_uses_executemany(mock_pool):
    idx = PgVectorIndex()
    items = [("img_a", _unit()), ("img_b", _unit())]
    idx.add_batch(user_id="u1", items=items)

    assert any(op == "executemany" for op, _, _ in mock_pool.calls)
    op, sql, rows = next(call for call in mock_pool.calls if call[0] == "executemany")
    assert "update closet_items" in sql.lower()
    assert len(rows) == 2
    # rows[0] params: (vector, model, user_id, image_id)
    assert rows[0][2] == "u1"
    assert rows[0][3] == "img_a"
    assert rows[1][3] == "img_b"


def test_add_batch_with_empty_list_is_noop(mock_pool):
    idx = PgVectorIndex()
    idx.add_batch(user_id="u1", items=[])
    assert mock_pool.calls == []


def test_get_pool_errors_clearly_when_database_url_missing(monkeypatch):
    import ann.ann_index as ann_mod
    monkeypatch.setattr(ann_mod, "_pool", None)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        ann_mod._get_pool()
