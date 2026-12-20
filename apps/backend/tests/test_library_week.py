"""Integration test requires a disposable, migrated PostgreSQL database."""
from datetime import datetime, timezone
import os
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import engine
from app.models.user import User
from app.models.tarot_reading import TarotReading
from app.services.embedding import embedding_service
from app.services.history_service import weekly_review
from app.services.rag import rag_service, select_quote, valid_vector


def test_chunks_are_bounded_and_cover_unbroken_lines():
    parts = rag_service.chunk_text("x" * 250, 100, 10)
    assert list(map(len, parts)) == [100, 100, 70]
    assert not valid_vector([0] * 384)
    assert not valid_vector([1] * 1024)


@pytest.mark.asyncio
async def test_exact_quote_only():
    provider = AsyncMock()
    row = dict(id=5, citation="Book", text="Точный фрагмент на странице")
    assert await select_quote("?", [], provider) is None
    provider.generate.assert_not_called()
    for bad in ['{"id":4,"quote":"Точный фрагмент"}', '{}', 'текст',
                '{"id":5,"quote":"Придуманный текст"}']:
        provider.generate.return_value = bad
        assert await select_quote("?", [row], provider) is None
    provider.generate.return_value = '{"id":5,"quote":"Точный фрагмент"}'
    assert (await select_quote("?", [row], provider))["citation"] == "Book"


@pytest.mark.skipif(os.getenv("MIRASTROS_TEST_POSTGRES") != "1", reason="needs test postgres")
@pytest.mark.asyncio
async def test_library_and_private_week(monkeypatch):
    class Encoder:
        def encode(self, value):
            vector = [1.] + [0.] * 383
            return [vector] * len(value) if isinstance(value, list) else vector

    async with engine.connect() as conn:
        transaction = await conn.begin()
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
            category = str(uuid4())
            meta = dict(status="released", author="А", edition="1", school="Тест")
            monkeypatch.setattr(embedding_service, "model", None)
            await rag_service.ingest_document(db, "Draft", "дорога", category=category)
            await rag_service.ingest_document(db, "Book", "Дороги", "источник", category,
                                              pages=["", "Дороги"], provenance=meta)
            matches = await rag_service.retrieve(db, "дорога", category=category)
            assert len(matches) == 1 and "стр. PDF 2" in matches[0]["citation"]
            assert not await rag_service.retrieve(db, "вода", category=category)
            monkeypatch.setattr(embedding_service, "model", Encoder())
            await rag_service.ingest_document(db, "Other", "Река", "источник", category, provenance=meta)
            matches = await rag_service.retrieve(db, "вода", category=category)
            assert len(matches) == 1 and matches[0]["title"] == "Other"
            assert not await rag_service.retrieve(db, "вода", category="wrong-" + category)
            users = [User(full_name="test", email=f"{uuid4()}@example.org") for _ in range(2)]
            db.add_all(users)
            await db.flush()
            # At 21:00 UTC on Jan 1 it is Jan 2 in Moscow.
            for owner, hour in [(0, 20), (0, 21), (1, 21)]:
                db.add(TarotReading(user_id=users[owner].id, spread_type="ritual:test",
                                    interpretation="private", cards=[], question="Дом",
                                    created_at=datetime(2026, 1, 1, hour)))
            await db.flush()
            await check_editor_routes(db, users[0], category)
            result = await weekly_review(db, users[0].id, "Europe/Moscow",
                                         datetime(2026, 1, 8, 8, tzinfo=timezone.utc))
            assert sum(result["counts"].values()) == 1
            assert result["records"][0]["excerpt"] == "Дом"
            assert "private" not in str(result)
        await transaction.rollback()


async def check_editor_routes(db, user, category):
    from app.api import documents
    from fastapi import FastAPI
    from httpx import ASGITransport, AsyncClient

    app = FastAPI()
    app.include_router(documents.router)
    app.dependency_overrides[documents.get_db] = lambda: db
    app.dependency_overrides[documents.require_admin] = lambda: user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        assert (await client.get("/documents/editions")).status_code == 403
        user.email_verified = True
        form = dict(category=category, title="Проверка", author="Редакция", source="manual",
                    school="Тест", edition="2", rights="Тест", content="Тестовый фрагмент")
        assert (await client.post("/documents/editions", data=form)).status_code == 422
        response = await client.post("/documents/editions", data=dict(form, confirmed="true"))
        assert response.status_code == 200
        doc = response.json()["id"]
        search = await client.post("/documents/search", json=dict(query="Тестовый фрагмент", category=category))
        assert "Редакция" in search.json()["results"][0]["citation"]
        assert (await client.put(f"/documents/{doc}", json=form)).status_code == 409
        assert (await client.delete(f"/documents/{doc}")).status_code == 200
