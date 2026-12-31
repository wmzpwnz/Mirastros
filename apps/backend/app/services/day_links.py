"""Read-only, account-local day links. Return evidence, never personal narratives."""
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from app.models.dream_interpretation import DreamInterpretation as Dream
from app.models.natal_chart import NatalChart
from app.models.tarot_reading import TarotReading as Tarot
from app.services.motifs import MOTIFS


def linked_pairs(dreams, cards, day):
    # A recorded choice always precedes a vocabulary match. Within each group
    # prefer today's draw, then the most recent dream and reading.
    images = {
        card.id: {key for key, pattern in MOTIFS.items()
                  if pattern.search(card.question or "") or pattern.search(card.reflection or "")}
        for card in cards
    }
    pairs = []
    for dream in dreams:
        best = None
        ref = (dream.reading_context or {}).get("reading_id")
        found = [key for key, pattern in MOTIFS.items() if pattern.search(dream.dream_description)]
        for card in cards:
            saved = ref == str(card.id)
            labels = [key for key in found if key in images[card.id]]
            if not saved and not labels:
                continue
            daily = card.spread_type == "ritual:daily:" + day
            rank = (saved, daily, dream.created_at, card.created_at)
            if best is None or rank > best[0]:
                best = (rank, dream, card, labels)
        if best:
            pairs.append(best)
    return sorted(pairs, key=lambda match: match[0], reverse=True)


def linked_pair(dreams, cards, day):
    return next(iter(linked_pairs(dreams, cards, day)), None)


async def day_links(db, user, now=None):
    try:
        zone = ZoneInfo(user.timezone or "UTC")
    except (ValueError, ZoneInfoNotFoundError):
        zone = ZoneInfo("UTC")
    now = now or datetime.now(timezone.utc)
    today = now.astimezone(zone).date()
    first = datetime.combine(today - timedelta(days=6), time.min, zone)
    start = first.astimezone(timezone.utc).replace(tzinfo=None)
    end = now.astimezone(timezone.utc).replace(tzinfo=None)

    async def recent(model, *fields, conditions=()):
        stmt = select(model.id, model.created_at, *fields).where(
            model.user_id == user.id, model.created_at.between(start, end), *conditions
        ).order_by(model.created_at.desc(), model.id.desc()).limit(30)
        return (await db.execute(stmt)).all()

    dreams = await recent(Dream, Dream.dream_description, Dream.reading_context)
    cards = await recent(Tarot, Tarot.question, Tarot.reflection, Tarot.spread_type, Tarot.natal_context,
                         conditions=(Tarot.spread_type.like("ritual:%"),))
    moon = await db.scalar(select(NatalChart.planets["moon"]).where(NatalChart.user_id == user.id))
    sign = moon.get("sign_num") if isinstance(moon, dict) else None
    result = dict(version="day-links-1", date=today.isoformat(), timezone=zone.key,
                  natal_moon=sign if type(sign) is int and 0 <= sign < 12 else None, pair=None)
    pairs = []
    matches = linked_pairs(dreams, cards, result["date"])
    def local_date(row):
        return row.created_at.replace(tzinfo=timezone.utc).astimezone(zone).date().isoformat()
    for match in matches:
        (saved, daily, *_), dream, card, labels = match
        context = card.natal_context or {}
        pairs.append(dict(
            dream=str(dream.id), reading=str(card.id), dream_day=local_date(dream),
            reading_day=local_date(card), selected=saved, daily=daily, labels=labels,
            natal=({k: context[k] for k in ("planet", "sign")}
                   if context.get("planet") and context.get("sign") else None)))
    result["pair"] = pairs[0] if pairs else None
    result["alternatives"] = pairs[1:]
    result["repeated"] = []
    for label in MOTIFS:
        linked = [pair for pair in pairs if label in pair["labels"]]
        if len(linked) > 1:
            result["repeated"].append(dict(label=label, dreams=len(linked),
                                           readings=len({pair["reading"] for pair in linked})))
    return result
