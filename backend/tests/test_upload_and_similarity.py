"""
End-to-end tests for the live upload + similarity paths under pgvector.

We swap in:
- a FakePgVectorStore that mimics the SQL semantics in memory
- deterministic stubs for the CLIP image/text encoders

…and then drive the same public functions production code uses:
- pipeline.process_image.add_to_index
- pipeline.process_image.process_image
- pipeline.process_image.remove_from_index
- app.services.similarity_service.find_similar_items
"""

from __future__ import annotations

import numpy as np
import pytest


# ── Upload → embedding written to pgvector column ─────────────────────


def test_upload_writes_embedding_onto_existing_row(wired_index, stub_embeddings):
    """
    The live upload pipeline calls add_to_index AFTER the closet_items row
    has been inserted. Verify add_to_index writes the CLIP vector onto the
    correct (user_id, image_id) row.
    """
    from pipeline.process_image import add_to_index

    wired_index.seed_row("u1", "img_red")

    add_to_index(user_id="u1", image_id="img_red", image_bytes=b"red")

    assert wired_index.has_embedding("u1", "img_red")
    vec = wired_index.get_vector("u1", "img_red")
    # stub_embeddings maps b"red" -> one-hot at index 0
    assert vec[0] == pytest.approx(1.0)
    assert vec[1] == pytest.approx(0.0)


def test_upload_raises_if_closet_row_missing(wired_index, stub_embeddings):
    """If the row doesn't exist, the write should surface that loudly."""
    from pipeline.process_image import add_to_index

    with pytest.raises(LookupError):
        add_to_index(user_id="u1", image_id="never_inserted", image_bytes=b"red")


# ── Similarity → reads from pgvector and ranks correctly ──────────────


def test_similarity_returns_self_first_when_querying_with_same_image(
    wired_index, stub_embeddings
):
    """The closest match to an image of itself should be itself."""
    from pipeline.process_image import add_to_index, process_image

    for image_id, color in [("a_red", b"red"), ("a_blue", b"blue"), ("a_green", b"green")]:
        wired_index.seed_row("u1", image_id)
        add_to_index(user_id="u1", image_id=image_id, image_bytes=color)

    out = process_image(user_id="u1", image_bytes=b"red", k=3, min_score=0.0)
    results = out["results"]

    assert results[0]["id"] == "a_red"
    assert results[0]["score"] == pytest.approx(1.0, abs=1e-4)
    # blue and green are orthogonal to red — both score 0
    other_ids = {r["id"] for r in results[1:]}
    assert other_ids == {"a_blue", "a_green"}
    for r in results[1:]:
        assert r["score"] == pytest.approx(0.0, abs=1e-4)


def test_similarity_filters_below_min_score(wired_index, stub_embeddings):
    """Items below min_score should be dropped from the result list."""
    from pipeline.process_image import add_to_index, process_image

    wired_index.seed_row("u1", "a_red")
    wired_index.seed_row("u1", "a_blue")
    add_to_index(user_id="u1", image_id="a_red", image_bytes=b"red")
    add_to_index(user_id="u1", image_id="a_blue", image_bytes=b"blue")

    out = process_image(user_id="u1", image_bytes=b"red", k=5, min_score=0.5)
    ids = [r["id"] for r in out["results"]]

    # blue is orthogonal (score = 0) and should be filtered out
    assert ids == ["a_red"]


def test_similarity_scoped_to_user(wired_index, stub_embeddings):
    """Users shouldn't see each other's closet items."""
    from pipeline.process_image import add_to_index, process_image

    wired_index.seed_row("u1", "u1_red")
    wired_index.seed_row("u2", "u2_red")
    add_to_index(user_id="u1", image_id="u1_red", image_bytes=b"red")
    add_to_index(user_id="u2", image_id="u2_red", image_bytes=b"red")

    out_u1 = process_image(user_id="u1", image_bytes=b"red", k=5, min_score=0.0)
    out_u2 = process_image(user_id="u2", image_bytes=b"red", k=5, min_score=0.0)

    assert [r["id"] for r in out_u1["results"]] == ["u1_red"]
    assert [r["id"] for r in out_u2["results"]] == ["u2_red"]


def test_similarity_empty_closet_returns_no_results(wired_index, stub_embeddings):
    from pipeline.process_image import process_image
    out = process_image(user_id="u1", image_bytes=b"red", k=5, min_score=0.0)
    assert out["results"] == []


def test_similarity_text_query_finds_matching_image(wired_index, stub_embeddings):
    """
    CLIP places image and text in the same space. The stub mirrors that:
    text 'red' produces the same vector as image bytes b'red'. A text query
    should find the visually matching item.
    """
    from app.services.similarity_service import find_similar_items
    from pipeline.process_image import add_to_index

    wired_index.seed_row("u1", "a_red")
    wired_index.seed_row("u1", "a_blue")
    add_to_index(user_id="u1", image_id="a_red", image_bytes=b"red")
    add_to_index(user_id="u1", image_id="a_blue", image_bytes=b"blue")

    ids, scores = find_similar_items(user_id="u1", text="red", k=3, min_score=0.0)
    assert ids[0] == "a_red"
    assert scores[0] == pytest.approx(1.0, abs=1e-4)


def test_process_image_rejects_non_positive_k(wired_index, stub_embeddings):
    from pipeline.process_image import process_image
    with pytest.raises(ValueError, match="k must be a positive integer"):
        process_image(user_id="u1", image_bytes=b"red", k=0)


# ── Delete → embedding cleared, similarity no longer returns it ───────


def test_delete_clears_embedding_and_drops_from_results(wired_index, stub_embeddings):
    from pipeline.process_image import add_to_index, process_image, remove_from_index

    wired_index.seed_row("u1", "a_red")
    add_to_index(user_id="u1", image_id="a_red", image_bytes=b"red")
    assert wired_index.has_embedding("u1", "a_red")

    remove_from_index(user_id="u1", image_id="a_red")

    assert not wired_index.has_embedding("u1", "a_red")
    out = process_image(user_id="u1", image_bytes=b"red", k=5, min_score=0.0)
    assert out["results"] == []


# ── Result shape matches what the /compare route serializes ──────────


def test_process_image_result_shape_matches_route_contract(wired_index, stub_embeddings):
    """The /compare route returns out['results'] verbatim — check the shape."""
    from pipeline.process_image import add_to_index, process_image

    wired_index.seed_row("u1", "img_a")
    add_to_index(user_id="u1", image_id="img_a", image_bytes=b"red")

    out = process_image(user_id="u1", image_bytes=b"red", k=1, min_score=0.0)
    assert isinstance(out["results"], list)
    assert set(out["results"][0].keys()) == {"id", "score"}
    assert isinstance(out["results"][0]["id"], str)
    assert isinstance(out["results"][0]["score"], float)
