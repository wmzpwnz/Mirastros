"""Unified consultation history API"""
from typing import Optional, Literal
from uuid import UUID
from datetime import date
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from app.models.path_note import PathNote
from app.services.path_links import MonthReview, month_review, References, SourceKind, SourcePreview, previews, validate_links
from app.services.day_links import day_links
from app.services.personal_path import PathCursor, PathPage, personal_path
from fastapi import Response, APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_db, get_current_user
from app.models.user import User
from app.schemas.history import (
    ConsultationHistoryItem,
    ConsultationHistoryResponse,
    ConsultationDetailResponse,
    HistoryStatsResponse,
    CONSULTATION_TYPES,
)
from app.services.history_service import (
    weekly_review,
    get_unified_history,
    get_consultation_detail,
    delete_consultation as svc_delete_consultation,
    get_history_stats,
)

router = APIRouter(prefix="/history", tags=["Consultation History"])


@router.get("", response_model=ConsultationHistoryResponse)
async def list_history(
    service_type: Optional[str] = Query(None, description="Filter by type: tarot, numerology, iching, dreams, lenormand, synastry"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    favorites_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Get unified consultation history with pagination.
    Optional filter by service_type. Requires authentication.
    """
    if service_type and service_type not in CONSULTATION_TYPES:
        raise HTTPException(status_code=400, detail=f"Invalid service_type. Must be one of: {CONSULTATION_TYPES}")
    try:
        items, total = await get_unified_history(
            db=db,
            user_id=str(current_user.id),
            service_type=service_type,
            page=page,
            page_size=page_size,
            favorites_only=favorites_only,
        )
        total_pages = (total + page_size - 1) // page_size if total else 1
        return ConsultationHistoryResponse(
            items=[ConsultationHistoryItem(**it) for it in items],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load history: {str(e)}",
        )


class DayRequest(BaseModel):
    account: UUID
    consent: Literal[True]


class PathRequest(DayRequest):
    open_only: bool = False
    before: Optional[PathCursor] = None


@router.post("/path", response_model=PathPage)
async def path(data: PathRequest, response: Response, db: AsyncSession = Depends(get_db),
               current_user: User = Depends(get_current_user)):
    check_account(data, response, current_user)
    return await personal_path(db, current_user, data.before, open_only=data.open_only)


def check_account(data, response, user):
    response.headers["Cache-Control"] = "private, no-store"
    if data.account != user.id:
        raise HTTPException(409, "Аккаунт изменился. Откройте хронологию заново.")


class MonthRequest(DayRequest):
    month: str = Field(pattern=r"^[1-9][0-9]{3}-(0[1-9]|1[0-2])$")


@router.post("/path/month")
async def path_month(data: MonthRequest, response: Response, db: AsyncSession = Depends(get_db),
                     current_user: User = Depends(get_current_user)) -> MonthReview:
    check_account(data, response, current_user)
    start = date.fromisoformat(data.month + "-01")
    if data.month == "9999-12":
        end = date.max
    else:
        end = date(start.year + start.month // 12, start.month % 12 + 1, 1)
    return await month_review(db, current_user, start, end)


class SourceRequest(DayRequest):
    kind: SourceKind
    offset: int = Field(default=0, ge=0, le=2147483647)


class SourcePage(BaseModel):
    items: list[SourcePreview]
    more: bool


@router.post("/path/sources")
async def path_sources(data: SourceRequest, response: Response, db: AsyncSession = Depends(get_db),
                       current_user: User = Depends(get_current_user)) -> SourcePage:
    check_account(data, response, current_user)
    items = await previews(db, current_user, data.kind, offset=data.offset)
    return SourcePage(items=items[:20], more=len(items) > 20)


class NoteContent(DayRequest):
    links: References | None = None
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    day: date = Field(ge=date(1, 1, 2), le=date(9999, 12, 30))
    category: Literal["event", "question"]
    topic: str = Field(min_length=1, max_length=60)
    text: str = Field(min_length=1, max_length=1000)
    outcome: str | None = Field(default=None, max_length=1000)
    resolved: bool = False

    @model_validator(mode="after")
    def check_category(self):
        if self.resolved and self.category != "question":
            raise ValueError("Закрыть можно только вопрос.")
        return self


class NoteVersion(DayRequest):
    version: int = Field(ge=1)


class NoteUpdate(NoteContent, NoteVersion):
    pass


async def locked_note(db, owner, key, version):
    note = await db.scalar(select(PathNote).where(
        PathNote.id == key, PathNote.user_id == owner
    ).with_for_update().execution_options(populate_existing=True))
    if note is None:
        raise HTTPException(404, "Запись не найдена.")
    if note.version != version:
        raise HTTPException(409, "Запись изменилась. Откройте её заново.")
    return note


@router.post("/path/notes")
async def create_note(data: NoteContent, response: Response, db: AsyncSession = Depends(get_db),
                      current_user: User = Depends(get_current_user)) -> UUID:
    check_account(data, response, current_user)
    fields = await validate_links(db, current_user, data.links)
    note = PathNote(user_id=current_user.id, **fields, **data.model_dump(exclude={"account", "consent", "links"}))
    db.add(note)
    await db.flush()
    key = note.id
    await db.commit()
    return key


@router.put("/path/notes/{key}")
async def update_note(key: UUID, data: NoteUpdate, response: Response, db: AsyncSession = Depends(get_db),
                      current_user: User = Depends(get_current_user)) -> UUID:
    check_account(data, response, current_user)
    note = await locked_note(db, current_user.id, key, data.version)
    for field, value in (await validate_links(db, current_user, data.links)).items():
        setattr(note, field, value)
    for field in ("day", "category", "topic", "text", "outcome", "resolved"):
        setattr(note, field, getattr(data, field))
    note.version += 1
    await db.commit()
    return key


@router.delete("/path/notes/{key}")
async def delete_note(key: UUID, data: NoteVersion, response: Response, db: AsyncSession = Depends(get_db),
                      current_user: User = Depends(get_current_user)) -> UUID:
    check_account(data, response, current_user)
    note = await locked_note(db, current_user.id, key, data.version)
    await db.delete(note)
    await db.commit()
    return key


@router.post("/day-links")
async def personal_day(data: DayRequest, response: Response, db: AsyncSession = Depends(get_db),
                       current_user: User = Depends(get_current_user)):
    response.headers["Cache-Control"] = "private, no-store"
    if data.account != current_user.id:
        raise HTTPException(409, "Аккаунт изменился. Обновите страницу.")
    return await day_links(db, current_user)


@router.get("/week")
async def week(response: Response, db: AsyncSession = Depends(get_db),
               current_user: User = Depends(get_current_user)):
    response.headers["Cache-Control"] = "private, no-store"
    return await weekly_review(db, current_user.id, current_user.timezone)


@router.get("/month")
async def month(response: Response, db: AsyncSession = Depends(get_db),
                current_user: User = Depends(get_current_user)):
    response.headers["Cache-Control"] = "private, no-store"
    return await weekly_review(db, current_user.id, current_user.timezone, days=30)


@router.get("/stats", response_model=HistoryStatsResponse)
async def get_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get consultation statistics for current user."""
    try:
        stats = await get_history_stats(db=db, user_id=str(current_user.id))
        return HistoryStatsResponse(**stats)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load stats: {str(e)}",
        )


@router.get("/{consultation_type}/{consultation_id}", response_model=ConsultationDetailResponse)
async def get_detail(
    consultation_type: str,
    consultation_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get single consultation by type and id. Returns 404 if not found or not owner."""
    if consultation_type not in CONSULTATION_TYPES:
        raise HTTPException(status_code=400, detail=f"Invalid type. Must be one of: {CONSULTATION_TYPES}")
    detail = await get_consultation_detail(
        db=db,
        user_id=str(current_user.id),
        consultation_type=consultation_type,
        consultation_id=consultation_id,
    )
    if not detail:
        raise HTTPException(status_code=404, detail="Consultation not found")
    return ConsultationDetailResponse(**detail)


@router.delete("/{consultation_type}/{consultation_id}")
async def delete_consultation(
    consultation_type: str,
    consultation_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a consultation. Returns 404 if not found or not owner."""
    if consultation_type not in CONSULTATION_TYPES:
        raise HTTPException(status_code=400, detail=f"Invalid type. Must be one of: {CONSULTATION_TYPES}")
    deleted = await svc_delete_consultation(
        db=db,
        user_id=str(current_user.id),
        consultation_type=consultation_type,
        consultation_id=consultation_id,
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Consultation not found")
    return {"deleted": True}
