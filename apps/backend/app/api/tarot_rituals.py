"""Saved thematic tarot sessions. Base readings never depend on a model provider."""
import json
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.deps import get_db, get_current_user
from app.models.natal_chart import NatalChart
from app.models.user import User
from app.models.tarot_reading import TarotReading
from app.services.tarot_pairs import pair_prompt

router = APIRouter(prefix="/rituals")
CATALOG = json.loads((Path(__file__).parents[1] / 'data/tarot_rituals.json').read_text())
SPREADS = {item['id']: item for item in CATALOG['spreads']}


class RitualRequest(BaseModel):
    request_id: UUID
    previous_id: UUID | None = None
    spread_id: str
    question: str = Field(default='', max_length=1000)
    include_natal: bool = False
    reversed_cards: bool = False
    choices: list[int] = Field(min_length=1, max_length=5)

    @field_validator('choices')
    @classmethod
    def valid_choices(cls, values):
        if len(set(values)) != len(values) or any(v < 0 or v > 77 for v in values):
            raise ValueError('Выберите разные карты из колоды.')
        return values


def public_reading(row):
    return {'reading_id': str(row.id), 'previous_id': row.previous_id, 'spread_type': row.spread_type,
            'spread_id': row.spread_type.split(':')[1], 'question': row.question,
            'natal_context': row.natal_context, 'reflection': row.reflection,
            'cards': row.cards, 'interpretation': row.interpretation,
            'timestamp': row.created_at.isoformat() + 'Z'}


def draw_cards(spread, choices, reversed_cards):
    deck = secrets.SystemRandom().sample(CATALOG['cards'], 78)
    cards = []
    for position, choice in zip(spread['positions'], choices):
        card = deck[choice]
        reverse = reversed_cards and bool(secrets.randbelow(2))
        meaning = card['reversed'] if reverse else card['upright']
        action = card['caution' if reverse else 'practice']
        focus = CATALOG['frames'][position].format(action=action)
        cards.append({**card, 'reversed': reverse, 'position': position,
                      'interpretation': f'{meaning} {focus}', 'focus': focus,
                      'number': card['id'] if card['id'] < 22 else (card['id'] - 22) % 14 + 1,
                      'keywords': [card['theme']], 'catalog_version': CATALOG['version']})
    for first, second in zip(cards, cards[1:]):
        first["pair"] = pair_prompt(first, second)
    return cards


def daily_key(user):
    try:
        zone = ZoneInfo(user.timezone or 'UTC')
    except (ZoneInfoNotFoundError, ValueError):
        zone = timezone.utc
    return 'ritual:daily:' + datetime.now(zone).date().isoformat()


