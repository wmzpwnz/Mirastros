import os
from uuid import uuid4

import pytest
from fastapi import HTTPException, Response
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.history import (NoteContent, NoteUpdate, NoteVersion, create_note,
                             delete_note, update_note)
from app.core.database import engine
from app.models.user import User
from app.services.personal_path import personal_path


@pytest.mark.skipif(os.getenv("MIRASTROS_TEST_POSTGRES") != "1", reason="needs test postgres")
@pytest.mark.asyncio
async def test_private_events():
    async with engine.connect() as conn:
        transaction = await conn.begin()
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
            owner, other = [User(full_name="Тест", email=f"{uuid4()}@example.org", timezone="Pacific/Kiritimati")
                            for _ in range(2)]
            db.add_all([owner, other])
            await db.flush()
            values = dict(consent=True, account=owner.id, day="2026-03-08",
                          category="question", topic=" Работа ", text="Перейти в другую команду?")
            with pytest.raises(ValidationError):
                NoteContent(**dict(values, text="   "))
            with pytest.raises(ValidationError):
                NoteContent(**dict(values, resolved=True, category="event"))
            with pytest.raises(HTTPException) as exc:
                await create_note(NoteContent(**values), Response(), db, other)
            assert exc.value.status_code == 409
            key = await create_note(NoteContent(**values), Response(), db, owner)
            await create_note(NoteContent(**dict(values, category="event")), Response(), db, owner)
            assert not (await personal_path(db, other)).entries
            first = await personal_path(db, owner, limit=1)
            assert first.entries[0].personal.topic == "Работа"
            assert first.entries[0].time == "2026-03-08"
            assert first.before and (await personal_path(db, owner, first.before)).entries[0].kind == "event"
            changes = NoteUpdate(**values, version=1, resolved=True, outcome="Приняли")
            for handler, payload in [(update_note, changes), (delete_note, NoteVersion(
                    account=owner.id, consent=True, version=1))]:
                with pytest.raises(HTTPException) as exc:
                    await handler(key, payload.model_copy(update={"account": other.id}), Response(), db, other)
                assert exc.value.status_code == 404
            assert len((await personal_path(db, owner, open_only=True)).entries) == 1
            await update_note(key, changes, Response(), db, owner)
            assert not (await personal_path(db, owner, open_only=True)).entries
            assert (await personal_path(db, owner)).entries[0].observation == "Приняли"
            for handler in (update_note, delete_note):
                with pytest.raises(HTTPException) as exc:
                    await handler(key, changes, Response(), db, owner)
                assert exc.value.status_code == 409
            await delete_note(key, NoteVersion(account=owner.id, consent=True, version=2), Response(), db, owner)
            assert len((await personal_path(db, owner)).entries) == 1
        await transaction.rollback()


@pytest.mark.skipif(os.getenv("MIRASTROS_TEST_POSTGRES") != "1", reason="needs test postgres")
@pytest.mark.asyncio
async def test_sources_and_month():
    from datetime import date
    from app.api.history import path_sources, SourceRequest, path_month, MonthRequest
    from app.models.dream_interpretation import DreamInterpretation
    from app.models.tarot_reading import TarotReading
    from app.models.horoscope import Horoscope, HoroscopePeriod
    from sqlalchemy import delete

    async with engine.connect() as conn:
        transaction = await conn.begin()
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
            user, stranger = [User(full_name="Тест", email=f"{uuid4()}@example.org") for _ in range(2)]
            db.add_all([user, stranger])
            await db.flush()
            dream = DreamInterpretation(user_id=user.id, dream_description="Река", interpretation="private")
            alien = DreamInterpretation(user_id=stranger.id, dream_description="secret", interpretation="private")
            tarot = TarotReading(user_id=user.id, question="Выбор", interpretation="private", cards=[], spread_type="one")
            forecasts = [Horoscope(user_id=owner, zodiac_sign="aries", period=HoroscopePeriod.MONTHLY,
                                   date=date(2026, 12, 1), prediction="Прогноз") for owner in (user.id, None)]
            db.add_all([dream, alien, tarot, *forecasts])
            await db.flush()
            base = dict(account=user.id, consent=True)
            data = dict(**base, category="question", topic="Дом", day="2026-12-31", text="Где?")
            for kind, source in [("dream", dream), ("tarot", tarot), ("horoscope", forecasts[0])]:
                page = await path_sources(SourceRequest(**base, kind=kind), Response(), db, user)
                assert [item.key for item in page.items] == [source.id]
                assert "private" not in page.model_dump_json()
            for links in [{"dream": alien.id}, {"horoscope": forecasts[1].id}]:
                with pytest.raises(HTTPException) as exc:
                    await create_note(NoteContent(**data, links=links), Response(), db, user)
                assert exc.value.status_code == 404
            links = dict(dream=dream.id, tarot=tarot.id, horoscope=forecasts[0].id)
            key = await create_note(NoteContent(**data, links=links), Response(), db, user)
            await create_note(NoteContent(**dict(data, category="event")), Response(), db, user)
            await create_note(NoteContent(**dict(data, day="2027-01-01", resolved=True)), Response(), db, user)
            await create_note(NoteContent(**dict(data, account=stranger.id)), Response(), db, stranger)
            report = await path_month(MonthRequest(**base, month="2026-12"), Response(), db, user)
            assert report.model_dump() == dict(events=1, questions=1, linked=1, resolved=0, topics=["дом"])
            async def linked():
                result = await personal_path(db, user, open_only=True)
                return {s.kind: s.key for s in result.entries[0].personal.links}
            assert await linked() == links
            with pytest.raises(HTTPException):
                await update_note(key, NoteUpdate(**data, links={"dream": alien.id}, version=1), Response(), db, user)
            await update_note(key, NoteUpdate(**data, version=1), Response(), db, user)
            assert await linked() == links
            await db.execute(delete(TarotReading).where(TarotReading.id == tarot.id))
            assert await linked() == {"dream": dream.id, "horoscope": forecasts[0].id}
            await update_note(key, NoteUpdate(**data, version=2, links={}), Response(), db, user)
            assert not await linked()
            assert await db.get(DreamInterpretation, dream.id)
        await transaction.rollback()
