from datetime import datetime, timedelta

import swisseph as swe

from app.services.sky import UTC, EPOCH, birth_instant, chart, julian, longitude, zone


class SolarReturnService:
    async def calculate_solar_return(self, request):
        birth = birth_instant(request)
        place = request.return_place
        year = request.year
        if year <= request.birth_date.year:
            raise ValueError("Год соляра должен быть позже года рождения.")
        target = longitude(julian(birth), swe.SUN)
        tz = zone(place)
        start = datetime(year, 1, 1, tzinfo=tz)
        # A civil year near January 1 can contain zero or two crossings.
        jd = swe.solcross_ut(target, julian(start) - 0.000001, swe.FLG_MOSEPH)
        choices = []
        for _ in range(3):
            instant = EPOCH + timedelta(days=jd - 2451545)
            if instant.astimezone(tz).year > year:
                break
            if instant.astimezone(tz).year == year:
                choices.append(instant)
            jd = swe.solcross_ut(target, jd + 1, swe.FLG_MOSEPH)
        if not choices:
            raise ValueError("В выбранном местном году нет точного возвращения. Проверьте соседний год.")
        instant = min(choices, key=lambda dt: abs((dt-birth).days - (year-request.birth_date.year)*365.2422))
        data = chart(instant, place, request.houses)
        error = abs((data["sun"]["longitude"] - target + 180) % 360 - 180)
        if error > 0.00001:
            raise ArithmeticError("Solar return residual exceeds tolerance")
        data.update(version="solar-2", natal_utc=birth.isoformat(), natal_longitude=target,
                    residual_degrees=error, crossings=[t.isoformat() for t in choices])
        rising = data["ascendant"]["sign"]
        return dict(birth_date=request.birth_date.isoformat(), return_year=year, chart_data=data,
                    yearly_themes=[f"Асцендент • {rising}", f"Луна • {data['moon']['sign']}"],
                    monthly_forecasts=[], key_dates=[data["local"]], timestamp=instant.isoformat(),
                    interpretation=f"В момент возвращения Солнца на востоке восходит знак {rising}. "
                    "Запишите одну тему, к которой хотите вернуться через год. Какие перемены вы сможете заметить?")


solar_return_service = SolarReturnService()
