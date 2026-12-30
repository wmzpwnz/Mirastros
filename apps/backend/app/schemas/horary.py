"""Horary Astrology Schemas"""

from typing import Optional
from pydantic import BaseModel, Field


from typing import Literal
from app.schemas.sky import Birth, Place

class HoraryQuestionRequest(BaseModel):
    explain: bool = False
    question: str = Field(min_length=10, max_length=500)
    place: Place
    houses: Literal["P","E","W"] = "P"


class HoraryChartResponse(BaseModel):
    ai_note: str | None = None
    """Response schema for horary astrology reading"""
    question: str
    answer: str
    timing: Optional[str]
    chart_data: dict
    interpretation: str
    timestamp: str
