"""Karmic Tasks API Endpoints"""

from app.services.reading_note import reading_note
from fastapi import APIRouter, Depends, HTTPException
from app.schemas.karmic import KarmicAnalysisRequest, KarmicAnalysisResponse
from app.services.karmic import karmic_service
from app.core.deps import get_current_user
from app.models.user import User

router = APIRouter(prefix="/karmic", tags=["karmic"])


@router.post("/analyze", response_model=KarmicAnalysisResponse)
async def analyze_karmic_path(
    request: KarmicAnalysisRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Analyze karmic path based on Lunar Nodes
    
    Provides insights into past life patterns, soul lessons,
    and life purpose based on North and South Nodes in natal chart.
    """
    try:
        result = await karmic_service.analyze_karmic_path(request)
        await reading_note(result, request, current_user, "karmic")
        return KarmicAnalysisResponse(**result)
    except ValueError as exc:
        if type(exc) is ValueError:
            raise HTTPException(422, str(exc)) from exc
        raise HTTPException(500, "Ошибка данных карты.") from exc
    except Exception as exc:
        raise HTTPException(500, "Карту построить не удалось. Проверьте исходные данные.") from exc
