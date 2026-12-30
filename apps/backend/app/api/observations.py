"""Private observations are journal entries. Never attach a second person's result."""
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import select, union_all, literal, cast, String
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, get_db
from app.models.journal_entry import JournalEntry, EntryType
from app.models.tarot_reading import TarotReading
from app.services.history_service import SERVICE_TABLES


def private(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/observations", dependencies=[Depends(private)])
J = JournalEntry


class Observation(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    theme: str = Field(max_length=60, default="")
    remind: bool = False


async def owned(db, user, kind, source):
    if kind not in SERVICE_TABLES:
        raise HTTPException(404, "Раздел недоступен.")
    model = SERVICE_TABLES[kind][0]
    row = await db.scalar(select(model).where(model.user_id == user.id, model.id == source).with_for_update())
    if not row:
        raise HTTPException(404, "Результат недоступен.")
    return row


def related(user, kind, source):
    return (J.user_id == user.id, J.entry_metadata["origin"].as_string() == f"{kind}/{source}")


@router.get("/due")
async def due(db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    # Only link to a still-owned reading. No notes or question text on the dashboard.
    rows = (await db.scalars(select(J).where(
        J.user_id == user.id, J.entry_metadata["remind"].as_boolean().is_(True),
        J.created_at <= datetime.utcnow()-timedelta(days=21)
    ).order_by(J.created_at).limit(30))).all()
    for note in rows:
        try:
            kind, key = note.entry_metadata["origin"].split("/")
            reading_id = UUID(key)
        except (ValueError, KeyError, TypeError, AttributeError):
            continue
        if kind != "tarot":
            continue
        reading = await db.scalar(select(TarotReading).where(
            TarotReading.id == reading_id, TarotReading.user_id == user.id))
        if reading:
            return dict(id=str(reading.id), card=reading.cards[0].get("name") if reading.cards else None)
    return {}


class ThemeRequest(BaseModel):
    consent: bool = False


@router.post("/month")
async def month(data: ThemeRequest, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    if not data.consent:
        raise HTTPException(422, "Подтвердите сопоставление наблюдений.")
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    start = now - timedelta(days=30)
    # Both sides of the link must belong to this account. Never join free text.
    sources = union_all(*[
        select((literal(kind + "/") + cast(model.id, String)).label("origin"))
        .where(model.user_id == user.id)
        for kind, (model, *_) in SERVICE_TABLES.items()
    ]).subquery()
    rows = (await db.execute(
        select(J, sources.c.origin).join(sources, sources.c.origin == J.entry_metadata["origin"].as_string())
        .where(J.user_id == user.id, J.created_at.between(start, now))
        .order_by(J.created_at.desc(), J.id).limit(301)
    )).all()
    return dict(truncated=len(rows) > 300, rows=[
        dict(id=str(row.id), origin=origin, at=row.created_at.isoformat()+"Z", theme=row.title,
             text=row.content, remind=row.entry_metadata.get("remind") is True)
        for row, origin in rows[:300]
    ])


@router.delete("/reminders/{note_id}")
async def cancel_reminder(note_id: UUID, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    row = await db.scalar(select(J).where(J.user_id == user.id, J.id == note_id).with_for_update())
    if not row or not (row.entry_metadata or {}).get("origin"):
        raise HTTPException(404, "Запись недоступна.")
    row.entry_metadata = dict(row.entry_metadata, remind=False)
    await db.commit()
    return {"removed": True}


@router.get("/{kind}/{source}")
async def notes(kind: str, source: UUID, db: AsyncSession = Depends(get_db), user=Depends(get_current_user)):
    await owned(db, user, kind, source)
    entries = (await db.scalars(select(J).where(*related(user, kind, source)).order_by(J.created_at.desc()))).all()
    return [dict(id=str(n.id), text=n.content, theme=n.title, at=n.created_at.isoformat()+"Z",
                 remind=n.entry_metadata.get("remind") is True) for n in entries]


@router.post("/{kind}/{source}")
async def add_note(kind: str, source: UUID, data: Observation, db: AsyncSession = Depends(get_db),
                   user=Depends(get_current_user)):
    await owned(db, user, kind, source)
    if not data.text.strip():
        raise HTTPException(422, "Добавьте наблюдение.")
    previous = (await db.scalars(select(J).where(*related(user, kind, source)))).all()
    for note in previous:
        if note.entry_metadata.get("remind"):
            note.entry_metadata = dict(note.entry_metadata, remind=False)
    entry = J(user_id=user.id, title=data.theme.strip() or "Наблюдение",
              content=data.text.strip(), entry_type=EntryType.REFLECTION,
              tags=[kind], entry_metadata=dict(origin=f"{kind}/{source}", remind=data.remind and kind=="tarot"))
    db.add(entry)
    await db.flush()
    key = str(entry.id)
    await db.commit()
    return {"id": key}


@router.delete("/{kind}/{source}/{note_id}")
async def remove_note(kind: str, source: UUID, note_id: UUID, db: AsyncSession = Depends(get_db),
                      user=Depends(get_current_user)):
    row = await db.scalar(select(J).where(*related(user, kind, source), J.id == note_id))
    if not row:
        raise HTTPException(404, "Запись недоступна.")
    await db.delete(row)
    await db.commit()
    return {"removed": True}
