"""Major transits at three local times. No model or shared horoscope cache."""
from datetime import datetime, time
from zoneinfo import ZoneInfo
from app.services.sky import UTC, PLANETS, longitude, julian

ASPECTS = {0:"Соединение", 60:"Секстиль", 90:"Квадрат", 120:"Трин", 180:"Оппозиция"}
PROMPTS = {0:"Какие две темы сейчас занимают ваше внимание?",60:"Кому можно предложить совместный шаг?",
           90:"Какое разногласие требует уточнения?",120:"Что сейчас даётся легче обычного?",
           180:"Какую другую точку зрения стоит рассмотреть?"}


def sky_day(chart, day, tz_name):
    zone = ZoneInfo(tz_name or "UTC")
    samples = []
    for hour in (8, 14, 20):
        local = datetime.combine(day, time(hour), zone)
        instant = local.astimezone(UTC)
        if instant.astimezone(zone) != local or local.utcoffset() != local.replace(fold=1).utcoffset():
            continue
        hits = []
        for n, transit in enumerate(PLANETS):
            moving = longitude(julian(instant), n)
            for natal, point in chart.planets.items():
                if natal not in PLANETS or point.get("sign_num") is None:
                    continue
                fixed = point["sign_num"]*30 + point["degree"]
                distance = abs((moving-fixed+180)%360-180)
                target = min(ASPECTS, key=lambda a: abs(a-distance))
                orb = abs(distance-target)
                if orb <= 2:
                    hits.append(dict(transit=transit, natal=natal, aspect=ASPECTS[target], angle=target,
                                     distance=distance, orb=orb, prompt=PROMPTS[target]))
        samples.append(dict(local=local.isoformat(), hits=sorted(hits, key=lambda h:h["orb"])))
    return dict(version="personal-sky-1", natal_version=chart.calculation_metadata.get("version"),
                timezone=str(zone), samples=samples)
