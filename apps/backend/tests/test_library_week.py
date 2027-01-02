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
        from scripts.library_batch import apply, export, prepare
        row = next(export()).model_copy(update=dict(school="Test", rights="Test", reviewer="Test",
                                                   rights_confirmed=True, context_confirmed=True))
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as batch:
            nested = await conn.begin_nested()
            assert await apply(batch, prepare([row])) == 1
            assert await apply(batch, prepare([row])) == 0
            with pytest.raises(ValueError, match="existing edition differs"):
                await apply(batch, prepare([row.model_copy(update={"school":"Changed"})]))
            await nested.rollback()
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
            category = str(uuid4())
            meta = dict(status="released", rights="Тест", author="А", edition="1", school="Тест")
            monkeypatch.setattr(embedding_service, "model", None)
            await rag_service.ingest_document(db, "Draft", "дорога", category=category)
            await rag_service.ingest_document(db, "No rights", "дорога", "test", category,
                                              provenance=dict(meta, rights="  "))
            await rag_service.ingest_document(db, "Book", "Дороги", "источник", category,
                                              pages=["", "Дороги"], provenance=meta)
            await rag_service.ingest_document(db, "Проверка образа", "На карте нарисован телескоп",
                                              "test", "tarot", provenance=dict(meta, school=category))
            for noun, expected in (("телескоп", True), ("космодром", False)):
                found = await rag_service.retrieve(db, f"На какой карте нарисован {noun}?",
                                                   category="tarot", school=category, mode="lexical")
                assert bool(found) == expected
            matches = await rag_service.retrieve(db, "дорога", category=category)
            assert len(matches) == 1 and "стр. PDF 2" in matches[0]["citation"]
            assert not await rag_service.retrieve(db, "вода", category=category)
            await rag_service.ingest_document(db, "Ship", "Корабли", "test", category,
                                              provenance=dict(meta, author="Г. Х. Миллер"))
            assert await rag_service.retrieve(db, "Как Миллер трактовал корабли?", category=category)
            assert not await rag_service.retrieve(db, "Как Уэйт трактовал корабли?", category=category)
            await rag_service.ingest_document(db, "Multi", "дорога", "test", category,
                pages=["дорога дорога дорога", "дорога и дом", "дом и дорога"], provenance=meta)
            await rag_service.ingest_document(db, "Second", "дом дорога", "test", category, provenance=meta)
            ranked = await rag_service.retrieve(db, "дом дорога", top_k=2, category=category)
            assert {r["title"] for r in ranked} == {"Multi", "Second"}
            assert all(r["all_words"] for r in ranked)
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
            for locator in ("34816-702-703", "0-4322-4324"):
                await rag_service.ingest_document(db, "Historical", "Историческая рукопись", "test",
                    category, provenance=dict(meta, original={"locator":locator,"first":int(locator.split("-")[1]),"last":int(locator.split("-")[2])}, school=locator))
                assert await rag_service.retrieve(db, "рукопись", category=category, school=locator)
                assert not await rag_service.get_context(db, "рукопись", category=category, school=locator)
            await check_personal_path(db, users)
            await check_dense_index(db, category+"-dense", monkeypatch)
            await check_editor_routes(db, users[0], category)
            await check_accounts(db, users, monkeypatch)
            result = await weekly_review(db, users[0].id, "Europe/Moscow",
                                         datetime(2026, 1, 8, 8, tzinfo=timezone.utc))
            assert sum(result["counts"].values()) == 1
            assert result["records"][0]["excerpt"] == "Дом"
            assert "private" not in str(result)
            assert result["calendar"]["2026-01-02"] == 1
            assert len(result["calendar"]) == 7
            now = datetime(2026, 1, 8, 8, tzinfo=timezone.utc)
            for i in range(32):
                db.add(TarotReading(user_id=users[0].id, spread_type="ritual:test",
                                    interpretation="private", cards=[], question="Лестница",
                                    created_at=datetime(2026, 1, 8, 7, i)))
            await db.flush()
            crowded = await weekly_review(db, users[0].id, "Europe/Moscow", now)
            assert crowded["calendar"]["2026-01-02"] == 1
            assert crowded["calendar"]["2026-01-08"] == 32
            assert sum(crowded["calendar"].values()) == 33 == sum(crowded["counts"].values())
            assert len(crowded["records"]) == 30
            month = await weekly_review(db, users[0].id, "Europe/Moscow", now, days=30)
            assert len(month["calendar"]) == 30 and sum(month["calendar"].values()) == 34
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
        url = "/documents/review?category=runes&priority=true"
        before = (await client.get(url)).json()
        row = before["items"][0]
        release = await client.post("/documents/editions", data=dict(
            form, confirmed="true", category="runes", locator=row["id"],
            content=row["content"], author=row["author"], source=row["url"]))
        assert release.status_code == 200
        coverage = (await client.get("/documents/coverage")).json()
        assert sum(r["target"] for r in coverage) == 7500
        assert next(r for r in coverage if r["category"] == "runes")["materials"] >= 1
        after = (await client.get(url)).json()
        assert after["remaining"] == before["remaining"] - 1
        assert after["released_locators"] == before["released_locators"] + 1
        assert row not in after["items"]
        assert (await client.delete("/documents/" + str(release.json()["id"]))).status_code == 200
        assert (await client.get(url)).json() == before

        response = await client.post("/documents/editions", data=dict(form, confirmed="true"))
        assert response.status_code == 200
        doc = response.json()["id"]
        assert "Тест" in (await client.get("/documents/schools", params={"category": category})).json()
        wrong = await client.post("/documents/search", json=dict(
            query="Тестовый фрагмент", category=category, school="Другая"))
        assert wrong.json() == {"results": []}
        search = await client.post("/documents/search", json=dict(query="Тестовый фрагмент", category=category))
        assert "Редакция" in search.json()["results"][0]["citation"]
        assert (await client.put(f"/documents/{doc}", json=form)).status_code == 409
        assert (await client.delete(f"/documents/{doc}")).status_code == 200

        # A released edition is not permission to show the entire text to readers.
        assert (await client.get("/documents/passages")).status_code in (401, 403)
        app.dependency_overrides[documents.get_current_user] = lambda: user
        quote = "Зеркало отражает свет в доме"
        content = quote + ". Скрытый материал"
        published = await client.post("/documents/editions", data=dict(
            form, confirmed="true", category="dreams", content=content))
        from sqlalchemy import select
        chunk_id = await db.scalar(select(documents.DocumentChunk.id).where(
            documents.DocumentChunk.document_id == published.json()["id"]))
        path = f"/documents/passages/{chunk_id}"
        payload = dict(motif="Зеркало", quote=quote, confirmed=True)
        for override in [dict(confirmed=False), dict(quote=quote+"!"), dict(motif="wrong")]:
            assert (await client.post(path, json={**payload, **override})).status_code == 422
        assert (await client.post(path, json=payload)).status_code == 200
        assert (await client.post(path, json=payload)).status_code == 409
        response = await client.get("/documents/passages")
        assert "no-store" in response.headers["cache-control"]
        entry = next(r for r in response.json() if r["id"] == chunk_id)
        assert set(entry) == {"id", "motif", "quote", "citation", "category", "source"}
        assert entry["source"] == "manual"
        assert entry["quote"] == quote and "Скрытый" not in str(entry)
        assert (await client.delete(path+"/Зеркало")).status_code == 200
        assert entry not in (await client.get("/documents/passages")).json()


