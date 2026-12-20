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
