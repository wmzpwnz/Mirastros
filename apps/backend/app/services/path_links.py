"""Owner-scoped references for personal notes. No model or analytics calls."""
from datetime import date, timezone
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select

from app.models.dream_interpretation import DreamInterpretation
from app.models.horoscope import Horoscope
from app.models.tarot_reading import TarotReading

SourceKind = Literal["tarot", "dream", "horoscope"]
SOURCES = {
    "tarot": (TarotReading, TarotReading.created_at, TarotReading.question),
    "dream": (DreamInterpretation, DreamInterpretation.created_at, DreamInterpretation.dream_description),
    "horoscope": (Horoscope, Horoscope.date, Horoscope.prediction),
}


class References(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tarot: UUID | None = None
    dream: UUID | None = None
    horoscope: UUID | None = None


class SourcePreview(BaseModel):
    kind: SourceKind
    key: UUID
    day: date
    excerpt: str
    period: str | None = None


def profile_zone(user):
    try:
        return ZoneInfo(user.timezone or "UTC")
    except (ValueError, ZoneInfoNotFoundError):
        return ZoneInfo("UTC")


async def validate_links(db, user, links):
    fields = {}
    if links is None:  # Older clients omit the field. Preserve existing links.
        return fields
    for kind, key in links.model_dump().items():
        model = SOURCES[kind][0]
        if key and not await db.scalar(select(model.id).where(
                model.id == key, model.user_id == user.id).with_for_update(read=True, key_share=True)):
            raise HTTPException(404, "Источник недоступен. Выберите запись заново.")
        fields[kind + "_id"] = key
    return fields


async def previews(db, user, kind, *, keys=None, offset=0):
    model, stamp, body = SOURCES[kind]
    fields = [model.id, stamp, func.left(body, 180)]
    if kind == "horoscope":
        fields.append(Horoscope.period)
    query = select(*fields).where(model.user_id == user.id)
    if keys is not None:
        query = query.where(model.id.in_(keys))
    else:
        query = query.order_by(stamp.desc(), model.id.desc()).offset(offset).limit(21)
    zone = profile_zone(user)
    return [SourcePreview(kind=kind, key=key, excerpt=text or "Без вопроса",
                          day=at if period else at.replace(tzinfo=timezone.utc).astimezone(zone).date(),
                          period=period[0].value if period else None)
            for key, at, text, *period in (await db.execute(query)).all()]


async def fill_links(db, user, rows):
    # At most three batched queries, even if every note has several sources.
    notes = [r.personal for r in rows if r.personal]
    for kind in SOURCES:
        keys = {note[kind] for note in notes if note[kind]}
        if keys:
            found = {str(item.key): item for item in await previews(db, user, kind, keys=keys)}
            for note in notes:
                if item := found.get(note[kind]):
                    note.setdefault("links", []).append(item)
        for note in notes:
            note.pop(kind)


class MonthReview(BaseModel):
    events: int
    questions: int
    resolved: int
    linked: int
    topics: list[str]


async def month_review(db, user, start, end):
    """Question status is current. The selected month refers to the note date."""
    from app.models.path_note import PathNote as N

    linked = (N.tarot_id.is_not(None) | N.dream_id.is_not(None) | N.horoscope_id.is_not(None))
    groups = (await db.execute(select(
        func.lower(N.topic), func.count(), func.count().filter(N.category == "question"),
        func.count().filter(N.resolved), func.count().filter(linked)
    ).where(N.user_id == user.id, N.day >= start, N.day < end)
        .group_by(func.lower(N.topic)).order_by(func.count().desc(), func.lower(N.topic)))).all()
    return MonthReview(events=sum(total - questions for _, total, questions, _, _ in groups),
                       questions=sum(row[2] for row in groups), resolved=sum(row[3] for row in groups),
                       linked=sum(row[4] for row in groups), topics=[row[0] for row in groups[:3] if row[1] > 1])
