from datetime import date
from typing import Literal

from pydantic import BaseModel, Field


class Place(BaseModel):
    city: str = Field(min_length=1, max_length=160)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class Birth(BaseModel):
    birth_date: date = Field(ge=date(1800, 1, 1), le=date(2199, 12, 31))
    birth_time: str = Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    place: Place
    houses: Literal["P", "W", "E"] = "P"
