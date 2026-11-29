import pytest

from app.services.horoscope import horoscope_service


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
