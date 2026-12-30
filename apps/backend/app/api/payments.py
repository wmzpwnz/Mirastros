"""Payment API Endpoints"""

from fastapi import APIRouter, Depends, HTTPException, status, Request, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import update, select
from decimal import Decimal
import re
from typing import Optional
from uuid import UUID
from app.core.config import get_settings

from app.core.deps import get_db, get_current_user
from app.models.user import User
from app.models.order import Order
from app.services.payment import PaymentService
from app.services.shop import ShopService
from app.schemas.payment import (
    PaymentCreateRequest,
    PaymentResponse,
    PaymentStatusResponse
)

router = APIRouter(prefix="/payments", tags=["payments"])


def get_payment_service() -> PaymentService:
    """Dependency to get PaymentService instance"""
    return PaymentService()


def get_shop_service() -> ShopService:
    """Dependency to get ShopService instance"""
    return ShopService()


@router.post("/create", response_model=PaymentResponse)
async def create_payment(
    payment_request: PaymentCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    payment_service: PaymentService = Depends(get_payment_service),
    shop_service: ShopService = Depends(get_shop_service)
):
    """
    Create a payment for an order
    
    - **order_id**: Order UUID
    - **payment_method**: Payment method (yookassa or stripe)
    - **return_url**: URL to redirect after payment
    
    Returns payment data with confirmation URL or client secret
    """
    try:
        # Get order
        try:
            oid = UUID(payment_request.order_id)
        except ValueError:
            raise HTTPException(422, "Invalid order ID")
        if not payment_request.return_url.startswith(get_settings().FRONTEND_URL.rstrip("/") + "/"):
            raise HTTPException(422, "Invalid return URL")
        order = await db.scalar(select(Order).where(
            Order.id == oid, Order.user_id == current_user.id).with_for_update())
        if not order:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Order not found"
            )
        
        # Check if order is already paid
        if order.status != "pending" or order.payment_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Order is not available for a new payment"
            )
        
        # Validate payment method
        if payment_request.payment_method not in ["yookassa", "stripe"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid payment method. Use 'yookassa' or 'stripe'"
            )
        
        # Determine currency based on payment method
        currency = "RUB" if payment_request.payment_method == "yookassa" else "USD"
        
        if order.currency != currency:
            raise HTTPException(422, "Payment method does not support this currency")

        # Create payment
        payment_data = await payment_service.create_payment(
            amount=order.total_amount,
            currency=currency,
            order_id=str(order.id),
            description=f"Order {order.order_number}",
            payment_method=payment_request.payment_method,
            return_url=payment_request.return_url,
            metadata={
                "user_id": str(current_user.id),
                "order_number": order.order_number, "order_id": str(order.id)
            }
        )
        
        # Update order with payment info using parameterized query
        payment_id = payment_data.get("id")
        
        # Use SQLAlchemy update() to prevent SQL injection
        await db.execute(
            update(Order)
            .where(Order.id == oid)
            .values(
                payment_method=payment_request.payment_method,
                payment_id=payment_id
            )
        )
        await db.commit()
        
        if payment_request.payment_method == "yookassa":
            confirmation_url = payment_data.get("confirmation", {}).get("confirmation_url")
            
            return PaymentResponse(
                payment_id=payment_id,
                status=payment_data.get("status"),
                amount=order.total_amount,
                currency=currency,
                confirmation_url=confirmation_url
            )
        
        elif payment_request.payment_method == "stripe":
            client_secret = payment_data.get("client_secret")
            
            return PaymentResponse(
                payment_id=payment_id,
                status=payment_data.get("status"),
                amount=order.total_amount,
                currency=currency,
                client_secret=client_secret
            )
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Payment creation failed"
        )


