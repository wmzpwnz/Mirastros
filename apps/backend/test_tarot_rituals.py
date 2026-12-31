"""Thematic tarot catalogue, persistence, privacy and retry safety."""
import os
from datetime import date
from uuid import uuid4

import httpx
import pytest
import pytest_asyncio
from fastapi import FastAPI, Depends, Header
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
import app.models
from app.api import dream
from app.api import tarot_rituals as rituals
from app.models.natal_chart import NatalChart
from app.models.dream_interpretation import DreamInterpretation
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.models.tarot_reading import TarotReading


@pytest_asyncio.fixture
async def client():
    url = os.environ.get('EXPLANATIONS_TEST_DATABASE_URL')
    admin = None
    schema = 'tarot_ritual_test_' + uuid4().hex
    if url:
        admin = create_async_engine(url)
        async with admin.begin() as conn:
            await conn.execute(text(f'CREATE SCHEMA "{schema}"'))
        engine = create_async_engine(url, connect_args={'server_settings': {'search_path': schema}})
    else:
        engine = create_async_engine('sqlite+aiosqlite:///:memory:')
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with engine.begin() as conn:
        for model in [User, TarotReading, NatalChart, DreamInterpretation]:
            await conn.run_sync(model.__table__.create)
    ids = [uuid4(), uuid4()]
    async with sessions() as db:
        db.add_all([User(id=uid, email=f'{uid}@example.com', full_name='Анна', subscription_tier='premium', birth_date=date(1984,10,31)) for uid in ids])
        await db.flush()
        db.add(NatalChart(user_id=ids[0], planets={'venus': {'sign_num': 2}}, houses=[], aspects=[]))
        await db.commit()
    app = FastAPI()
    app.include_router(rituals.router)
    app.include_router(dream.router)
    async def database():
        async with sessions() as db:
            yield db
    async def user(x_test_user: int = Header(default=0), db=Depends(get_db)):
        return (await db.execute(select(User).where(User.id == ids[x_test_user]))).scalar_one()
    app.dependency_overrides[get_db] = database
    app.dependency_overrides[get_current_user] = user
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as request:
        yield request
    await engine.dispose()
    if admin:
        async with admin.begin() as conn:
            await conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        await admin.dispose()


@pytest.mark.asyncio
async def test_catalog_and_persistence(client):
    catalog = (await client.get('/rituals/catalog')).json()
    assert len(catalog['cards']) == 78
    assert len({c['id'] for c in catalog['cards']}) == 78
    assert len(catalog['spreads']) == 15
    assert all(c['upright'] and c['reversed'] for c in catalog['cards'])
    for spread in catalog['spreads']:
        data = {'request_id':str(uuid4()), 'spread_id':spread['id'], 'choices':list(range(len(spread['positions']))), 'question':'Мой вопрос'}
        response = await client.post('/rituals/reading', json=data)
        assert response.status_code == 200, response.text
        result = response.json()
        assert len(set(c['id'] for c in result['cards'])) == len(spread['positions'])
        assert [c['position'] for c in result['cards']] == spread['positions']
        assert not any(c['reversed'] for c in result['cards'])
        assert (await client.post('/rituals/reading', json=data)).json() == result
        assert (await client.get('/rituals/reading/'+result['reading_id'])).json() == result
        assert (await client.get('/rituals/reading/'+result['reading_id'],headers={'x-test-user':'1'})).status_code == 404
    assert len((await client.get('/rituals/history')).json()['readings']) == 15
    assert not (await client.get('/rituals/history',headers={'x-test-user':'1'})).json()['readings']


@pytest.mark.asyncio
async def test_daily_and_validation(client):
    data={'request_id':str(uuid4()),'spread_id':'daily','choices':[5]}
    first=(await client.post('/rituals/reading',json=data)).json()
    data.update(request_id=str(uuid4()),choices=[27])
    assert (await client.post('/rituals/reading',json=data)).json() == first
    for values in ([1,1,1],[-1],[78],[]):
        assert (await client.post('/rituals/reading',json={**data,'choices':values})).status_code==422
    assert (await client.post('/rituals/reading',json={**data,'spread_id':'unknown'})).status_code==422
    assert (await client.post('/rituals/reading',json={**data,'spread_id':'conversation'})).status_code==422


def test_reverse_and_legacy_card_schema(monkeypatch):
    from app.schemas.tarot import DrawnCard
    monkeypatch.setattr(rituals.secrets, 'randbelow', lambda n: 1)
    cards = rituals.draw_cards(rituals.SPREADS['conversation'], [0,2,4,6,8], True)
    assert all(card['reversed'] for card in cards)
    for card in cards:
        assert DrawnCard.model_validate(card).name
        assert 'перевёрнутом' in card['interpretation']


