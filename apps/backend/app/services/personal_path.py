"""Private, read-only chronology. No generated interpretations or birth details."""
from datetime import datetime, timezone
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, NaiveDatetime
from sqlalchemy import String, cast, func, literal, select, tuple_, union_all

from app.models.natal_chart import NatalChart
from app.services.history_service import SERVICE_TABLES

Kind = Literal["dreams", "tarot", "iching", "lenormand", "numerology", "synastry", "natal"]


class PathCursor(BaseModel):
    stamp: NaiveDatetime
    kind: Kind
    key: str = Field(max_length=50)


class PathEntry(BaseModel):
    kind: Kind
    key: str
    time: str
    excerpt: str | None
    observation: str | None


class PathPage(BaseModel):
    entries: list[PathEntry]
    zone: str
    before: PathCursor | None


async def personal_path(db, user, before=None, limit=40):
    try:
        zone = ZoneInfo(user.timezone or "UTC")
    except (ValueError, ZoneInfoNotFoundError):
        zone = ZoneInfo("UTC")

    queries = []
    for kind, (model, date_field, *_) in {**SERVICE_TABLES, "natal": (NatalChart, "calculated_at")}.items():
        stamp = getattr(model, date_field)
        key = cast(model.id, String)
        source = {"dreams": "dream_description", "tarot": "question",
                  "iching": "question", "lenormand": "question"}.get(kind)
        excerpt = func.left(getattr(model, source), 240) if source else literal(None, String)
        note = func.left(model.reflection, 240) if kind == "tarot" else literal(None, String)
        query = select(stamp.label("stamp"), literal(kind).label("kind"), key.label("key"),
                       excerpt.label("excerpt"), note.label("note")).where(model.user_id == user.id)
        if before:
            query = query.where(tuple_(stamp, literal(kind), key) <
                                tuple_(before.stamp, before.kind, before.key))
        queries.append(query.order_by(stamp.desc(), key.desc()).limit(limit + 1))

    combined = union_all(*queries).subquery()
    c = combined.c
    rows = (await db.execute(select(combined).order_by(
        c.stamp.desc(), c.kind.desc(), c.key.desc()).limit(limit + 1))).all()
    entries = [PathEntry(kind=r.kind, key=r.key, excerpt=r.excerpt, observation=r.note,
                         time=r.stamp.replace(tzinfo=timezone.utc).astimezone(zone).isoformat())
               for r in rows[:limit]]
    cursor = None
    if len(rows) > limit:
        last = rows[limit - 1]
        cursor = PathCursor(stamp=last.stamp, kind=last.kind, key=last.key)
    return PathPage(zone=zone.key, entries=entries, before=cursor)
