import os
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.api import history
from app.core.database import engine
from app.models.dream_interpretation import DreamInterpretation as Dream
from app.models.natal_chart import NatalChart
from app.models.tarot_reading import TarotReading as Tarot
from app.models.user import User
from app.services.day_links import day_links


@pytest.mark.skipif(os.getenv("MIRASTROS_TEST_POSTGRES") != "1", reason="needs test postgres")
@pytest.mark.asyncio
async def test_day_links():
    async with engine.connect() as conn:
        tx = await conn.begin()
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
            owner, other = [User(full_name="test", email=f"{uuid4()}@example.org",
                                 timezone="Europe/Moscow") for _ in range(2)]
            db.add_all([owner, other])
            await db.flush()
            now = datetime(2026, 12, 31, 21, 1, tzinfo=timezone.utc)
            stamp = now.replace(tzinfo=None)
            chosen = Tarot(user_id=owner.id, spread_type="ritual:test", interpretation="private",
                           cards=[], created_at=stamp - timedelta(days=1),
                           natal_context={"planet":"Венера", "sign":"Овен", "secret":"private"})
            daily = Tarot(user_id=owner.id, spread_type="ritual:daily:2027-01-01", interpretation="private",
                          cards=[], created_at=stamp, reflection="Секрет о море")
            chart = NatalChart(user_id=owner.id, planets={"moon":{"sign_num":0}}, houses={}, aspects=[])
            db.add_all([chosen, daily, chart])
            await db.flush()
            dream = Dream(user_id=owner.id, dream_description="На реке", interpretation="private",
                          reading_context={"reading_id":str(chosen.id)}, created_at=stamp)
            db.add(dream)
            await db.flush()
            result = await day_links(db, owner, now)
            assert result["date"] == "2027-01-01" and result["natal_moon"] == 0
            assert result["pair"]["selected"] and result["pair"]["labels"] == []
            assert result["pair"]["natal"]["planet"] == "Венера"
            assert all(word not in str(result) for word in ("private", "Секрет", "На реке"))
            empty = await day_links(db, other, now)
            assert empty["pair"] is None and empty["natal_moon"] is None
            extra = [Dream(user_id=owner.id, dream_description="Море, море", interpretation="private",
                           created_at=stamp - timedelta(minutes=i)) for i in [3, 5]]
            db.add_all(extra + [Dream(user_id=other.id, dream_description="Море", interpretation="private",
                                       created_at=stamp)])
            await db.flush()
            linked = await day_links(db, owner, now)
            assert linked["pair"]["selected"]
            assert [r["dream"] for r in linked["alternatives"]] == [str(d.id) for d in extra]
            assert linked["repeated"] == [{"label": "Вода", "dreams": 2, "readings": 1}]
            assert all(word not in str(linked) for word in ("private", "Секрет", "Море"))
            for entry in extra:
                await db.delete(entry)
            await db.delete(chosen)
            chart.planets = {"moon":{"sign_num":True}}
            await db.flush()
            result = await day_links(db, owner, now)
            assert result["natal_moon"] is None
            assert result["pair"]["daily"] and not result["pair"]["selected"]
            assert result["pair"]["labels"] == ["Вода"]
            assert not (await day_links(db, owner, now - timedelta(seconds=1)))["pair"]
            assert (await day_links(db, owner, now + timedelta(days=6)))["pair"]
            assert not (await day_links(db, owner, now + timedelta(days=7)))["pair"]
            app = FastAPI()
            app.include_router(history.router)
            app.dependency_overrides[history.get_db] = lambda: db
            app.dependency_overrides[history.get_current_user] = lambda: owner
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
                path = "/history/day-links"
                data = {"account": str(owner.id)}
                assert (await c.post(path, json=data)).status_code == 422
                assert (await c.post(path, json=dict(account=str(other.id), consent=True))).status_code == 409
                res = await c.post(path, json=dict(data, consent=True))
                assert res.status_code == 200 and "no-store" in res.headers["cache-control"]
        await tx.rollback()
    await engine.dispose()


def test_priority_and_no_unrelated_pair():
    from types import SimpleNamespace
    from app.services.day_links import linked_pair

    day = "2026-03-10"
    dream = SimpleNamespace(dream_description="Пошла к морю", reading_context=None, created_at=4)
    latest = SimpleNamespace(id="new", question="Путь к реке", reflection=None,
                             spread_type="ritual:test", created_at=3)
    daily = SimpleNamespace(id="daily", question="", reflection="Вода",
                            spread_type="ritual:daily:" + day, created_at=1)
    assert linked_pair([dream], [latest, daily], day)[2] is daily
    assert linked_pair([dream], [latest, daily], "2026-03-11")[2] is latest
    dream.dream_description = "Домашний уют"
    assert linked_pair([dream], [latest, daily], day) is None
    assert linked_pair([dream], [], day) is None
    assert linked_pair([], [latest], day) is None


@pytest.mark.skipif(os.getenv("MIRASTROS_TEST_POSTGRES") != "1", reason="needs test postgres")
@pytest.mark.asyncio
async def test_chart_links_and_utc_events(monkeypatch):
    from unittest.mock import AsyncMock
    from app.api.tarot_rituals import natal_links, NatalLookup
    from app.services.email import EmailService
    from app.services.analytics import AnalyticsService, EventType, external_analytics
    monkeypatch.setattr(external_analytics, "track_event", AsyncMock())
    async with engine.connect() as conn:
        tx = await conn.begin()
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
            owner, other = [User(full_name="test", email=f"{uuid4()}@example.org") for _ in range(2)]
            db.add_all([owner, other])
            await db.flush()
            for kind in (EventType.USER_REGISTERED, EventType.USER_LOGIN):
                event = await AnalyticsService.track_event(db, kind, owner.id)
                assert event.timestamp.tzinfo is None and event.user_id == owner.id
            verify = await EmailService.create_verification_token(db, owner)
            await db.refresh(owner)
            assert await EmailService.verify_email_token(db, verify) is owner
            assert await EmailService.verify_email_token(db, verify) is None
            reset = await EmailService.create_password_reset_token(db, owner)
            await db.refresh(owner)
            assert await EmailService.verify_password_reset_token(db, reset) is owner
            owner.password_reset_expires = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=1)
            await db.flush()
            assert await EmailService.verify_password_reset_token(db, reset) is None
            chart = NatalChart(user_id=owner.id, planets={}, houses={}, aspects=[])
            db.add(chart)
            await db.flush()
            context = {"chart_id": chart.id, "calculated_at": chart.calculated_at.isoformat(),
                       "planet": "Венера", "rule": "mirastros-natal-reflection/1"}
            for person in (other, owner):
                db.add(Tarot(user_id=person.id, spread_type="ritual:relationship", cards=[],
                             natal_context=context, interpretation="private"))
            await db.flush()
            data = NatalLookup(planet="venus", consent=True, calculated_at=chart.calculated_at)
            assert await natal_links(data, db, other) == []
            result = await natal_links(data, db, owner)
            assert len(result) == 1 and set(result[0]) == {"id", "date"}
        await tx.rollback()
    await engine.dispose()
