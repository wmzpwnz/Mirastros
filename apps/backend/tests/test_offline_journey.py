"""One real API path per direction on an isolated PostgreSQL transaction."""
import os
from uuid import uuid4

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import engine, get_db
from app.core.deps import get_current_user
from app.main import app
from app.models.user import User, SubscriptionTier

PLACE = {"city": "Дашогуз", "latitude": 41.8331323, "longitude": 59.9708311}
BIRTH = {"birth_date": "1990-04-13", "birth_time": "05:00"}
NATAL = dict(BIRTH, **PLACE, country="Туркменистан", name="Александр", house_system="placidus")


@pytest.mark.skipif(os.getenv("MIRASTROS_TEST_POSTGRES") != "1", reason="Disposable PostgreSQL")
@pytest.mark.asyncio
async def test_offline_journey(monkeypatch):
    async def offline(*args, **kwargs):
        raise AssertionError("Unexpected external HTTP request")

    async with engine.connect() as conn:
        transaction = await conn.begin()
        try:
            async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
                user = User(email=f"{uuid4()}@example.org", full_name="Тест", subscription_tier=SubscriptionTier.PLATINUM)
                db.add(user)
                await db.flush()
                monkeypatch.setitem(app.dependency_overrides, get_db, lambda: db)
                monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: user)
                monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", offline)
                cases = {
                    "/natal/calculate": dict(birth_data=NATAL, generate_interpretation=False),
                    "/tarot/rituals/reading": dict(request_id=str(uuid4()), spread_id="daily", choices=[1]),
                    "/destiny-matrix/atlas": dict(birth_date=BIRTH["birth_date"]),
                    "/horoscope/daily/aries": None,
                    "/runes/reading": dict(spread_type="three-rune"),
                    "/numerology/calculate": dict(full_name="Александр", birth_date=BIRTH["birth_date"]),
                    "/dreams/interpret": dict(dream_description="Я вижу маяк и мост над тихой рекой."),
                    "/lunar/current": None,
                    "/synastry/calculate": dict(person1_birth_data=NATAL, person2_birth_data=dict(NATAL, birth_date="1984-10-31"), generate_interpretation=False),
                    "/transits/personal": {},
                    "/lenormand/reading": dict(spread_type="three-card"),
                    "/iching/consultation": dict(question="Как обдумать перемены?"),
                    "/chakra/analyze": dict(birth_date=BIRTH["birth_date"]),
                    "/crystals/recommend": {},
                    "/rituals/meditation": {"goal":"peace"},
                    "/horary/ask": dict(question="Что для меня важно в работе?", place=PLACE),
                    "/solar-return/calculate": dict(BIRTH, year=2027, place=PLACE, return_place=PLACE),
                    "/karmic/analyze": dict(BIRTH, place=PLACE),
                    "/mandala/generate": dict(birth_date=BIRTH["birth_date"], intention="покой"),
                }
                failures = []
                transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
                async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                    for path, data in cases.items():
                        res = await client.get(path) if data is None else await client.post(path, json=data)
                        if not res.is_success or not res.json():
                            failures.append((path, res.status_code, res.text[:220]))
                    for url in ("/horoscope/personal/day?day=2026-12-29", "/rituals/library", "/crystals/all", "/journal/entries"):
                        r = await client.get(url)
                        if not r.is_success:
                            failures.append((url,r.status_code,r.text[:160]))
                assert not failures, str(failures)
        finally:
            await transaction.rollback()
            await engine.dispose()


