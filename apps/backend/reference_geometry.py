"""Generate independent geometry fixtures. Offline, astronomy-engine==2.1.19.
No Swiss Ephemeris or Mirastros code is used to calculate expected results.
"""
from datetime import datetime, timedelta, timezone
import json
from math import asin, atan2, cos, degrees, pi, radians, sin, tan
from pathlib import Path

import astronomy as ae

# Civil offsets are fixed test inputs, never read from a calculated chart.
CASES = [
    ("Дашогуз", 41.8331323, 59.9708311, "1990-04-13T05:00:00+06:00"),
    ("Лондон", 51.507, -0.128, "2000-01-01T12:00:00+00:00"),
    ("Тромсё", 69.65, 18.96, "2024-06-21T08:00:00+02:00"),
    ("Сидней", -33.8688, 151.2093, "2000-02-29T10:00:00+11:00"),
    ("Буэнос-Айрес", -34.6037, -58.3816, "1984-10-31T12:30:00-03:00"),
]


def cross(a, b):
    return [a[i-2]*b[i-1] - a[i-1]*b[i-2] for i in range(3)]


def geometry(moment, latitude, longitude):
    t = radians(ae.SiderealTime(moment)*15 + longitude)
    e = asin(ae.Rotation_EQD_ECT(moment).rot[2][1])
    p = radians(latitude)

    def ecliptic(ra):
        return atan2(sin(ra), cos(ra)*cos(e))

    def rise(ra):
        return atan2(cos(ra), -sin(ra)*cos(e)-tan(p)*sin(e))

    def ad(ra):
        return asin(tan(p)*tan(asin(sin(ecliptic(ra))*sin(e))))

    def placidus(n):
        # Split the point's own semi-diurnal or nocturnal arc in thirds.
        ra = t+n*pi/6
        for _ in range(80):
            ra = t+n*pi/6 + ad(ra)*min(n, 6-n)/3
        return ecliptic(ra)

    north = [-sin(p)*cos(t), -sin(p)*sin(t), cos(p)]
    pole = [0, -sin(e), cos(e)]

    def intersection(n, tilt):
        # A great circle through the north horizon and a division point
        # on the celestial equator (Regiomontanus) or prime vertical (Campanus).
        u = n*pi/6
        point = [cos(u)*cos(tilt)*cos(t)-sin(u)*sin(t),
                 cos(u)*cos(tilt)*sin(t)+sin(u)*cos(t), cos(u)*sin(tilt)]
        x, y, z = cross(cross(north, point), pole)
        return atan2(y*cos(e)+z*sin(e), x)

    asc, mc = rise(t), ecliptic(t)
    first = degrees(asc) % 360
    systems = {"equal": [(first+30*i) % 360 for i in range(12)],
               "whole_sign": [(first//30*30+30*i) % 360 for i in range(12)]}
    if abs(p)+e < pi/2:
        for name, calc in [
            ("placidus", placidus),
            ("koch", lambda n: rise(t+(n-3)*(pi/2+ad(t))/3)),
            ("regiomontanus", lambda n: intersection(n, 0)),
            ("campanus", lambda n: intersection(n, p)),
        ]:
            top = [degrees(calc(i)) % 360 for i in range(6)]
            wheel = top + [(v+180) % 360 for v in top]
            systems[name] = wheel[3:]+wheel[:3]
    return dict(ascendant=first, midheaven=degrees(mc) % 360, systems=systems)


def generate():
    data = []
    for city, lat, lng, local in CASES:
        utc = datetime.fromisoformat(local).astimezone(timezone.utc)
        moment = ae.Time.Parse(utc.strftime("%Y-%m-%dT%H:%M:%SZ"))
        target = ae.SunPosition(moment).elon
        crossing = ae.SearchSunLongitude(target, ae.Time.Make(2027, utc.month, min(utc.day, 28), 0, 0, 0).AddDays(-5), 12)
        instant = datetime(2000, 1, 1, 12, tzinfo=timezone.utc) + timedelta(days=crossing.ut)
        data.append(dict(city=city, latitude=lat, longitude=lng, local=local,
                         solar_utc=instant.isoformat(), **geometry(moment, lat, lng)))
    return dict(source="Astronomy Engine 2.1.19", edition="geometry-1", cases=data)


if __name__ == "__main__":
    path = Path(__file__).resolve().parents[1]/"web/public/geometry-1.json"
    path.write_text(json.dumps(generate(), ensure_ascii=False, indent=2)+"\n")
