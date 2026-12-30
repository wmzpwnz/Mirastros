"""Public geometry-1. Compare production calculations against fixed external inputs."""
from datetime import datetime
import json
from pathlib import Path

import pytest

from app.schemas.solar_return import SolarReturnRequest
from app.services.solar_return import solar_return_service
from app.services.natal_chart import NatalChartService

cases = json.loads((Path(__file__).resolve().parents[2]/"web/public/geometry-1.json").read_text())["cases"]


def difference(point, angle):
    return abs((point["sign_num"]*30 + point["degree"] - angle + 180) % 360 - 180)


@pytest.mark.parametrize("case", cases, ids=[str(i) for i in range(len(cases))])
@pytest.mark.asyncio
async def test_geometry(case):
    local = datetime.fromisoformat(case["local"])
    place = {key: case[key] for key in ("city", "latitude", "longitude")}
    for system, expected in case["systems"].items():
        chart = NatalChartService().calculate_chart("Example", local.date(), local.time(),
            place["latitude"], place["longitude"], place["city"], "", system)
        assert datetime.fromisoformat(chart["calculation_metadata"]["birth_datetime_utc"]) == local
        errors = [difference(chart[key], case[key]) for key in ("ascendant", "midheaven")]
        errors.extend(difference(h, angle) for h, angle in zip(chart["houses"], expected, strict=True))
        print(case["city"], system, max(errors))
        assert len(errors) == 14 and max(errors) < .02, (system, errors)
    request = SolarReturnRequest(birth_date=local.date(), birth_time=local.strftime("%H:%M"),
                                 place=place, return_place=place, year=2027, houses="E")
    result = await solar_return_service.calculate_solar_return(request)
    error = abs((datetime.fromisoformat(result["timestamp"]) - datetime.fromisoformat(case["solar_utc"])).total_seconds())
    print(case["city"], "seconds", error)
    assert error < 300
