from datetime import datetime
from app.services.sky import UTC, chart


class HoraryService:
    async def answer_question(self, request):
        moment = datetime.now(UTC)
        data = chart(moment, request.place, request.houses)
        data["version"] = "horary-2"
        answer = f"Асцендент • {data['ascendant']['sign']}. Луна • {data['moon']['sign']}."
        return dict(question=request.question, chart_data=data, timestamp=moment.isoformat(),
                    answer=answer, timing=None, interpretation="Карта фиксирует момент получения вопроса. "
                    "В хорарной традиции первый дом связывают с задающим вопрос. "
                    "Что в этой ситуации зависит от вас? Для ответа о сроках нужен отдельный разбор.")


horary_service = HoraryService()
