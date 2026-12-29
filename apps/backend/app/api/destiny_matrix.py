"""Destiny Matrix API Endpoints"""

from pydantic import StrictBool
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional
import logging

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.access_control import FeatureAccessControl, require_feature_access
from app.models.user import User, SubscriptionTier
from app.services.destiny_matrix import DestinyMatrixService, get_destiny_matrix_service
from app.services.llm import UnifiedLLMService
from app.services.rag import RAGService
from app.schemas.destiny_matrix import (
    DestinyMatrixCalculateRequest,
    DestinyMatrixResponse,
    DestinyMatrixBasicLines,
    DestinyMatrixExtendedLines,
)

router = APIRouter(prefix="/destiny-matrix", tags=["Destiny Matrix"])
logger = logging.getLogger(__name__)


def get_service(
    db: AsyncSession = Depends(get_db)
) -> DestinyMatrixService:
    """Dependency to get DestinyMatrixService instance"""
    llm_service = UnifiedLLMService()
    rag_service = RAGService()
    return get_destiny_matrix_service(llm_service, rag_service)


@router.post("/calculate", response_model=DestinyMatrixResponse)
@require_feature_access("destiny-matrix", check_usage=True)
async def calculate_destiny_matrix(
    request: DestinyMatrixCalculateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    service: DestinyMatrixService = Depends(get_service)
):
    """
    Calculate destiny matrix and generate interpretation
    
    **Access**: Freemium (1 calculation), Premium/Platinum (unlimited)
    
    - **birth_date**: Birth date in YYYY-MM-DD format
    
    Returns 4x4 matrix, lines of destiny, active arcana, and AI interpretation
    """
    try:
        # Perform destiny matrix calculation
        result = await service.calculate_and_interpret(
            db=db,
            birth_date=request.birth_date,
            user_id=str(current_user.id)
        )

        # Check if user has Premium/Platinum for clarify feature
        tier = FeatureAccessControl._normalize_tier(current_user.subscription_tier)
        clarify_available = tier in [SubscriptionTier.PREMIUM, SubscriptionTier.PLATINUM]

        return DestinyMatrixResponse(
            birth_date=result["birth_date"],
            calculation_version=result["calculation_version"],
            matrix_data=result["matrix_data"],
            lines=DestinyMatrixBasicLines(**result["lines_basic"]),
            lines_basic=DestinyMatrixBasicLines(**result["lines_basic"]),
            lines_extended=DestinyMatrixExtendedLines(**result["lines_extended"]),
            positions=result["positions"],
            layout_meta=result["layout_meta"],
            active_arcana=result["active_arcana"],
            interpretation=result["interpretation"],
            matrix_id=result.get("matrix_id"),
            clarify_available=clarify_available
        )
    
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        logger.exception("Failed to calculate destiny matrix")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to calculate destiny matrix"
        )


@router.get("/me", response_model=Optional[DestinyMatrixResponse])
async def get_my_destiny_matrix(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    service: DestinyMatrixService = Depends(get_service)
):
    """
    Get current user's stored destiny matrix
    
    Returns the user's destiny matrix if it exists, otherwise None
    """
    try:
        result = await service.get_user_matrix(
            db=db,
            user_id=str(current_user.id)
        )
        
        if not result:
            return None

        # Check if user has Premium/Platinum for clarify feature
        tier = FeatureAccessControl._normalize_tier(current_user.subscription_tier)
        clarify_available = tier in [SubscriptionTier.PREMIUM, SubscriptionTier.PLATINUM]

        return DestinyMatrixResponse(
            birth_date=result["birth_date"],
            calculation_version=result["calculation_version"],
            matrix_data=result["matrix_data"],
            lines=DestinyMatrixBasicLines(**result["lines_basic"]),
            lines_basic=DestinyMatrixBasicLines(**result["lines_basic"]),
            lines_extended=DestinyMatrixExtendedLines(**result["lines_extended"]),
            positions=result["positions"],
            layout_meta=result["layout_meta"],
            active_arcana=result["active_arcana"],
            interpretation=result["interpretation"],
            matrix_id=result.get("id"),
            clarify_available=clarify_available
        )
    
    except Exception as e:
        logger.exception("Failed to retrieve destiny matrix")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve destiny matrix"
        )







def with_life_path(atlas):
    from app.data.numerology import calculate_life_path_number
    return {**atlas, "life_path": calculate_life_path_number(atlas["birth_date"])}


@router.get("/atlas")
async def read_atlas(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from sqlalchemy import select
    from app.models.journal_entry import JournalEntry
    result = await db.execute(
        select(JournalEntry).where(
            JournalEntry.user_id == current_user.id,
            JournalEntry.title == "Моя матрица · matrix-reference-1",
        ).order_by(JournalEntry.created_at.desc())
    )
    entry = result.scalars().first()
    return with_life_path(entry.entry_metadata) if entry else None


@router.post("/atlas")
async def save_atlas(
    request: DestinyMatrixCalculateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    import json
    from datetime import datetime
    from sqlalchemy import select
    from app.models.journal_entry import JournalEntry, EntryType
    from app.services.matrix_atlas import calculate_atlas
    try:
        payload = calculate_atlas(request.birth_date)
    except ValueError:
        raise HTTPException(status_code=422, detail="Проверьте дату рождения.")
    # Serialize saves for this account so simultaneous requests cannot create duplicates.
    await db.execute(select(User.id).where(User.id == current_user.id).with_for_update())
    result = await db.execute(
        select(JournalEntry).where(
            JournalEntry.user_id == current_user.id,
            JournalEntry.title == "Моя матрица · matrix-reference-1",
        ).order_by(JournalEntry.created_at.desc())
    )
    entry = result.scalars().first()
    content = json.dumps(payload, ensure_ascii=False, indent=2)
    if entry:
        entry.entry_metadata = payload
        entry.content = content
        entry.updated_at = datetime.utcnow()
    else:
        db.add(JournalEntry(
            user_id=current_user.id,
            title="Моя матрица · matrix-reference-1",
            content=content,
            entry_type=EntryType.READING,
            tags=["matrix"],
            entry_metadata=payload,
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow(),
        ))
    await db.commit()
    return with_life_path(payload)


class AtlasComparison(DestinyMatrixCalculateRequest):
    consent: StrictBool


@router.post("/atlas/numerology")
async def compare_numerology(
    request: AtlasComparison,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Match only the authenticated account's current atlas and saved calculation."""
    from sqlalchemy import select
    from app.models.numerology_calculation import NumerologyCalculation as Calculation

    if not request.consent:
        raise HTTPException(403, "Подтвердите сопоставление записей.")
    atlas = await read_atlas(db, current_user)
    if not atlas or request.birth_date != atlas["birth_date"]:
        raise HTTPException(409, "Матрица изменилась. Обновите страницу.")
    result = (await db.execute(
        select(Calculation.id, Calculation.life_path_number)
        .where(Calculation.user_id == current_user.id, Calculation.birth_date == request.birth_date)
        .order_by(Calculation.updated_at.desc(), Calculation.id.desc()).limit(1)
    )).first()
    if not result:
        return None
    return {"id": str(result.id), "life_path": result.life_path_number}
