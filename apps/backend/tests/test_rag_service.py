"""Unit tests for the library without external models or a database."""
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.api.documents import editor, pdf_pages
from app.services.rag import RAGService
from app.services.embedding import embedding_service


def test_chunk_text():
    chunks = RAGService.chunk_text("This is a test. " * 100, 100, 20)
    assert len(chunks) > 1
    assert all(0 < len(chunk) <= 100 for chunk in chunks)
    with pytest.raises(ValueError):
        RAGService.chunk_text("text", 20, 20)


@pytest.mark.asyncio
async def test_ingest_document(monkeypatch):
    monkeypatch.setattr(embedding_service, "model", None)
    db = AsyncMock()
    db.add = MagicMock()
    await RAGService().ingest_document(db, "Book", "one two", pages=["one", "", "two"])
    assert [row["page"] for row in db.execute.await_args.args[1]] == [1, 3]
    db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_retrieve_chunks(monkeypatch):
    db = AsyncMock()
    result = MagicMock()
    result.mappings.return_value.all.return_value = []
    db.execute.return_value = result
    monkeypatch.setattr(embedding_service, "model", None)
    assert await RAGService().retrieve(db, "Вода", category="dreams") == []
    sql, params = db.execute.await_args.args
    assert "<=>" not in str(sql)
    assert params["category"] == "dreams"


@pytest.mark.asyncio
async def test_get_context():
    service = RAGService()
    service.retrieve = AsyncMock(return_value=[dict(id=8, citation="Book, 12", text="Astrology")])
    assert await service.get_context(None, "What?") == "[S8] Book, 12\nAstrology"


@pytest.mark.asyncio
async def test_unverified_editor_denied():
    with pytest.raises(HTTPException) as error:
        await editor(SimpleNamespace(email_verified=False))
    assert error.value.status_code == 403


def test_empty_pdf_rejected():
    with pytest.raises(HTTPException) as error:
        pdf_pages(b"not a pdf")
    assert error.value.status_code == 422


def test_collection_vocabulary_does_not_expand_ambiguous_or_partial_terms():
    from app.services.library_terms import normalize_query
    assert normalize_query("Гуляю в роще", "dreams") == "Гуляю в лес"
    assert normalize_query("Морские суда", "dreams") == "корабли"
    assert normalize_query("Решение суда", "dreams") == "Решение суда"
    assert normalize_query("С лодочником", "tarot") == "С перевозчик"
    assert normalize_query("С лодочником", "dreams") == "С лодочником"
    assert normalize_query("Парусник", None) == "Парусник"
    assert normalize_query("Прощение", "dreams") == "Прощение"


def test_weak_reranking_requires_textual_support():
    from app.services.rag import accepts_candidate
    row = dict(all_words=False, lexical=0, text="Вода. На лодке идут к берегу.")
    assert accepts_candidate("Переправа через реку", row, -6)
    assert not accepts_candidate("Птица на запястье", row, -6)
    assert not accepts_candidate("Переправа через реку", row, -9)
    assert accepts_candidate("Жидкость", row, -1)


def test_rerank_preserves_first_stage_on_close_scores_without_chained_ties():
    from app.services.rag import rerank_candidates

    class Ranker:
        def run(self, pairs):
            # Quantized scoring must not depend on length or order of adjacent texts.
            (question, passage), = pairs
            assert question == "запрос"
            return [{"third": -1.16, "first": -1.08, "second": -1.0, "noise": -10}[passage]]

    rows = [dict(text=label, lexical=1, all_words=False)
            for label in ("third", "first", "noise", "second")]
    for candidates in (rows, rows[:2] + rows[3:]):
        ranked = rerank_candidates(Ranker(), "запрос", candidates)
        assert [item["text"] for item in ranked] == ["first", "second", "third"]
        assert all(item["reranked"] for item in ranked)
    assert all("reranked" not in item for item in rows)


def test_non_finite_relevance_triggers_fallback():
    from app.services.rag import rerank_candidates
    ranker = SimpleNamespace(run=lambda pairs: [float("nan")])
    with pytest.raises(ValueError, match="relevance"):
        rerank_candidates(ranker, "вода", [dict(text="Море", lexical=1, all_words=True)])


