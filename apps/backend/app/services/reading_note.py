"""Small opt-in reflection. The model never receives raw questions or birth inputs."""
import asyncio
from app.core.redis import redis_client
from app.services.llm import llm_service


async def reading_note(result, request, user, kind):
    result["ai_note"] = None
    if not request.explain or redis_client.redis is None or not llm_service.api_key:
        return result
    if kind in {"solar_return", "horary"}:
        sky = result["chart_data"]
        summary = f"Асцендент {sky['ascendant']['sign']}, Луна {sky['moon']['sign']}"
    elif kind == "karmic":
        summary = "Тема размышления — " + result["life_purpose"]
    elif kind == "mandala":
        summary = "Палитра для медитации — " + ", ".join(result["colors"])
    else:
        summary = "Тема внимания — " + min(result["chakras"], key=lambda c: c["percentage"])["sanskrit_name"]
    try:
        async with asyncio.timeout(8):
            if not await redis_client.redis.set(f"reading-note:1:{user.id}:{kind}", "1", nx=True, ex=86400):
                return result
            note = await llm_service.generate(
                prompt=summary, purpose="result_explanation", max_tokens=220,
                system_instruction="Мирастрос говорит о себе в третьем лице. На русском языке дай один "
                "символический образ и один вопрос для самонаблюдения. До 60 слов. Не меняй данные, "
                "не давай медицинских советов, диагнозов, прогнозов или обещаний.")
            if isinstance(note, str) and note.strip():
                result["ai_note"] = note.strip()[:750]
    except Exception:
        # Keep the primary reading available even if a provider or the quota store is offline.
        pass
    return result
