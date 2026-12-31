from datetime import datetime
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.schemas.solar_return import SolarReturnRequest
from app.services.solar_return import solar_return_service
from app.services.natal_chart import NatalChartService
from app.services.sky import birth_instant
from app.services import reading_note

place = dict(city="London", latitude=51.507, longitude=-0.128)


def request(day, clock, year=2027):
    return SolarReturnRequest(birth_date=day, birth_time=clock, year=year, place=place,
                              return_place=dict(city="Tokyo", latitude=35.68, longitude=139.69))


@pytest.mark.asyncio
async def test_solar_leap_and_wrap():
    for day in ("2000-02-29", "1990-03-20", "1990-01-01"):
        data = (await solar_return_service.calculate_solar_return(request(day, "10:00")))["chart_data"]
        assert data["timezone"] == "Asia/Tokyo" and data["local"].startswith("2027")
        assert data["residual_degrees"] < 1e-5
        assert data["utc"][11:19] != "10:00:00"


def test_dst_and_polar():
    for day in ["2024-03-31", "2024-10-27"]:
        with pytest.raises(ValueError, match="перевода"):
            birth_instant(request(day, "01:30"))
    with pytest.raises(ValueError, match="широте"):
        NatalChartService().calculate_chart("Example", datetime(2024,6,21).date(),
            datetime(2024,6,21,8).time(), 69.65, 18.96, "Tromso", "NO")


def test_independent_planetary_references():
    path = Path(__file__).resolve().parents[2]/"web/public/natal-checks-v5.json"
    cases = json.loads(path.read_text())
    assert len(cases) == 7
    for case in cases:
        time = datetime.fromisoformat(case["date"]+"T"+case["time"])
        result = NatalChartService().calculate_chart("Test", time.date(), time.time(), case["lat"],
            case["lng"], case["place"], "", case["chart"]["house_system"])
        assert len(result["planets"]) == 10
        for key, planet in result["planets"].items():
            actual = planet["sign_num"]*30 + planet["degree"]
            ref = case["comparison"][key]["reference"]
            assert abs((actual-ref+180)%360-180) < .02


@pytest.mark.asyncio
async def test_optional_private_explanation(monkeypatch):
    note = AsyncMock(return_value="Готово")
    monkeypatch.setattr(reading_note.llm_service, "generate", note)
    monkeypatch.setattr(reading_note.llm_service, "api_key", "test")
    monkeypatch.setattr(reading_note.redis_client, "redis", SimpleNamespace(set=AsyncMock(return_value=True)))
    data = {"colors":["#fff"],"intention":"private"}
    args = (data, SimpleNamespace(explain=False), SimpleNamespace(id=1), "mandala")
    await reading_note.reading_note(*args)
    note.assert_not_awaited()
    args[1].explain = True
    assert (await reading_note.reading_note(*args))["ai_note"] == "Готово"
    assert "private" not in str(note.call_args)
    assert note.call_args.kwargs["purpose"] == "result_explanation"
    note.side_effect = TimeoutError()
    assert (await reading_note.reading_note(*args))["ai_note"] is None


@pytest.mark.parametrize("city,lat,lng,local,expected", [
    ("Paris", 48.85, 2.35, "1900-01-01T12:00", "1900-01-01T11:50:39"),
    ("Kathmandu", 27.71, 85.32, "1910-01-01T12:00", "1910-01-01T06:18:44"),
    ("Moscow", 55.76, 37.61, "1910-01-01T12:00", "1910-01-01T09:29:43"),
    ("Monrovia", 6.32, -10.81, "1971-01-01T12:00", "1971-01-01T12:44:30"),
    ("New York", 40.71, -74., "2020-03-08T03:01", "2020-03-08T07:01:00"),
])
def test_one_birth_instant(city, lat, lng, local, expected):
    import swisseph as swe
    from app.services.sky import julian
    t = datetime.fromisoformat(local)
    chart = NatalChartService().calculate_chart("Test", t.date(), t.time(), lat, lng, city)
    utc = expected + "+00:00"
    assert chart["calculation_metadata"]["birth_datetime_utc"] == utc
    jd = julian(datetime.fromisoformat(utc))
    for key, body in (("moon", swe.MOON), ("sun", swe.SUN)):
        point = chart["planets"][key]
        target = swe.calc_ut(jd, body, swe.FLG_MOSEPH)[0][0]
        assert abs((30*point["sign_num"] + point["degree"] - target + 180) % 360 - 180) < .00001


@pytest.mark.parametrize("lat,lng,local", [
    (40.71, -74., "2020-03-08T02:30"),
    (40.71, -74., "2020-11-01T01:30"),
    (-13.83, -171.75, "2011-12-30T12:00"),
    (-31.55, 159.08, "2024-10-06T02:15"),
])
def test_no_silent_time_choice(lat, lng, local):
    t = datetime.fromisoformat(local)
    with pytest.raises(ValueError, match="перевода"):
        NatalChartService().calculate_chart("Test", t.date(), t.time(), lat, lng)
