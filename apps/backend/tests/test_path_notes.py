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
