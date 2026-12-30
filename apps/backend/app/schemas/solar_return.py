"""Solar Return Schemas"""

from typing import List, Dict
from pydantic import BaseModel, Field
from datetime import date


from typing import Literal
from app.schemas.sky import Birth, Place

class SolarReturnRequest(Birth):
    explain: bool = False
    year: int = Field(ge=1801, le=2200)
    return_place: Place


class MonthForecast(BaseModel):
    """Schema for monthly forecast"""
    month: str
    themes: List[str]
    advice: str


class SolarReturnResponse(BaseModel):
    ai_note: str | None = None
    """Response schema for solar return chart"""
    birth_date: str
    return_year: int
    chart_data: Dict
    yearly_themes: List[str]
    monthly_forecasts: List[MonthForecast]
    interpretation: str
    key_dates: List[str]
    timestamp: str
