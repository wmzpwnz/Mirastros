import pytest

from app.services.horoscope import horoscope_service
from app.api.horoscope import _build_daily_reading_data
from app.schemas.horoscope import ZodiacSign


@pytest.mark.parametrize(
    ("ephemeris_sign", "expected_solar_house"),
    [
        ("Ari", 1), ("Tau", 2), ("Gem", 3), ("Can", 4),
        ("Leo", 5), ("Vir", 6), ("Lib", 7), ("Sco", 8),
        ("Sag", 9), ("Cap", 10), ("Aqu", 11), ("Pis", 12),
    ],
)
def test_daily_solar_house_accepts_kerykeion_sign_abbreviations(ephemeris_sign, expected_solar_house):
    reading = horoscope_service.build_solar_sign_daily_reading(
        "aries", {"planets": {"moon": {"sign": ephemeris_sign}}}
    )

    assert reading["house"] == expected_solar_house
    assert reading["theme"]


def test_daily_solar_house_does_not_invent_a_house_for_unknown_sign():
    reading = horoscope_service.build_solar_sign_daily_reading(
        "aries", {"planets": {"moon": {"sign": "unknown"}}}
    )

    assert reading["house"] is None
    assert reading["theme"] is None


def test_rebuilt_daily_copy_uses_current_positions_and_natural_russian_sign_names():
    transits = {"date": "2026-11-29", "snapshot_time_utc": "12:00", "planets": {
        "moon": {"sign": "Leo", "degree": 14.75},
    }}

    rebuilt = _build_daily_reading_data(ZodiacSign.ARIES, transits)

    assert "Льва" in rebuilt["prediction"]
    assert "Овна" in rebuilt["prediction"]
    assert "aries" not in rebuilt["prediction"]
    assert rebuilt["transit_data"]["interpretation_basis"]["solar_house"] == 5