def test_motifs_are_bounded_and_do_not_infer_fate():
    from app.services.motifs import shared_images, comparison
    assert shared_images("У моста был лес", "К мосту", "В лесу") == ["Мост", "Лес"]
    assert shared_images("Горе и дорогой подарок", "Гора и дорога", None) == []
    assert shared_images("Вода", None, None) == []
    assert shared_images("У фонтана нашёл ключи", "Поиск ключа", "Фонтан") == ["Ключ", "Фонтан"]
    assert shared_images("На лестнице маяка", "Маяк и лестница", None) == ["Лестница", "Маяк"]
    assert shared_images("Заключение и ключевой", "ключ", None) == []
    assert "другом берегу" in comparison(["Мост"])


@pytest.mark.asyncio
async def test_selected_reading_is_private_and_comparison_is_persisted(monkeypatch):
    from app.api.dream import interpret_dream, DreamInterpretationRequest, DreamService
    from app.core.config import get_settings
    from fastapi import HTTPException
    from types import SimpleNamespace
    from unittest.mock import Mock
    from sqlalchemy.dialects import postgresql
    user = SimpleNamespace(id=uuid4())
    request = DreamInterpretationRequest(dream_description="Мне приснился мост в тумане", reading_id=uuid4())
    db = AsyncMock()
    db.add = Mock()
    db.scalar.return_value = None
    provider = AsyncMock()
    service = DreamService(provider, AsyncMock())
    monkeypatch.setattr(get_settings(), "AI_RESULT_EXPLANATIONS_ONLY", True)
    with pytest.raises(HTTPException) as exc:
        await interpret_dream.__wrapped__(request, db, user, service)
    assert exc.value.status_code == 404
    statement = db.scalar.await_args.args[0].compile(dialect=postgresql.dialect())
    assert user.id in statement.params.values() and request.reading_id in statement.params.values()
    db.add.assert_not_called()
    db.scalar.return_value = SimpleNamespace(id=request.reading_id, created_at=datetime.now(timezone.utc),
        question="Личная деталь про мост", reflection="Секрет", cards=[{"name":"Маг","reversed":False}])
    result = await interpret_dream.__wrapped__(request, db, user, service)
    assert result["reading_context"]["motifs_v1"] == ["Мост"]
    assert "Секрет" not in str(result) and "Личная деталь" not in str(result)
    assert "другом берегу" in result["interpretation"] == db.add.call_args.args[0].interpretation
    provider.generate.assert_not_called()


