from datetime import datetime, timedelta
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Numeric, cast, func, select
from sqlalchemy.exc import IntegrityError
from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import require_admin
from app.models.ai_revision import AIRevision
from app.models.analytics_event import AnalyticsEvent
from app.services.ai_controls import PURPOSES

router = APIRouter(prefix="/admin/ai", tags=["Admin"])
PRICE = r"^(0|[1-9][0-9]{0,6})(\.[0-9]{1,6})?$"


class Revision(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    base: int = Field(ge=0)
    text: str = Field(max_length=1800)


class Price(BaseModel):
    model_config = ConfigDict(extra="forbid")
    base: int = Field(ge=0)
    model: str
    currency: Literal["USD", "RUB", "EUR", "CNY"]
    input: str = Field(pattern=PRICE)
    hit: str = Field(pattern=PRICE)
    output: str = Field(pattern=PRICE)


def key(scope):
    if scope == "price":
        return "price:" + get_settings().DEEPSEEK_MODEL
    if scope not in PURPOSES:
        raise HTTPException(404, "Unknown AI setting")
    return scope


@router.get("/history/{scope}")
async def history(scope: str, response: Response, offset: int = Query(0, ge=0),
                  db=Depends(get_db), admin=Depends(require_admin)):
    response.headers["Cache-Control"] = "private, no-store"
    rows = (await db.scalars(select(AIRevision).where(AIRevision.scope == key(scope))
                           .order_by(AIRevision.version.desc()).offset(offset).limit(20))).all()
    return dict(model=get_settings().DEEPSEEK_MODEL, revisions=[
        dict(version=r.version, editor=r.editor, created=r.created.isoformat()+"Z", **r.payload)
        for r in rows])


@router.post("/history/{scope}", status_code=201)
async def publish(scope: str, draft: Revision | Price, db=Depends(get_db), admin=Depends(require_admin)):
    name = key(scope)
    if isinstance(draft, Price) != (scope == "price"):
        raise HTTPException(422, "Invalid revision type")
    if isinstance(draft, Price) and name != "price:" + draft.model:
        raise HTTPException(409, "Модель изменилась. Обновите страницу.")
    current = await db.scalar(select(func.max(AIRevision.version)).where(AIRevision.scope == name))
    conflict = HTTPException(409, "Версия изменилась. Скопируйте текст и обновите страницу.")
    if (current or 0) != draft.base:
        raise conflict
    db.add(AIRevision(scope=name, version=draft.base + 1,
                      payload=draft.model_dump(exclude={"base"}), editor=str(admin.id)))
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise conflict from exc
    return {"version": draft.base + 1}


@router.get("/expenses")
async def expenses(response: Response, db=Depends(get_db), admin=Depends(require_admin)):
    response.headers["Cache-Control"] = "private, no-store"
    meta = AnalyticsEvent.event_metadata
    dimensions = [meta[k].as_string() for k in ("model", "purpose", "currency", "rate_version", "prompt_version")]
    amount = cast(meta["amount"].as_string(), Numeric)
    inp = meta["prompt_tokens"].as_integer()
    now = datetime.utcnow()
    rows = (await db.execute(select(*dimensions, func.count(), func.count(amount), func.count(inp),
        func.sum(inp), func.sum(meta["completion_tokens"].as_integer()), func.sum(amount))
        .where(AnalyticsEvent.event_type == "server.ai.usage",
               AnalyticsEvent.timestamp.between(now-timedelta(days=30), now))
        .group_by(*dimensions).order_by(*dimensions))).all()
    return [dict(model=m, purpose=p, currency=c, rate=v, prompt=t, calls=n, priced=b, measured=d,
                 input=i, output=o, amount=format(a, "f") if a is not None else None)
            for m,p,c,v,t,n,b,d,i,o,a in rows]
