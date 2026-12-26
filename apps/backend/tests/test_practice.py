"""Exercise report ownership and the anonymous link on disposable PostgreSQL."""
import os
from datetime import datetime, timedelta
from uuid import UUID, uuid4

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.api import practice
from app.core.database import engine
from app.models.practice import PracticeReport
from app.models.user import User


@pytest.mark.skipif(os.getenv("MIRASTROS_TEST_POSTGRES") != "1", reason="needs test postgres")
@pytest.mark.asyncio
async def test_reports():
    app = FastAPI()
    app.include_router(practice.router)
    async with engine.connect() as conn:
        tx = await conn.begin()
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
            owner, other = [User(full_name="test", email=f"{uuid4()}@example.org") for _ in range(2)]
            db.add_all([owner, other])
            await db.flush()
            deps = app.dependency_overrides
            deps[practice.get_db] = lambda: db
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
                assert (await c.get("/practice")).status_code in (401, 403)
                deps[practice.get_current_user] = lambda: owner
                data = {"birth_date": "1984-10-31"}
                assert (await c.post("/practice", json=data)).status_code == 422
                assert (await c.post("/practice", json=dict(consent=True, birth_date="1984-02-31"))).status_code == 422
                res = await c.post("/practice", json=dict(data, consent=True))
                assert res.status_code == 201
                result = res.json()
                points = result["atlas"]["positions"]
                assert result["verified"] and len(points) == 19 and points[4]["value"] == 9
                path = "/practice/" + result["id"]
                grant = path + "/grant"
                opts = dict(days=7, disclose_date=True)
                assert (await c.post(grant, json=dict(days=7))).status_code == 422
                deps[practice.get_current_user] = lambda: other
                assert (await c.get("/practice")).json() == []
                assert (await c.get(path)).status_code == 404
                assert (await c.delete(path)).status_code == 404
                assert (await c.post(grant, json=opts)).status_code == 404
                assert (await c.delete(grant)).status_code == 404
                deps[practice.get_current_user] = lambda: owner

                async def issue():
                    return {"token": (await c.post(grant, json=opts)).json()["token"]}

                first = await issue()
                second = await issue()
                row = await db.get(PracticeReport, UUID(result["id"]))
                assert row.token_hash != second["token"]
                del deps[practice.get_current_user]
                assert (await c.post("/practice/open", json=first)).status_code == 404
                opened = await c.post("/practice/open", json=second)
                assert "no-store" in opened.headers["cache-control"]
                assert opened.json()["atlas"] == result["atlas"]
                deps[practice.get_current_user] = lambda: owner
                assert (await c.delete(grant)).status_code == 200
                assert (await c.post("/practice/open", json=second)).status_code == 404
                third = await issue()
                row.expires = datetime.utcnow() - timedelta(days=1)
                row.snapshot = dict(row.snapshot, positions=[])
                await db.flush()
                assert (await c.post("/practice/open", json=third)).status_code == 404
                assert (await c.get(path)).json()["verified"] is False
                assert (await c.delete(path)).status_code == 200
                assert (await c.get("/practice")).json() == []
        await tx.rollback()
    await engine.dispose()