async def check_accounts(db, users, monkeypatch):
    from app.api.dream import interpret_dream, DreamInterpretationRequest, DreamService
    from app.core.config import get_settings
    from app.models.dream_interpretation import DreamInterpretation
    from app.services.history_service import delete_consultation
    from fastapi import HTTPException
    from sqlalchemy import select

    monkeypatch.setattr(get_settings(), "AI_RESULT_EXPLANATIONS_ONLY", True)
    owner, other = users
    row = TarotReading(user_id=owner.id, spread_type="ritual:test", interpretation="private",
                       cards=[dict(name="Маг", position="Шаг", reversed=False)],
                       question="Закрытая запись", reflection="У моста",
                       natal_context={"planet":"Венера", "sign":"Овен", "chart_id":"private_chart"})
    db.add(row)
    await db.flush()
    request = DreamInterpretationRequest(dream_description="Приснился мост в тумане", reading_id=row.id)
    service = DreamService(AsyncMock(), AsyncMock())
    with pytest.raises(HTTPException) as exc:
        await interpret_dream.__wrapped__(request, db, other, service)
    assert exc.value.status_code == 404
    result = await interpret_dream.__wrapped__(request, db, owner, service)
    assert result["reading_context"]["motifs_v1"] == ["Мост"]
    assert "Закрытая запись" not in str(result) and "У моста" not in str(result)
    dream_id = result["dream_id"]
    review = await weekly_review(db, owner.id, "UTC")
    assert any(r.get("reading") == str(row.id) for r in review["records"])
    assert any(r.get("natal") == {"planet":"Венера","sign":"Овен"} for r in review["records"])
    assert "private_chart" not in str(review)
    assert str(row.id) not in str(await weekly_review(db, other.id, "UTC"))
    assert not await delete_consultation(db, other.id, "dreams", dream_id)
    row.reflection = None
    await db.flush()
    saved = await db.scalar(select(DreamInterpretation.reading_context)
                            .where(DreamInterpretation.id == dream_id))
    assert saved == result["reading_context"]
    assert await delete_consultation(db, owner.id, "dreams", dream_id)
    assert not await db.scalar(select(DreamInterpretation.id).where(DreamInterpretation.id == dream_id))
    await db.refresh(row)
    assert row.cards[0]["name"] == "Маг" and row.cards[0]["reversed"] is False