@router.get('/daily')
async def daily(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    row = await db.scalar(select(TarotReading).where(
        TarotReading.user_id == user.id, TarotReading.spread_type == daily_key(user)
    ).order_by(TarotReading.created_at))
    return public_reading(row) if row else None


class Reflection(BaseModel):
    text: str = Field(max_length=1000)


@router.put('/reading/{reading_id}/reflection')
async def reflect(reading_id: UUID, data: Reflection, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    row = await db.scalar(select(TarotReading).where(
        TarotReading.id == reading_id, TarotReading.user_id == user.id,
        TarotReading.spread_type.like('ritual:%')).with_for_update())
    if row is None:
        raise HTTPException(404, 'Расклад не найден.')
    row.reflection = data.text.strip() or None
    response = public_reading(row)
    await db.commit()
    return response


# Editorial prompts for these two situations. The planet never enters the draw.
NATAL_PROMPTS = {
    'relationship': ('venus', 'Венера', 'Что для тебя особенно ценно в близости?'),
    'conversation': ('mercury', 'Меркурий', 'Как ты хочешь выразить главное в этом разговоре?'),
}
SIGNS = ('Овен', 'Телец', 'Близнецы', 'Рак', 'Лев', 'Дева', 'Весы', 'Скорпион',
         'Стрелец', 'Козерог', 'Водолей', 'Рыбы')


@router.get('/catalog')
async def catalog():
    return CATALOG


@router.get('/history')
async def history(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.execute(select(TarotReading).where(TarotReading.user_id == user.id,
        TarotReading.spread_type.like('ritual:%')).order_by(TarotReading.created_at.desc()).limit(30))
    return {'readings': [public_reading(row) for row in result.scalars()]}


@router.get('/reading/{reading_id}')
async def read(reading_id: UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    row = await db.get(TarotReading, reading_id)
    if not row or row.user_id != user.id or not row.spread_type.startswith('ritual:'):
        raise HTTPException(404, 'Расклад не найден.')
    return public_reading(row)


@router.get('/reading/{reading_id}/thread')
async def thread(reading_id: UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    # Follow the links in both directions. Never join on question text.
    t = TarotReading
    owned = (t.user_id == user.id, t.spread_type.like("ritual:%"))
    seed = select(t.id, t.previous_id).where(*owned, t.id == reading_id)
    older = seed.cte("older", recursive=True)
    older = older.union(select(t.id, t.previous_id).join(older, t.id == older.c.previous_id).where(*owned))
    newer = seed.cte("newer", recursive=True)
    newer = newer.union(select(t.id, t.previous_id).join(newer, t.previous_id == newer.c.id).where(*owned))
    ids = select(older.c.id).union(select(newer.c.id))
    rows = (await db.scalars(select(t).where(*owned, t.id.in_(ids))
                             .order_by(t.created_at.desc(), t.id.desc()).limit(101))).all()
    if not rows:
        raise HTTPException(404, "Расклад не найден.")
    return {"entries": [{"id": str(r.id), "question": r.question, "reflection": r.reflection,
                         "timestamp": r.created_at.isoformat() + "Z",
                         "cards": [c["name"] for c in r.cards]} for r in reversed(rows[:100])],
            "truncated": len(rows) > 100}


@router.post('/reading')
async def create(data: RitualRequest, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    spread = SPREADS.get(data.spread_id)
    if not spread or len(data.choices) != len(spread['positions']):
        raise HTTPException(422, 'Проверьте расклад и количество карт.')
    await db.execute(select(User.id).where(User.id == user.id).with_for_update())
    previous = await db.get(TarotReading, data.request_id)
    if previous:
        if previous.user_id != user.id or not previous.spread_type.startswith('ritual:'):
            raise HTTPException(409, 'Начните новый сеанс.')
        if previous.previous_id != data.previous_id or previous.spread_type.split(':')[1] != data.spread_id or (previous.question or '') != data.question.strip():
            raise HTTPException(409, 'Этот сеанс уже сохранён с другими параметрами.')
        return public_reading(previous)
    if data.previous_id:
        if data.spread_id == "daily" or not data.question.strip():
            raise HTTPException(422, "Для продолжения сформулируйте вопрос и выберите тематический расклад.")
        parent = await db.scalar(select(TarotReading).where(
            TarotReading.id == data.previous_id, TarotReading.user_id == user.id,
            TarotReading.spread_type.like("ritual:%")).with_for_update())
        if not parent:
            raise HTTPException(404, "Расклад не найден.")
        if await db.scalar(select(TarotReading.id).where(TarotReading.previous_id == parent.id)):
            raise HTTPException(409, "У этого вопроса уже есть продолжение. Откройте последнюю запись.")
    spread_type = 'ritual:' + data.spread_id
    if data.spread_id == 'daily':
        spread_type = daily_key(user)
        result = await db.execute(select(TarotReading).where(TarotReading.user_id == user.id,
            TarotReading.spread_type == spread_type).order_by(TarotReading.created_at))
        existing = result.scalars().first()
        if existing:
            return public_reading(existing)
    count = await db.scalar(select(func.count()).select_from(TarotReading).where(
        TarotReading.user_id == user.id, TarotReading.spread_type.like('ritual:%'),
        TarotReading.created_at >= datetime.utcnow() - timedelta(days=1)))
    if count >= 30:
        raise HTTPException(429, 'За последние сутки сохранено 30 раскладов. Вернитесь к своей истории или попробуйте позже.')
    cards = draw_cards(spread, data.choices, data.reversed_cards)
    themes = '; '.join(f'{c["position"]} — {c["name"]} ({"перевёрнутая" if c["reversed"] else "прямая"})' for c in cards)
    summary = f'Мирастрос предлагает посмотреть на тему «{spread["title"]}» через эти образы: {themes}. Прочитай их в порядке позиций, отметь связь со своим опытом и выбери один посильный шаг. Карты не устанавливают фактов о других людях и не гарантируют события.'
    natal_context = None
    if data.include_natal and data.spread_id in NATAL_PROMPTS:
        chart = await db.scalar(select(NatalChart).where(NatalChart.user_id == user.id))
        key, planet, prompt = NATAL_PROMPTS[data.spread_id]
        position = (chart.planets or {}).get(key) if chart else None
        index = position.get('sign_num') if isinstance(position, dict) else None
        if type(index) is int and 0 <= index < len(SIGNS):
            natal_context = {'chart_id': chart.id, 'calculated_at': chart.calculated_at.isoformat(),
                            'planet': planet, 'sign': SIGNS[index], 'prompt': prompt,
                            'rule': 'mirastros-natal-reflection/1'}
    row = TarotReading(previous_id=data.previous_id, natal_context=natal_context, id=data.request_id, user_id=user.id, spread_type=spread_type,
        question=data.question.strip(), cards=cards, interpretation=summary, created_at=datetime.utcnow())
    db.add(row)
    await db.flush()
    response = public_reading(row)
    await db.commit()
    return response


class NatalLookup(BaseModel):
    calculated_at: datetime
    planet: str = Field(max_length=16)
    consent: bool


@router.post("/natal-links")
async def natal_links(data: NatalLookup, db: AsyncSession = Depends(get_db),
                      user: User = Depends(get_current_user)):
    """Only explicit saved references to the displayed version of this chart."""
    if not data.consent:
        raise HTTPException(403, "Нужно согласие на сопоставление")
    allowed = {key: label for key, label, _ in NATAL_PROMPTS.values()}
    if data.planet not in allowed:
        return []
    chart = await db.scalar(select(NatalChart).where(NatalChart.user_id == user.id))
    stamp = data.calculated_at
    if stamp.tzinfo:
        stamp = stamp.astimezone(timezone.utc).replace(tzinfo=None)
    if not chart or chart.calculated_at != stamp:
        return []
    context = TarotReading.natal_context
    # Older installs retained calculated_at across recalculations. Exclude earlier snapshots.
    rows = (await db.execute(select(TarotReading.id, TarotReading.created_at).where(
        TarotReading.user_id == user.id,
        TarotReading.created_at >= (chart.updated_at or chart.calculated_at),
        context["chart_id"].as_string() == str(chart.id),
        context["calculated_at"].as_string() == chart.calculated_at.isoformat(),
        context["planet"].as_string() == allowed[data.planet],
        context["rule"].as_string() == "mirastros-natal-reflection/1",
    ).order_by(TarotReading.created_at.desc(), TarotReading.id.desc()).limit(5))).all()
    return [{"id": str(row.id), "date": row.created_at.isoformat() + "Z"} for row in rows]
