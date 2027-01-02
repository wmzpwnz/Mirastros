from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.api import notifications as api


@pytest.mark.asyncio
async def test_notification_routes_reject_cross_account_and_guest_requests():
    app = FastAPI()
    app.include_router(api.router)
    app.dependency_overrides[api.get_db] = lambda: None
    other = str(uuid4())
    data = {"user_id": other, "push_token": "local", "platform": "ios"}
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test/notifications/") as c:
        assert (await c.post("register", json=data)).status_code in (401, 403)
        app.dependency_overrides[api.get_current_user] = lambda: SimpleNamespace(
            id=uuid4(), email_verified=False, is_active=True)
        for path in ["register", "unregister", "subscribe/transits", "subscribe/lunar"]:
            assert (await c.post(path, json=data)).status_code == 403
        assert (await c.post("unsubscribe/transits", params={"user_id": other})).status_code == 403
        assert (await c.get("preferences/" + other)).status_code == 403
        assert (await c.put("preferences/" + other, json={})).status_code == 403
        params = dict(user_id=other, phase_name="phase", phase_description="description")
        assert (await c.post("send/lunar", params=params)).status_code == 403


@pytest.mark.asyncio
async def test_linked_accounts_continue_one_question(monkeypatch):
    """Real handlers, JWT, PostgreSQL. Only the external identity providers are simulated."""
    import os
    from unittest.mock import AsyncMock
    from sqlalchemy.ext.asyncio import AsyncSession
    from app.api import auth, social_auth, tarot
    from app.core.database import engine
    from app.schemas.social_auth import TelegramAuthData, VKAuthData
    from app.services.social_auth import SocialAuthService

    if os.getenv("MIRASTROS_TEST_POSTGRES") != "1":
        pytest.skip("requires a migrated test database")
    for provider, info in [
        ("telegram", TelegramAuthData(telegram_id=str(uuid4()), first_name="Ирина")),
        ("vk", VKAuthData(vk_id=str(uuid4()), first_name="Ирина")),
    ]:
        monkeypatch.setattr(SocialAuthService, "verify_" + provider, staticmethod(AsyncMock(return_value=info)))

    app = FastAPI()
    for module in [auth, social_auth, tarot]:
        app.include_router(module.router)
    async with engine.connect() as conn:
        transaction = await conn.begin()
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
            app.dependency_overrides[api.get_db] = lambda: db
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
                async def register():
                    result = await c.post("/auth/register", json=dict(email=f"{uuid4()}@example.com",
                                          password=str(uuid4()), full_name="Ирина"))
                    assert result.status_code == 201, result.text
                    return result.json()

                def headers(session):
                    return {"Authorization": "Bearer " + session["access_token"]}

                account = await register()
                other = await register()
                root = "/tarot/rituals/"
                body = dict(request_id=str(uuid4()), question="Работа", choices=[5], spread_id="one-question")
                first = await c.post(root + "reading", json=body, headers=headers(account))
                assert first.status_code == 200
                for provider, proof in [("telegram", {"init_data": "fixture"}), ("vk", {"access_token": "fixture"})]:
                    link = dict(provider=provider, **proof)
                    # A valid launch is not consent to create an account.
                    unlinked = await c.post("/auth/social/resume", json=link)
                    assert unlinked.status_code == 409 and unlinked.json()["detail"] == "account_not_linked"
                    assert (await c.post("/auth/social/link", json=link, headers=headers(account))).status_code == 200
                    assert (await c.post("/auth/social/link", json=link, headers=headers(other))).status_code == 400
                    launched = (await c.post("/auth/social/" + provider, json=proof)).json()
                    assert launched["user"]["id"] == account["user"]["id"]
                    resumed = await c.post("/auth/social/resume", json=link)
                    assert resumed.status_code == 200 and resumed.json()["user"]["id"] == account["user"]["id"]
                    assert (await c.get("/auth/me", headers=headers(resumed.json()))).status_code == 200
                    history = (await c.get(root + "history", headers=headers(launched))).json()["readings"]
                    assert history == [first.json()]
                next_body = dict(body, request_id=str(uuid4()), previous_id=body["request_id"], question="Что изменилось?")
                for session in [launched, account]:
                    result = await c.post(root + "reading", json=next_body, headers=headers(session))
                    assert result.json()["reading_id"] == next_body["request_id"]
                assert len((await c.get(root + "history", headers=headers(account))).json()["readings"]) == 2
                assert (await c.get(root + "history", headers=headers(other))).json()["readings"] == []
                assert (await c.get(root + "reading/" + body["request_id"], headers=headers(other))).status_code == 404
        await transaction.rollback()