async def check_dense_index(db, category, monkeypatch):
    from app.services.dense import dense
    from app.models.document import DenseChunk, Document
    from sqlalchemy import delete, select

    class Encoder:
        key = "test-dense-1024"
        def run(self, texts):
            return [[1.0] + [0.0]*1023 for _ in texts]

    class Ranker:
        def run(self, pairs):
            return [2 if "берег" in body else -10 for _, body in pairs]

    with monkeypatch.context() as patch:
        patch.setattr(dense, "encoder", Encoder())
        patch.setattr(dense, "ranker", Ranker())
        meta = dict(status="released", rights="Тест", author="A", edition="1", school="Тест")
        key = await rag_service.ingest_document(db, "Книга", "берег", "источник", category,
                                               pages=["лес", "берег"], provenance=meta)
        assert not await dense.index(db, key)
        matches = await rag_service.retrieve(db, "паром", category=category)
        assert [r["text"] for r in matches] == ["берег"]
        assert matches[0]["reranked"]
        assert not await rag_service.retrieve(db, "паром", category=category, mode="lexical")
        dense.encoder.key = "other"
        assert not await rag_service.retrieve(db, "паром", category=category)
        assert await dense.index(db, key) == 2
        from app.models.document import DocumentChunk
        ids = (await db.scalars(select(DocumentChunk.id).where(DocumentChunk.document_id == key))).all()
        await db.execute(delete(DocumentChunk).where(DocumentChunk.document_id == key))
        assert not await db.scalar(select(DenseChunk.chunk_id).where(DenseChunk.chunk_id.in_(ids)))
        await db.execute(delete(Document).where(Document.id == key))


async def check_personal_path(db, users):
    from app.api.history import PathRequest, path
    from app.services.personal_path import personal_path
    from app.models.dream_interpretation import DreamInterpretation
    from app.models.natal_chart import NatalChart
    from fastapi import HTTPException, Response
    from pydantic import ValidationError

    user, other = users
    async with db.begin_nested() as session:
        user.timezone = "Europe/Moscow"
        at = datetime(2026, 1, 1, 21)
        db.add_all([DreamInterpretation(user_id=user.id, created_at=at,
                                        dream_description="Дом", interpretation="private"),
                    NatalChart(user_id=user.id, calculated_at=at, planets={"private":1}, houses=[], aspects=[])])
        await db.flush()
        with pytest.raises(ValidationError):
            PathRequest(account=user.id, consent=False)
        request = PathRequest(account=user.id, consent=True)
        with pytest.raises(HTTPException) as exc:
            await path(request, Response(), db, other)
        assert exc.value.status_code == 409
        response = Response()
        page = await path(request, response, db, user)
        assert "no-store" in response.headers["Cache-Control"]
        assert len(page.entries) == 4 and "private" not in page.model_dump_json()
        assert [r.time[:10] for r in page.entries] == ["2026-01-02"]*3 + ["2026-01-01"]
        cursor, entries = None, []
        for _ in range(4):
            chunk = await personal_path(db, user, cursor, 1)
            entries.extend(chunk.entries)
            cursor = chunk.before
        assert entries == page.entries and cursor is None
        await session.rollback()
    await db.refresh(user)
