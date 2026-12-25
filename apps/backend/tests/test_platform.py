import os
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest
from fastapi import HTTPException, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin import overview, update_user, UpdateUserRequest
from app.api.payments import yookassa_webhook, stripe_webhook, create_payment
from app.schemas.payment import PaymentCreateRequest
from app.core.config import get_settings
from app.core.database import engine
from app.core.deps import require_admin
from app.models.product import Product
from app.models.user import User
from app.models.tarot_reading import TarotReading
from app.models.order import Order
from app.services.shop import ShopService
from app.schemas.shop import OrderCreate


@pytest.mark.asyncio
async def test_access(monkeypatch):
    user = SimpleNamespace(email='editor@example.org', email_verified=False)
    monkeypatch.setattr(get_settings(), 'ADMIN_EMAILS', [user.email])
    with pytest.raises(HTTPException):
        await require_admin(user)
    user.email_verified = True
    assert await require_admin(user) is user
    monkeypatch.setattr(get_settings(), 'ADMIN_EMAILS', [])
    with pytest.raises(HTTPException):
        await require_admin(user)


@pytest.mark.skipif(os.getenv("MIRASTROS_TEST_POSTGRES") != "1", reason="needs test database")
@pytest.mark.asyncio
async def test_orders_and_admin():
    async with engine.connect() as conn:
        transaction = await conn.begin()
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
            date = datetime.utcnow() - timedelta(days=4)
            user = User(email=f"{uuid4()}@example.org", full_name="Test", created_at=date)
            product = Product(name="Book", description="Sample", price=690, currency="RUB",
                              stock_quantity=3, category="books")
            db.add_all([user, product])
            await db.flush()
            db.add(TarotReading(user_id=user.id, spread_type="ritual:test", cards=[],
                                interpretation="private", created_at=date+timedelta(days=1)))
            await db.flush()
            updated = await update_user(str(user.id), UpdateUserRequest(subscription_tier='premium'), db, user)
            assert updated.subscription_tier == 'premium'
            from app.main import app
            data = await overview(SimpleNamespace(app=app), Response(), db, user)
            assert data['retention']['D1']['returned'] >= 1
            assert 'private' not in str(data) and user.email not in str(data)
            form = OrderCreate(items=[dict(product_id=str(product.id), price=1, name="Other", quantity=2)],
                               shipping_address=dict(name="a", address="a", city="a", country="a",
                                                     postal_code="a", phone="a"))
            order = await ShopService().create_order(db, str(user.id), form)
            assert order.total_amount == 1380 and order.currency == "RUB"
            record = await db.get(Order, order.id)
            payment = PaymentCreateRequest(order_id=order.id, payment_method="yookassa",
                                           return_url="https://invalid.example/redirect")
            gateway = AsyncMock()
            with pytest.raises(HTTPException) as bad:
                await create_payment(payment, db, user, gateway)
            assert bad.value.status_code == 422
            payment.return_url = get_settings().FRONTEND_URL + "/orders"
            gateway.create_payment.return_value = {"id":str(uuid4()), "status":"pending",
                                                   "confirmation":{"confirmation_url":"https://example.org"}}
            await create_payment(payment, db, user, gateway)
            with pytest.raises(HTTPException):
                await create_payment(payment, db, user, gateway)
            gateway.create_payment.assert_awaited_once()
            await db.refresh(record)
            await db.flush()
            req = AsyncMock()
            req.json.return_value = {"object":{"id":record.payment_id,"status":"succeeded"}}
            service = SimpleNamespace(yookassa=AsyncMock())
            actual = dict(id=record.payment_id, metadata={"order_id":order.id},
                          status="succeeded", paid=True, amount=dict(currency="RUB", value="1"))
            service.yookassa.get_payment.return_value = actual
            with pytest.raises(HTTPException):
                await yookassa_webhook(req, db, service)
            actual["amount"]["value"] = "1380.00"
            assert (await yookassa_webhook(req, db, service))["status"] == "ok"
            assert (await yookassa_webhook(req, db, service))["status"] == "ignored"
            await db.refresh(record)
            assert record.status == "paid"
            after = await overview(SimpleNamespace(app=app), Response(), db, user)
            assert after["funnel"]["paid"] == data["funnel"]["paid"] + 1
            product.currency = "USD"
            await db.flush()
            other = await ShopService().create_order(db, str(user.id), form)
            second = await db.get(Order, other.id)
            second.payment_id, second.payment_method = "pi_test", "stripe"
            await db.flush()
            intent = {"id":"pi_test", "currency":"usd", "amount_received":1,
                      "metadata":{"order_id":other.id}}
            stripe = Mock()
            stripe.verify_webhook.return_value = {"type":"payment_intent.succeeded","data":{"object":intent}}
            service.stripe = stripe
            for value, expected in [(1,"ignored"),(138000,"ok"),(138000,"ignored")]:
                intent["amount_received"] = value
                assert (await stripe_webhook(req, "signed", db, service))["status"] == expected
        await transaction.rollback()
    await engine.dispose()
