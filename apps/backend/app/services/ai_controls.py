"""Read the current editorial and tariff revisions once per request."""
import asyncio
import logging
from decimal import Decimal
from sqlalchemy import select
from app.core.database import AsyncSessionLocal
from app.models.ai_revision import AIRevision
from app.models.analytics_event import AnalyticsEvent

PURPOSES = ("welcome_message", "result_explanation", "dream_scene", "library_quote", "general")
log = logging.getLogger(__name__)


async def snapshot(model, purpose):
    purpose = purpose if purpose in PURPOSES else "general"
    data = dict(model=model, purpose=purpose, prompt_version=0, rate_version=0)
    try:
        async with asyncio.timeout(1.5), AsyncSessionLocal() as db:
            rows = await db.scalars(select(AIRevision).where(
                AIRevision.scope.in_([purpose, "price:" + model])
            ).distinct(AIRevision.scope).order_by(AIRevision.scope, AIRevision.version.desc()))
            for row in rows:
                if row.scope == purpose:
                    data.update(prompt_version=row.version, instruction=row.payload["text"])
                else:
                    data.update(rate_version=row.version, rates=row.payload)
    except Exception:
        log.warning("AI revisions unavailable, using built-in instructions")
    return data


def counters(usage, config, stream):
    data = {k: config[k] for k in ("model", "purpose", "prompt_version", "rate_version")}
    data["stream"] = stream
    usage = usage if isinstance(usage, dict) else {}
    def valid(n):
        return type(n) is int and 0 <= n < 2**31
    inp, out = usage.get("prompt_tokens"), usage.get("completion_tokens")
    if not valid(inp) or not valid(out):
        return data
    data.update(prompt_tokens=inp, completion_tokens=out)
    rates = config.get("rates")
    if not rates:
        return data
    hit = usage.get("prompt_cache_hit_tokens")
    miss = usage.get("prompt_cache_miss_tokens")
    if hit is None and valid(miss):
        hit = inp - miss
    if hit is None and Decimal(rates["hit"]) == Decimal(rates["input"]):
        hit = 0
    if not valid(hit) or hit > inp or (miss is not None and (not valid(miss) or hit + miss != inp)):
        return data
    amount = (hit * Decimal(rates["hit"]) + (inp-hit) * Decimal(rates["input"])
              + out * Decimal(rates["output"])) / 1_000_000
    data.update(currency=rates["currency"], amount=format(amount, "f"))
    return data


async def record_usage(usage, config, stream=False):
    try:
        async with asyncio.timeout(1.5), AsyncSessionLocal() as db:
            db.add(AnalyticsEvent(event_type="server.ai.usage",
                                  event_metadata=counters(usage, config, stream)))
            await db.commit()
    except Exception:
        log.warning("AI counters unavailable")
