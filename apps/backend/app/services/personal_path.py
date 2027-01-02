"""Private, read-only chronology. No generated interpretations or birth details."""
from datetime import date, datetime, timedelta, timezone
from typing import Literal
from app.services.path_links import SourcePreview, fill_links, profile_zone

from pydantic import BaseModel, Field, NaiveDatetime
from sqlalchemy import JSON, DateTime, String, cast, func, literal, select, tuple_, union_all

from app.models.path_note import PathNote
from app.models.natal_chart import NatalChart
from app.services.history_service import SERVICE_TABLES

Kind = Literal["dreams", "tarot", "iching", "lenormand", "numerology", "synastry", "natal", "event", "question"]


class PathCursor(BaseModel):
    stamp: NaiveDatetime
    kind: Kind
    key: str = Field(max_length=50)


class PersonalDetails(BaseModel):
    day: date
    topic: str
    resolved: bool
    version: int
    links: list[SourcePreview] = Field(default_factory=list)


class PathEntry(BaseModel):
    kind: Kind
    key: str
    time: str
    excerpt: str | None
    observation: str | None
    personal: PersonalDetails | None = None


class PathPage(BaseModel):
    entries: list[PathEntry]
    zone: str
    today: date
    before: PathCursor | None


async def personal_path(db, user, before=None, limit=40, open_only=False):
    zone = profile_zone(user)
    # Local noon is a sorting key only. Keep the original civil date for display.
    stamp = func.timezone("UTC", func.timezone(
        zone.key, cast(PathNote.day, DateTime) + timedelta(hours=12)))
    key = cast(PathNote.id, String)
    details = func.json_build_object("day", PathNote.day, "topic", PathNote.topic,
                                     "resolved", PathNote.resolved, "version", PathNote.version,
                                     "tarot", PathNote.tarot_id, "dream", PathNote.dream_id,
                                     "horoscope", PathNote.horoscope_id)
    notes = select(stamp.label("stamp"), PathNote.category.label("kind"), key.label("key"),
                   PathNote.text.label("excerpt"), PathNote.outcome.label("note"),
                   cast(details, JSON).label("personal")).where(PathNote.user_id == user.id)
    if open_only:
        notes = notes.where(PathNote.category == "question", PathNote.resolved.is_(False))
    if before:
        notes = notes.where(tuple_(stamp, PathNote.category, key) <
                            tuple_(before.stamp, before.kind, before.key))
    queries = [notes.order_by(stamp.desc(), PathNote.category.desc(), key.desc()).limit(limit + 1)]
    for kind, (model, date_field, *_) in {**SERVICE_TABLES, "natal": (NatalChart, "calculated_at")}.items():
        if open_only:
            break
        stamp = getattr(model, date_field)
        key = cast(model.id, String)
        source = {"dreams": "dream_description", "tarot": "question",
                  "iching": "question", "lenormand": "question"}.get(kind)
        excerpt = func.left(getattr(model, source), 240) if source else literal(None, String)
        note = func.left(model.reflection, 240) if kind == "tarot" else literal(None, String)
        query = select(stamp.label("stamp"), literal(kind).label("kind"), key.label("key"),
                       excerpt.label("excerpt"), note.label("note"), cast(literal(None), JSON).label("personal")).where(model.user_id == user.id)
        if before:
            query = query.where(tuple_(stamp, literal(kind), key) <
                                tuple_(before.stamp, before.kind, before.key))
        queries.append(query.order_by(stamp.desc(), key.desc()).limit(limit + 1))

    combined = union_all(*queries).subquery()
    c = combined.c
    rows = (await db.execute(select(combined).order_by(
        c.stamp.desc(), c.kind.desc(), c.key.desc()).limit(limit + 1))).all()
    await fill_links(db, user, rows[:limit])
    entries = [PathEntry(kind=r.kind, key=r.key, excerpt=r.excerpt, observation=r.note, personal=r.personal,
                         time=r.personal["day"] if r.personal else r.stamp.replace(tzinfo=timezone.utc).astimezone(zone).isoformat())
               for r in rows[:limit]]
    cursor = None
    if len(rows) > limit:
        last = rows[limit - 1]
        cursor = PathCursor(stamp=last.stamp, kind=last.kind, key=last.key)
    return PathPage(today=datetime.now(zone).date(), zone=zone.key, entries=entries, before=cursor)