@pytest.mark.asyncio
@pytest.mark.skipif(os.getenv("MIRASTROS_TEST_POSTGRES") != "1", reason="Disposable PostgreSQL")
async def test_sandbox_and_memory(monkeypatch):
    from datetime import datetime, timedelta
    from types import SimpleNamespace
    from unittest.mock import AsyncMock
    from fastapi import HTTPException
    from app.api.observations import Observation, add_note, notes, due, remove_note
    from app.api.payments import yookassa_webhook
    from app.models.tarot_reading import TarotReading
    from app.models.journal_entry import JournalEntry
    from app.services.subscription_checkout import checkout
    from app.services.payment import YooKassaService
    from app.core.config import get_settings
    from app.services.history_service import delete_consultation
    from app.services.journal import JournalService

    async with engine.connect() as conn:
        transaction = await conn.begin()
        try:
            async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
                user, other = [User(email=f"{uuid4()}@example.org", full_name="Test") for _ in range(2)]
                db.add_all([user, other])
                await db.flush()
                source = TarotReading(user_id=user.id, spread_type="ritual:test", cards=[{"name":"Маг"}],
                                      interpretation="Text")
                db.add(source)
                await db.flush()
                path = ("tarot",source.id)
                saved = await add_note(*path, Observation(text="Что изменилось", remind=True), db, user)
                assert not await due(db, user)
                note = await db.get(JournalEntry, saved["id"])
                note.created_at = datetime.utcnow()-timedelta(days=22)
                await db.flush()
                assert (await due(db, user))["card"] == "Маг"
                assert not await due(db, other)
                from app.api.observations import month, ThemeRequest, cancel_reminder
                with pytest.raises(HTTPException):
                    await month(ThemeRequest(), db, user)
                consent = ThemeRequest(consent=True)
                assert not (await month(consent, db, other))["rows"]
                own = (await month(consent, db, user))["rows"]
                assert own[0]["origin"] == f"tarot/{source.id}" and own[0]["remind"]
                with pytest.raises(HTTPException):
                    await cancel_reminder(note.id, db, other)
                await cancel_reminder(note.id, db, user)
                assert not await due(db, user)
                assert len((await month(consent, db, user))["rows"]) == 1
                with pytest.raises(HTTPException):
                    await notes(*path, db, other)
                with pytest.raises(HTTPException):
                    await remove_note(*path, note.id, db, other)
                await add_note(*path, Observation(text="Итог"), db, user)
                assert not await due(db,user)
                assert len(await notes(*path, db, user)) == 2
                assert await delete_consultation(db,str(user.id),"tarot",str(source.id))
                assert not await JournalService(None).get_entries(db,str(user.id))
                entry = await JournalService(None).create_entry(db,str(user.id),"Тема","Мой день","reflection",metadata={"mood":"OK"})
                assert entry["metadata"]["mood"] == "OK"
                cfg = get_settings()
                monkeypatch.setattr(cfg, "SUBSCRIPTION_SANDBOX", False)
                with pytest.raises(HTTPException):
                    await checkout(db,user,SubscriptionTier.PREMIUM,"monthly")
                monkeypatch.setattr(cfg, "SUBSCRIPTION_SANDBOX", True)
                monkeypatch.setattr(cfg, "YOOKASSA_SECRET_KEY", "test_fixture")
                monkeypatch.setattr(cfg, "YOOKASSA_SHOP_ID", "fixture")
                monkeypatch.setattr(cfg, "FRONTEND_URL", "https://staging.example.org")
                for tier, amount, paid in [(SubscriptionTier.PREMIUM,"999.00",True),
                                           (SubscriptionTier.PLATINUM,"2999.00",False)]:
                    key = str(uuid4())
                    gateway = AsyncMock(return_value={"id":key,"test":True,
                        "confirmation":{"confirmation_url":"https://yoomoney.ru/test"}})
                    monkeypatch.setattr(YooKassaService, "create_payment", gateway)
                    result = await checkout(db,user,tier,"monthly",upgrade=not paid)
                    assert user.subscription_tier != tier
                    job = dict(id=key, test=True, paid=paid, status="succeeded" if paid else "canceled",
                               metadata=gateway.await_args.kwargs["metadata"],amount=dict(value="1.00",currency="RUB"))
                    assert job["metadata"]["subscription_id"] == result["subscription_id"]
                    service = SimpleNamespace(yookassa=SimpleNamespace(get_payment=AsyncMock(return_value=job)))
                    req = SimpleNamespace(json=AsyncMock(return_value={"object":{"id":key}}))
                    with pytest.raises(HTTPException):
                        await yookassa_webhook(req, db, service, None)
                    job["amount"]["value"] = amount
                    assert (await yookassa_webhook(req, db, service, None))["status"]=="ok"
                    assert (await yookassa_webhook(req, db, service, None))["status"]=="ignored"
                    assert user.subscription_tier == SubscriptionTier.PREMIUM
                from app.api.admin import get_subscription_stats
                totals = await get_subscription_stats(db, user)
                assert totals.monthly_revenue == totals.annual_revenue == 0
        finally:
            await transaction.rollback()
            await engine.dispose()


def test_expired_access_before_scheduled_cleanup():
    from datetime import datetime, timedelta, timezone
    from types import SimpleNamespace
    from app.core.access_control import FeatureAccessControl
    from app.models.user import SubscriptionTier
    from app.services.subscription import subscription_service

    account = SimpleNamespace(subscription_tier=SubscriptionTier.PLATINUM, subscription_expires=None)
    assert FeatureAccessControl.check_feature_access(account, "solar_return")
    account.subscription_expires = datetime.now(timezone.utc) - timedelta(seconds=1)
    assert not FeatureAccessControl.check_feature_access(account, "solar_return")
    assert not subscription_service.get_subscription_status(account, None)["is_active"]


@pytest.mark.asyncio
async def test_readiness_requires_free_reading_quotas(monkeypatch):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock
    from fastapi import HTTPException
    from app.api import health

    monkeypatch.setattr(health.health_checker, "run_health_checks", AsyncMock(return_value={}))
    quota = SimpleNamespace(ping=AsyncMock(side_effect=ConnectionError("private address")))
    monkeypatch.setattr(health.redis_client, "redis", quota)
    with pytest.raises(HTTPException) as error:
        await health.readiness_check(AsyncMock())
    assert error.value.status_code == 503
    assert "private" not in error.value.detail
    quota.ping = AsyncMock(return_value=True)
    assert await health.readiness_check(AsyncMock()) == {"status": "ready"}


def test_openapi_paths_and_schema_references():
    """Structural coverage of every exposed operation, including optional modules."""
    import re
    schema = app.openapi()
    operations = set()
    for path, methods in schema["paths"].items():
        for operation in methods.values():
            key = operation["operationId"]
            assert key not in operations, key
            operations.add(key)
            parameters = {param["name"] for param in operation.get("parameters", [])
                          if param["in"] == "path" and param["required"]}
            assert parameters == set(re.findall(r"{([^}]+)}", path)), path
            assert operation["responses"], key

    def inspect(node):
        if isinstance(node, dict):
            if "$ref" in node:
                reference = node["$ref"]
                assert reference.startswith("#/"), reference
                found = schema
                for field in reference[2:].split("/"):
                    found = found[field.replace("~1", "/").replace("~0", "~")]
            for value in node.values():
                inspect(value)
        elif isinstance(node, list):
            for value in node:
                inspect(value)

    inspect(schema)
