"""Reproducible, tropical apparent geocentric angles in UT. No network geocoding."""
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import swisseph as swe
from tzfpy import get_tz

UTC = timezone.utc
SIGNS = "Овен Телец Близнецы Рак Лев Дева Весы Скорпион Стрелец Козерог Водолей Рыбы".split()
PLANETS = "sun moon mercury venus mars jupiter saturn uranus neptune pluto".split()
EPOCH = datetime(2000, 1, 1, 12, tzinfo=UTC)


def zone(place):
    try:
        return ZoneInfo(get_tz(place.longitude, place.latitude))
    except (ValueError, TypeError, ZoneInfoNotFoundError):
        raise ValueError("Для этих координат не определён часовой пояс. Уточните место.")


def birth_instant(request):
    tz = zone(request.place)
    wall = datetime.combine(request.birth_date, time.fromisoformat(request.birth_time))
    candidates = {wall.replace(tzinfo=tz, fold=n).astimezone(UTC) for n in (0, 1)}
    valid = [v for v in candidates if v.astimezone(tz).replace(tzinfo=None) == wall]
    if len(valid) != 1:
        raise ValueError("Из-за перевода часов местное время отсутствует или неоднозначно. Уточните время.")
    return valid[0]


def julian(moment):
    return 2451545 + (moment - EPOCH).total_seconds() / 86400


def longitude(jd, planet):
    return swe.calc_ut(jd, planet, swe.FLG_MOSEPH)[0][0]


def position(angle):
    return dict(sign=SIGNS[int(angle // 30)], position=angle % 30, longitude=angle)


def chart(moment, place, system="P"):
    jd = julian(moment)
    try:
        cusps, axes = swe.houses_ex(jd, place.latitude, place.longitude, system.encode())
    except swe.Error:
        raise ValueError("Система домов недоступна на этой широте. Выберите равные дома или целые знаки.")
    bodies = {key: position(longitude(jd, i)) for i, key in enumerate(PLANETS)}
    return dict(version="sky-1", utc=moment.isoformat(), local=moment.astimezone(zone(place)).isoformat(),
                timezone=str(zone(place)), place=place.model_dump(), system=system, cusps=cusps,
                ephemeris=f"Swiss Ephemeris {swe.version} · Moshier", sun=bodies.pop("sun"),
                moon=bodies.pop("moon"), ascendant=position(axes[0]), mc=position(axes[1]), planets=bodies)
