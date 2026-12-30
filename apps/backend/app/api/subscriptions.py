"""Subscription management API endpoints"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.core.deps import get_current_active_user
from app.models.user import User, SubscriptionTier
from app.models.analytics_event import EventType
from app.services.analytics import AnalyticsService
from app.schemas.subscription import (
    SubscriptionCreate,
    SubscriptionResponse,
    SubscriptionStatusResponse,
    SubscriptionUpgradeRequest,
    SubscriptionCancelRequest,
    PaymentIntentResponse
)
from app.services.subscription import subscription_service
from app.services.subscription_checkout import enabled, checkout, RUB

router = APIRouter(prefix="/subscriptions", tags=["Subscriptions"])


@router.post("/create", response_model=PaymentIntentResponse)
async def create_subscription(
    subscription_data: SubscriptionCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    if subscription_data.payment_method.value != "yookassa":
        raise HTTPException(422, "Для теста доступна только ЮKassa.")
    return await checkout(db, current_user, subscription_data.tier, subscription_data.billing_period)


@router.get("/status", response_model=SubscriptionStatusResponse)
async def get_subscription_status(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get current user's subscription status"""
    active_subscription = await subscription_service.get_active_subscription(db, current_user.id)
    status_info = subscription_service.get_subscription_status(current_user, active_subscription)
    
    return SubscriptionStatusResponse(**status_info)


@router.post("/cancel", response_model=SubscriptionResponse)
async def cancel_subscription(
    cancel_data: SubscriptionCancelRequest,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Cancel user's subscription
    
    - immediate=False: Cancel at period end (default)
    - immediate=True: Cancel immediately and downgrade to freemium
    """
    # Get active subscription
    active_subscription = await subscription_service.get_active_subscription(db, current_user.id)
    
    if not active_subscription:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active subscription found"
        )
    
    # Cancel subscription
    cancelled_subscription = await subscription_service.cancel_subscription(
        db,
        active_subscription,
        immediate=cancel_data.immediate
    )
    
    # Track subscription cancellation event
    await AnalyticsService.track_event(
        db=db,
        event_type=EventType.SUBSCRIPTION_CANCELLED,
        user_id=current_user.id,
        metadata={
            "tier": cancelled_subscription.tier,
            "immediate": cancel_data.immediate
        }
    )
    
    return SubscriptionResponse.model_validate(cancelled_subscription)


@router.post("/upgrade", response_model=PaymentIntentResponse)
async def upgrade_subscription(
    upgrade_data: SubscriptionUpgradeRequest,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    return await checkout(db, current_user, upgrade_data.new_tier, upgrade_data.billing_period, upgrade=True)


@router.get("/pricing")
async def get_pricing():
    return {"sandbox": enabled(), **{tier: {period: {"amount": amount, "currency": "RUB",
            "period": "month" if period=="monthly" else "year"} for period, amount in prices.items()}
            for tier, prices in RUB.items()}}
