"""Offline cross-check. Optional dependency astronomy-engine==2.1.19."""
import json
from datetime import date, time
from pathlib import Path
import astronomy as ae
from app.services.natal_chart import NatalChartService

cases = [
    ("Дашогуз", "1990-04-13", "05:00", 41.8331323, 59.9708311, "placidus"),
    ("Лондон", "2000-01-01", "12:00", 51.507, -0.128, "whole_sign"),
    ("Тромсё", "2024-06-21", "08:00", 69.65, 18.96, "equal"),
    ("Париж", "1900-01-01", "12:00", 48.85, 2.35, "equal"),
    ("Катманду", "1910-01-01", "12:00", 27.71, 85.32, "equal"),
    ("Москва", "1910-01-01", "12:00", 55.76, 37.61, "equal"),
    ("Монровия", "1971-01-01", "12:00", 6.32, -10.81, "equal"),
]
results = []
for place, day, clock, lat, lng, system in cases:
    c = NatalChartService().calculate_chart("Example", date.fromisoformat(day),
        time.fromisoformat(clock), lat, lng, place, "", system)
    utc = c["calculation_metadata"]["birth_datetime_utc"].replace("+00:00", "Z")
    moment = ae.Time.Parse(utc)
    differences = {}
    for name, pos in c["planets"].items():
        body = getattr(ae.Body, name.title())
        ref = ae.Ecliptic(ae.GeoVector(body, moment, True)).elon
        actual = pos["sign_num"] * 30 + pos["degree"]
        differences[name] = dict(reference=ref, actual=actual, error=abs((actual-ref+180)%360-180))
    worst = max(v["error"] for v in differences.values())
    print(place, worst)
    assert worst < 0.02
    results.append(dict(place=place, lat=lat, lng=lng, date=day, time=clock, comparison=differences, chart=c))
Path("../web/public/natal-checks-v5.json").write_text(json.dumps(results, ensure_ascii=False, indent=2)+"\n")
