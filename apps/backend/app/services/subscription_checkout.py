"""Sandbox only. No subscription may be granted by a browser redirect."""
from datetime import datetime, timedelta
from decimal import Decimal
from uuid import uuid4
from urllib.parse import urlsplit

from fastapi import HTTPException
from sqlalchemy import select

from app.core.config import get_settings
from app.models.order import Order
from app.models.subscription import Subscription, SubscriptionStatus, PaymentMethod
from app.models.user import User, SubscriptionTier
from app.services.payment import YooKassaService

RUB = {"premium": {"monthly": 999, "annual": 9990},
       "platinum": {"monthly": 2999, "annual": 29990}}


def enabled():
    cfg = get_settings()
    return bool(cfg.SUBSCRIPTION_SANDBOX and cfg.YOOKASSA_SHOP_ID and
                cfg.YOOKASSA_SECRET_KEY.startswith("test_") and
                cfg.FRONTEND_URL.startswith("https://"))


async def checkout(db, user, tier, period, upgrade=False):
    if not enabled():
        raise HTTPException(503, "Тестовая оплата отключена.")
    if tier.value not in RUB or period not in RUB[tier.value]:
        raise HTTPException(422, "Проверьте тариф.")
    account = await db.scalar(select(User).where(User.id == user.id).with_for_update().execution_options(populate_existing=True))
    now = datetime.utcnow()
    old = account.subscription_tier if not account.subscription_expires or account.subscription_expires > now else SubscriptionTier.FREEMIUM
    if (upgrade and (old != SubscriptionTier.PREMIUM or tier != SubscriptionTier.PLATINUM)
            or not upgrade and old != SubscriptionTier.FREEMIUM):
        raise HTTPException(409, "Обновите страницу для проверки текущего тарифа.")
    pending = await db.scalar(select(Subscription.id).where(Subscription.user_id == user.id,
        Subscription.status == SubscriptionStatus.PENDING, Subscription.created_at >= now-timedelta(hours=24)))
    if pending:
        raise HTTPException(409, "У вас уже есть платёж в обработке.")
    key = uuid4()
    amount = Decimal(RUB[tier.value][period]).quantize(Decimal("0.01"))
    sub = Subscription(id=key, user_id=user.id, tier=tier.value, status=SubscriptionStatus.PENDING,
        payment_method=PaymentMethod.YOOKASSA, amount=amount, currency="RUB", starts_at=now,
        expires_at=now+timedelta(days=30 if period=="monthly" else 365), auto_renew="false")
    order = Order(id=key, order_number="sandbox-"+key.hex, user_id=user.id,
                  items=[dict(subscription_id=str(key), period=period, tier=tier.value)],
                  total_amount=amount, currency="RUB", shipping_address={}, payment_method="yookassa")
    db.add_all([sub, order])
    await db.flush()
    try:
        job = await YooKassaService().create_payment(amount, "RUB", str(key), "Mirastros · тестовый доступ",
            get_settings().FRONTEND_URL.rstrip("/")+"/subscription",
            metadata={"order_id":str(key), "subscription_id":str(key)})
        url = job["confirmation"]["confirmation_url"]
        target = urlsplit(url)
        if (job.get("test") is not True or not job["id"] or target.scheme != "https"
                or target.hostname not in {"yoomoney.ru", "yookassa.ru"}):
            raise ValueError()
    except Exception as exc:
        await db.rollback()
        raise HTTPException(503, "Не удалось открыть тестовую оплату.") from exc
    sub.yookassa_payment_id = order.payment_id = job["id"]
    await db.commit()
    return dict(subscription_id=str(key), payment_url=url)


async def settle(db, order, actual, target):
    if not enabled() or actual.get("test") is not True or actual["metadata"].get("subscription_id") != str(order.id):
        raise HTTPException(409, "Не подтверждён тестовый режим.")
    account = await db.scalar(select(User).where(User.id == order.user_id).with_for_update())
    row = await db.scalar(select(Subscription).where(Subscription.id == order.id,
        Subscription.user_id == account.id, Subscription.yookassa_payment_id == order.payment_id,
        Subscription.status == SubscriptionStatus.PENDING).with_for_update())
    if not row or row.amount != order.total_amount or row.currency != "RUB":
        raise HTTPException(409, "Подписка не соответствует заказу.")
    now = datetime.utcnow()
    if target == "cancelled":
        row.status, row.cancelled_at = SubscriptionStatus.CANCELLED, now
        return
    if account.subscription_tier == SubscriptionTier.PLATINUM and row.tier != "platinum" and (
            account.subscription_expires is None or account.subscription_expires > now):
        raise HTTPException(409, "Тариф изменился после создания заказа.")
    existing = (await db.scalars(select(Subscription).where(Subscription.user_id == account.id,
        Subscription.status == SubscriptionStatus.ACTIVE).with_for_update())).all()
    for previous in existing:
        previous.status, previous.cancelled_at, previous.auto_renew = SubscriptionStatus.CANCELLED, now, "false"
    duration = row.expires_at-row.starts_at
    row.status, row.starts_at, row.expires_at = SubscriptionStatus.ACTIVE, now, now+duration
    account.subscription_tier, account.subscription_expires = SubscriptionTier(row.tier), row.expires_at
