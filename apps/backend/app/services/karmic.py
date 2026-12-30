import swisseph as swe
from app.services.sky import birth_instant, julian, position, longitude


class KarmicService:
    async def analyze_karmic_path(self, request):
        moment = birth_instant(request)
        angle = longitude(julian(moment), swe.MEAN_NODE)
        north, south = position(angle), position((angle + 180) % 360)
        themes = ["инициатива", "устойчивость", "умение спрашивать", "забота", "самовыражение",
                  "внимание к деталям", "сотрудничество", "готовность к переменам", "поиск смысла",
                  "дисциплина", "участие в сообществе", "воображение"]
        index = int(angle // 30)
        focus, habit = themes[index], themes[(index + 6) % 12]
        return dict(birth_date=request.birth_date.isoformat(), north_node=north, south_node=south,
                    life_purpose=focus, soul_mission=focus, timestamp=moment.isoformat(),
                    karmic_lessons=[dict(area="Средние лунные узлы", lesson=focus, challenge=habit,
                                         growth_path="Выберите одно небольшое действие на неделю.")],
                    recommendations=["Запишите, что далось легко и что оказалось непривычным."],
                    interpretation=f"В символическом чтении оси узлов ваша привычная опора — {habit}. "
                    f"Возможная тема для исследования — {focus}. Как соединить их в одном решении?")


karmic_service = KarmicService()