@pytest.mark.asyncio
async def test_daily_link_and_private_reflection(client):
    assert (await client.get('/rituals/daily')).json() is None
    data = {'request_id': str(uuid4()), 'spread_id': 'daily', 'choices': [17]}
    saved = (await client.post('/rituals/reading', json=data)).json()
    assert (await client.get('/rituals/daily')).json() == saved
    path = '/rituals/reading/' + saved['reading_id'] + '/reflection'
    assert (await client.put(path, json={'text': ' Заметка '})).json()['reflection'] == 'Заметка'
    assert (await client.get('/rituals/daily')).json()['cards'] == saved['cards']
    assert (await client.get('/rituals/daily', headers={'x-test-user': '1'})).json() is None
    assert (await client.put(path, json={'text': ''}, headers={'x-test-user': '1'})).status_code == 404
    assert (await client.put(path, json={'text': ''})).json()['reflection'] is None


@pytest.mark.asyncio
async def test_selected_experiences(client):
    payload = {'request_id': str(uuid4()), 'spread_id': 'relationship', 'include_natal': True,
               'choices': list(range(len(rituals.SPREADS['relationship']['positions'])))}
    result = (await client.post('/rituals/reading', json=payload)).json()
    assert result['natal_context']['sign'] == 'Близнецы'
    assert result['natal_context']['planet'] == 'Венера'
    assert (await client.post('/rituals/reading', json=payload)).json() == result
    payload.update(request_id=str(uuid4()), include_natal=False)
    assert (await client.post('/rituals/reading', json=payload)).json()['natal_context'] is None
    dream_data = {'dream_description': 'Мне приснился дом за рекой.'}
    standalone = await client.post('/dreams/interpret', json=dream_data)
    assert standalone.status_code == 200, standalone.text
    assert standalone.json()['reading_context'] is None
    dream_data['reading_id'] = result['reading_id']
    linked = (await client.post('/dreams/interpret', json=dream_data)).json()
    assert linked['dream_id']
    assert linked['reading_context']['reading_id'] == result['reading_id']
    assert [c['name'] for c in linked['reading_context']['cards']] == [c['name'] for c in result['cards']]
    assert (await client.post('/dreams/interpret', json=dream_data, headers={'x-test-user':'1'})).status_code == 404


def test_every_orientation_and_position_has_a_distinct_prompt():
    catalog = rituals.CATALOG
    slots = {p for s in catalog["spreads"] for p in s["positions"]}
    assert slots == set(catalog["frames"]) and len(slots) == 48
    prompts = {catalog["frames"][p].format(action=card[k])
               for p in slots for card in catalog["cards"] for k in ("practice", "caution")}
    assert len(prompts) == 48 * 78 * 2
    assert all(text.endswith((".", "?")) for text in prompts)


@pytest.mark.asyncio
async def test_question_history_is_explicit_private_and_idempotent(client):
    url = "/rituals/reading"
    first = dict(request_id=str(uuid4()), spread_id="one-question", choices=[3], question="Смена работы?")
    saved = (await client.post(url, json=first)).json()
    assert saved["cards"][0]["focus"] in saved["cards"][0]["interpretation"]
    await client.post(url, json=dict(first, request_id=str(uuid4())))
    second = dict(first, previous_id=first["request_id"], request_id=str(uuid4()), question="Что уточнить?")
    other = {"x-test-user": "1"}
    assert (await client.post(url, json=second, headers=other)).status_code == 404
    assert (await client.post(url, json=dict(second, question=" "))).status_code == 422
    assert (await client.post(url, json=dict(second, spread_id="daily"))).status_code == 422
    for data in [second, second, dict(second, previous_id=second["request_id"], request_id=str(uuid4()), question="Что изменилось?")]:
        result = await client.post(url, json=data)
        assert result.status_code == 200 and result.json()["previous_id"] == data["previous_id"]
    assert (await client.post(url, json=dict(second, request_id=str(uuid4())))).status_code == 409
    assert (await client.post(url, json=dict(second, previous_id=None))).status_code == 409
    for key in [first["request_id"], second["request_id"], data["request_id"]]:
        path = f"{url}/{key}/thread"
        assert (await client.get(path, headers=other)).status_code == 404
        entries = (await client.get(path)).json()["entries"]
        assert [row["question"] for row in entries] == ["Смена работы?", "Что уточнить?", "Что изменилось?"]
    assert (await client.get(url+"/"+first["request_id"])).json() == saved


def test_ordered_pairs_all_draws_and_orientations():
    from itertools import permutations, product
    from app.services.tarot_pairs import pair_prompt, EXAMPLES
    examples = set()
    for left, right in permutations(rituals.CATALOG["cards"], 2):
        perspectives = set()
        for a, b in product((False, True), repeat=2):
            pair = pair_prompt(dict(left, reversed=a), dict(right, reversed=b))
            assert pair["next_id"] == right["id"]
            assert pair["bridge"].endswith("?")
            perspectives.add(pair["orientation"])
            if pair["rule"] == "cards":
                examples.add((left["id"], right["id"]))
        assert len(perspectives) == 4
    assert examples == set(EXAMPLES)
    assert EXAMPLES[7, 9] != EXAMPLES[9, 7]
    single = rituals.draw_cards(rituals.SPREADS["daily"], [0], False)
    assert "pair" not in single[0]
    spread = rituals.draw_cards(rituals.SPREADS["project"], list(range(5)), True)
    assert [c["pair"]["next_id"] for c in spread[:-1]] == [c["id"] for c in spread[1:]]
    assert "pair" not in spread[-1]