@router.get("/status/{payment_id}", response_model=PaymentStatusResponse)
async def get_payment_status(
    payment_id: str,
    payment_method: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    payment_service: PaymentService = Depends(get_payment_service)
):
    """
    Get payment status
    
    - **payment_id**: Payment ID
    - **payment_method**: Payment method (yookassa or stripe)
    
    Returns current payment status
    """
    if not await db.scalar(select(Order.id).where(Order.payment_id == payment_id,
                Order.user_id == current_user.id, Order.payment_method == payment_method)):
        raise HTTPException(404, "Payment not found")
    try:
        payment_data = await payment_service.get_payment_status(payment_id, payment_method)
        
        if payment_method == "yookassa":
            return PaymentStatusResponse(
                payment_id=payment_id,
                status=payment_data.get("status"),
                amount=float(payment_data.get("amount", {}).get("value", 0)),
                currency=payment_data.get("amount", {}).get("currency", "RUB"),
                paid=payment_data.get("paid", False),
                created_at=payment_data.get("created_at", "")
            )
        elif payment_method == "stripe":
            return PaymentStatusResponse(
                payment_id=payment_id,
                status=payment_data.get("status"),
                amount=payment_data.get("amount", 0) / 100,  # Convert from cents
                currency=payment_data.get("currency", "usd").upper(),
                paid=payment_data.get("status") == "succeeded",
                created_at=str(payment_data.get("created", ""))
            )
    
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Payment status unavailable"
        )


@router.post("/webhook/yookassa")
async def yookassa_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
    payment_service: PaymentService = Depends(get_payment_service),
    shop_service: ShopService = Depends(get_shop_service)
):
    """
    YooKassa webhook handler
    
    Receives payment notifications from YooKassa
    """
    event = await request.json()
    obj = event.get("object") if isinstance(event, dict) else None
    key = obj.get("id") if isinstance(obj, dict) else None
    if not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9-]{1,64}", key):
        raise HTTPException(400, "Invalid payment reference")
    order = await db.scalar(select(Order).where(
        Order.payment_method == "yookassa", Order.payment_id == key, Order.status == "pending").with_for_update())
    if not order:
        return {"status": "ignored"}
    try:
        actual = await payment_service.yookassa.get_payment(key)
    except Exception as exc:
        raise HTTPException(503, "Cannot verify payment") from exc
    amount = actual.get("amount") or {}
    if (actual.get("id") != key or (actual.get("metadata") or {}).get("order_id") != str(order.id)
            or amount.get("currency") != order.currency or order.currency != "RUB"
            or Decimal(amount.get("value", "-1")) != order.total_amount):
        raise HTTPException(409, "Payment does not match order")
    if actual.get("status") == "succeeded" and actual.get("paid") is True:
        target = "paid"
    elif actual.get("status") == "canceled":
        target = "cancelled"
    else:
        return {"status": "ignored"}
    if order.order_number.startswith("sandbox-"):
        from app.services.subscription_checkout import settle
        await settle(db, order, actual, target)
    await db.execute(update(Order).where(Order.id == order.id, Order.status == "pending",
                     Order.payment_id == key).values(status=target))
    await db.commit()
    return {"status": "ok"}


@router.post("/webhook/stripe")
async def stripe_webhook(
    request: Request,
    stripe_signature: str = Header(None, alias="Stripe-Signature"),
    db: AsyncSession = Depends(get_db),
    payment_service: PaymentService = Depends(get_payment_service),
    shop_service: ShopService = Depends(get_shop_service)
):
    """
    Stripe webhook handler
    
    Receives payment notifications from Stripe
    """
    try:
        # Get raw body
        body = await request.body()
        
        # Verify signature
        event = payment_service.stripe.verify_webhook(body, stripe_signature)
        if not event:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid webhook signature"
            )
        
        # Handle event
        event_type = event.get("type")
        payment_intent = event.get("data", {}).get("object", {})
        
        # Get order ID from metadata
        order_id = payment_intent.get("metadata", {}).get("order_id")
        if not order_id:
            return {"status": "ignored"}
        
        if event_type != "payment_intent.succeeded":
            return {"status": "ignored"}
        try:
            oid = UUID(order_id)
        except (ValueError, TypeError, AttributeError):
            return {"status": "ignored"}
        received = payment_intent.get("amount_received")
        key = payment_intent.get("id")
        if (payment_intent.get("currency") != "usd" or not key or
                not isinstance(received, int) or received <= 0):
            return {"status": "ignored"}
        result = await db.execute(update(Order).where(
            Order.id == oid, Order.status == "pending", Order.payment_method == "stripe",
            Order.payment_id == key, Order.currency == "USD",
            Order.total_amount == Decimal(received) / 100,
        ).values(status="paid"))
        await db.commit()
        return {"status": "ok" if result.rowcount else "ignored"}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, "Webhook processing failed") from exc