def test_isolated_verb_cannot_rescue_low_scoring_passage():
    from app.services.rag import accepts_candidate
    row = dict(all_words=False, lexical=0.091, text="Над кубками поднимается кадуцей.")
    assert not accepts_candidate("Кто поднимает якорь на пароходе?", row, -6.35)
    assert accepts_candidate("Что поднимается над кубками?", dict(row, lexical=0.167), -6)


def test_miller_quote_belongs_to_the_named_entry():
    from scripts.check_miller import check
    source = "_Birds_. One bird. _Stars_. Two stars."
    entry = ["dreams", "Звезда", "Stars", "", "Two stars.", "Две звезды."]
    assert check(source, [entry]) == 1
    entry[2] = "Birds"
    with pytest.raises(ValueError, match="Birds"):
        check(source, [entry])


def test_motifs_are_shared_only_for_whole_words():
    from app.services.motifs import shared_images
    assert shared_images("Дерево под дождём, птицы", "Рядом с деревьями", "Птица и дождь") == [
        "Птица", "Дождь", "Дерево"
    ]
    assert not shared_images("Лев, кольцо, меч, луна", "Слева крыльцо", "Мечта и лунатик")


@pytest.mark.asyncio
async def test_specific_dream_placement_is_required(monkeypatch):
    from app.services.dense import dense
    monkeypatch.setattr(dense, "encoder", None)
    monkeypatch.setattr(embedding_service, "model", None)
    db = AsyncMock()
    result = MagicMock()
    result.mappings.return_value.all.return_value = []
    db.execute.return_value = result
    await RAGService().retrieve(db, "Что означает кольцо на пальце?", category="dreams")
    statement, params = db.execute.await_args.args
    assert "означает" not in params["phrase"]
    assert ":placement" in str(statement) and params["placement"] == "пальце"


def test_tarot_passages_require_matching_card_headings():
    from scripts.check_tarot_source import passages, check
    entries = list(passages())
    text = " ".join(row['heading'] + " " + row['original'] + " [Illustration]" for row, _ in entries)
    assert check(text) == len(entries) == 67
    major = {r["card"]:r for r, _ in entries if r["card"] < 22}
    assert set(major) == set(range(22))
    assert major[8]["heading"].startswith("EIGHT. STRENGTH")
    assert major[11]["heading"] == "ELEVEN. JUSTICE"
    with pytest.raises(ValueError):
        check(text.replace(major[8]["original"], "").replace(
            major[11]["original"], major[11]["original"] + " " + major[8]["original"]))
    with pytest.raises(ValueError):
        check(text.replace(entries[0][0]["heading"], "OTHER.", 1))


def test_short_dream_retry_needs_matching_image_and_strong_literal_evidence():
    from app.services.rag import rerank_candidates

    class Ranker:
        def run(self, pairs):
            query, _ = pairs[0]
            return [1 if query == "Во сне мимо проехал поезд" else -10]

    row = dict(text="Поезд", category="dreams", lexical=.16, all_words=False)
    assert rerank_candidates(Ranker(), "Мимо проехал поезд", [row])
    for change in (dict(category="tarot"), dict(lexical=.01), dict(text="Остров")):
        assert not rerank_candidates(Ranker(), "Мимо проехал поезд", [dict(row, **change)])


def test_bare_dream_heading_wins_over_associations_but_preserves_qualifiers():
    from app.services.rag import rerank_candidates
    row = dict(text="Bees. Образ — Пчёлы. Текст.", category="dreams", lexical=.2, all_words=False)
    other = dict(row, text="Birds. Образ — Птица. Текст.")
    model = MagicMock()
    model.run.side_effect = lambda pairs: [2 if pairs[0][1] == other["text"] else -10]
    assert rerank_candidates(model, "Мне снились пчелы", [other, row]) == [dict(row, reranked=True)]
    assert rerank_candidates(model, "Снились пчёлы и птица", [other, row])[0]["text"] == other["text"]
