from datetime import date

import pytest

from app.services.lunar import LunarService


def unavailable(*args):
    raise ValueError("unavailable")


@pytest.mark.parametrize("day, waxing", [(12, True), (27, False)])
def test_direction(day, waxing):
    result = LunarService().calculate_lunar_phase(date(2024, 4, day))
    assert result["waxing"] is waxing
    assert 0 < result["illumination"] < 100
    assert result["next_full_moon"] == ("2024-04-23" if waxing else "2024-05-23")


def test_missing_events_do_not_invent_dates(monkeypatch):
    service = LunarService()
    monkeypatch.setattr(service, "_calculate_next_major_phase_dates", unavailable)
    result = service.calculate_lunar_phase(date(2024, 4, 12))
    assert result["next_full_moon"] is result["next_new_moon"] is None


def test_missing_ephemeris_is_not_new_moon(monkeypatch):
    monkeypatch.setattr("app.services.lunar.swe.calc_ut", unavailable)
    with pytest.raises(RuntimeError, match="ephemeris"):
        LunarService().calculate_lunar_phase(date(2024, 4, 12))
