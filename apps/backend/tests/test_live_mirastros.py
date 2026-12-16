from datetime import date, time
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from app.api import dream_film
from app.data.iching import HEXAGRAMS
from app.schemas.iching import IChingConsultationResponse
from app.services.iching import IChingService
from app.services.natal_chart import NatalChartService


def test_all_hexagrams_and_moving_lines():
    engine = IChingService(None, None)
    assert sorted(h["number"] for h in HEXAGRAMS) == list(range(1, 65))
    for value in range(64):
        bits = format(value, "06b")
        throws = [[3, 3, 3] if bit == "1" else [2, 2, 2] for bit in reversed(bits)]
        source, lines, target = engine._coin_toss_method(throws)
        assert source["binary"] == bits
        assert lines == [1, 2, 3, 4, 5, 6]
        assert target["binary"] == format(63 - value, "06b")
    source, lines, target = engine._coin_toss_method([[3,3,3]] + [[2,3,3]] * 5)
    assert (source["number"], lines, target["number"]) == (24, [1], 2)


@pytest.mark.asyncio
async def test_coin_trace():
    engine = IChingService(SimpleNamespace(is_loaded=False), None)
    result = await engine.perform_consultation(None, "Как понять перемены?")
    record = IChingConsultationResponse(**result)
    assert len(record.primary_hexagram.throws) == 6
    assert record.changing_lines == [i for i,t in enumerate(record.primary_hexagram.throws,1) if sum(t) in (6,9)]


def test_aspect_cutoff_and_wrap():
    planets = {"sun": {"sign_num": 11, "degree": 28}, "venus": {"sign_num": 0, "degree": 2},
               "mars": {"sign_num": 3, "degree": 8}}
    aspects = NatalChartService._calculate_aspects(planets)
    assert [(a["type"], a["orb"]) for a in aspects] == [("conjunction", 4), ("square", 6)]
    planets["mars"]["degree"] += 0.001
    assert len(NatalChartService._calculate_aspects(planets)) == 1


def test_actual_natal_date():
    chart = NatalChartService().calculate_chart("Example", date(1990,4,13), time(5), 41.836,59.965,"Dashoguz","TM")
    assert chart["aspects"]
    assert chart["calculation_metadata"]["version"] == "mirastros-natal-3"


@pytest.mark.asyncio
async def test_film_only_for_saved_dream(monkeypatch):
    monkeypatch.setattr(dream_film, "film_status", AsyncMock(return_value={"enabled": True}))
    db = SimpleNamespace(scalar=AsyncMock(return_value=None))
    with pytest.raises(dream_film.HTTPException) as exc:
        await dream_film.film(uuid4(), dream_film.Response(), db, SimpleNamespace(id=uuid4()))
    assert exc.value.status_code == 404
