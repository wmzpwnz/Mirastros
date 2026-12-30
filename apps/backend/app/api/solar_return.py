"""Solar Return API Endpoints"""

from app.services.reading_note import reading_note
from fastapi import APIRouter, Depends, HTTPException
from app.schemas.solar_return import SolarReturnRequest, SolarReturnResponse
from app.services.solar_return import solar_return_service
from app.core.deps import require_platinum
from app.models.user import User

router = APIRouter(prefix="/solar-return", tags=["solar-return"])


@router.post("/calculate", response_model=SolarReturnResponse)
async def calculate_solar_return(
    request: SolarReturnRequest,
    current_user: User = Depends(require_platinum)
):
    """
    Calculate solar return chart for yearly forecast (Platinum tier only)
    
    Solar return chart is cast for the moment when the Sun returns to its
    exact natal position, providing insights for the year ahead.
    """
    try:
        result = await solar_return_service.calculate_solar_return(request)
        await reading_note(result, request, current_user, "solar_return")
        return SolarReturnResponse(**result)
    except ValueError as exc:
        if type(exc) is ValueError:
            raise HTTPException(422, str(exc)) from exc
        raise HTTPException(500, "Ошибка данных карты.") from exc
    except Exception as exc:
        raise HTTPException(500, "Карту построить не удалось. Проверьте исходные данные.") from exc
