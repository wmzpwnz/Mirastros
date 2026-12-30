"""Karmic Tasks Schemas"""

from typing import List
from pydantic import BaseModel, Field
from datetime import date


from typing import Literal
from app.schemas.sky import Birth, Place

class KarmicAnalysisRequest(Birth):
    explain: bool = False
    pass


class KarmicLesson(BaseModel):
    """Schema for individual karmic lesson"""
    area: str
    lesson: str
    challenge: str
    growth_path: str


class KarmicAnalysisResponse(BaseModel):
    ai_note: str | None = None
    """Response schema for karmic analysis"""
    birth_date: str
    north_node: dict
    south_node: dict
    life_purpose: str
    karmic_lessons: List[KarmicLesson]
    soul_mission: str
    recommendations: List[str]
    interpretation: str
    timestamp: str
