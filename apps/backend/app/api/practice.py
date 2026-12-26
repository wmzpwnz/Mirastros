"""A report is a private snapshot. Only an explicit grant makes it readable."""
from datetime import datetime, timedelta
from hashlib import sha256
import secrets
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.practice import PracticeReport
from app.models.user import User
from app.services.matrix_atlas import calculate_atlas, VERSION


def private(response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Robots-Tag"] = "noindex, nofollow"


router = APIRouter(prefix="/practice", tags=["Practice"], dependencies=[Depends(private)])


class Create(BaseModel):
    model_config = ConfigDict(extra="forbid")
    birth_date: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    consent: Literal[True]


class Grant(BaseModel):
    disclose_date: Literal[True]
    days: Literal[1, 7, 30]


class Access(BaseModel):
    token: str = Field(pattern=r"^[a-zA-Z0-9_-]{43}$")


def describe(row):
    return dict(id=str(row.id), created=row.created.isoformat()+"Z",
                expires=row.expires.isoformat()+"Z" if row.expires and row.expires > datetime.utcnow() else None,
                birth_date=row.snapshot["birth_date"], version=row.snapshot["methodology_version"])


def report(row):
    data = row.snapshot
    checked = None
    if data["methodology_version"] == VERSION:
        checked = calculate_atlas(data["birth_date"]) == data
    return dict(**describe(row), atlas=data, verified=checked)


async def owned(db, user, key, lock=False):
    stmt = select(PracticeReport).where(PracticeReport.id == key, PracticeReport.owner == user.id)
    row = await db.scalar(stmt.with_for_update() if lock else stmt)
    if not row:
        raise HTTPException(404, "Отчёт недоступен.")
    return row


@router.get("")
async def listing(db=Depends(get_db), user=Depends(get_current_user)):
    rows = await db.scalars(select(PracticeReport).where(PracticeReport.owner == user.id)
                            .order_by(PracticeReport.created.desc()).limit(100))
    return [describe(row) for row in rows]


@router.post("", status_code=201)
async def create(data: Create, db=Depends(get_db), user=Depends(get_current_user)):
    try:
        snapshot = calculate_atlas(data.birth_date)
    except ValueError:
        raise HTTPException(422, "Проверьте дату.")
    await db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    if await db.scalar(select(PracticeReport.id).where(PracticeReport.owner == user.id).offset(99).limit(1)):
        raise HTTPException(409, "Сохранено 100 отчётов. Удалите ненужные.")
    row = PracticeReport(owner=user.id, snapshot=snapshot)
    db.add(row)
    await db.flush()
    result = report(row)
    await db.commit()
    return result


@router.post("/open")
async def open_link(data: Access, db=Depends(get_db)):
    row = await db.scalar(select(PracticeReport).where(
        PracticeReport.token_hash == sha256(data.token.encode()).hexdigest(),
        PracticeReport.expires > datetime.utcnow()))
    if not row:
        raise HTTPException(404, "Ссылка недействительна или срок истёк.")
    return report(row)


@router.get("/{key}")
async def read(key: UUID, db=Depends(get_db), user=Depends(get_current_user)):
    return report(await owned(db, user, key))


@router.post("/{key}/grant")
async def grant(key: UUID, data: Grant, db=Depends(get_db), user=Depends(get_current_user)):
    row = await owned(db, user, key, True)
    token = secrets.token_urlsafe(32)
    row.token_hash = sha256(token.encode()).hexdigest()
    row.expires = datetime.utcnow() + timedelta(days=data.days)
    result = dict(token=token, expires=row.expires.isoformat()+"Z")
    await db.commit()
    return result


@router.delete("/{key}/grant")
async def revoke(key: UUID, db=Depends(get_db), user=Depends(get_current_user)):
    row = await owned(db, user, key, True)
    row.expires = row.token_hash = None
    await db.commit()
    return {"ok": True}


@router.delete("/{key}")
async def remove(key: UUID, db=Depends(get_db), user=Depends(get_current_user)):
    await db.delete(await owned(db, user, key, True))
    await db.commit()
    return {"ok": True}
