from datetime import date, time
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from app.api import dream_film
from app.data.iching import HEXAGRAMS
from app.schemas.iching import IChingConsultationResponse
from app.services.iching import IChingService
from app.services.natal_chart import NatalChartService


def test_all_hexagrams_and_moving_lines():
    engine = IChingService(None, None)
    assert sorted(h["number"] for h in HEXAGRAMS) == list(range(1, 65))
    for value in range(64):
        bits = format(value, "06b")
        throws = [[3, 3, 3] if bit == "1" else [2, 2, 2] for bit in reversed(bits)]
        source, lines, target = engine._coin_toss_method(throws)
        assert source["binary"] == bits
        assert lines == [1, 2, 3, 4, 5, 6]
        assert target["binary"] == format(63 - value, "06b")
    source, lines, target = engine._coin_toss_method([[3,3,3]] + [[2,3,3]] * 5)
    assert (source["number"], lines, target["number"]) == (24, [1], 2)


@pytest.mark.asyncio
async def test_coin_trace():
    engine = IChingService(SimpleNamespace(is_loaded=False), None)
    result = await engine.perform_consultation(None, "Как понять перемены?")
    record = IChingConsultationResponse(**result)
    assert len(record.primary_hexagram.throws) == 6
    assert record.changing_lines == [i for i,t in enumerate(record.primary_hexagram.throws,1) if sum(t) in (6,9)]


def test_aspect_cutoff_and_wrap():
    planets = {"sun": {"sign_num": 11, "degree": 28}, "venus": {"sign_num": 0, "degree": 2},
               "mars": {"sign_num": 3, "degree": 8}}
    aspects = NatalChartService._calculate_aspects(planets)
    assert [(a["type"], a["orb"]) for a in aspects] == [("conjunction", 4), ("square", 6)]
    planets["mars"]["degree"] += 0.001
    assert len(NatalChartService._calculate_aspects(planets)) == 1


def test_actual_natal_date():
    chart = NatalChartService().calculate_chart("Example", date(1990,4,13), time(5), 41.836,59.965,"Dashoguz","TM")
    assert chart["aspects"]
    assert chart["calculation_metadata"]["version"] == "mirastros-natal-4"


@pytest.mark.asyncio
async def test_film_only_for_saved_dream(monkeypatch):
    monkeypatch.setattr(dream_film, "film_status", AsyncMock(return_value={"enabled": True}))
    db = SimpleNamespace(scalar=AsyncMock(return_value=None))
    with pytest.raises(dream_film.HTTPException) as exc:
        await dream_film.film(uuid4(), dream_film.Response(), db, SimpleNamespace(id=uuid4()), dream_film.ClipRequest(consent=True))
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_film_consent_and_read_only_poll(monkeypatch):
    from unittest.mock import MagicMock
    monkeypatch.setattr(dream_film, "film_status", AsyncMock(return_value={"enabled": True}))
    redis = AsyncMock()
    redis.get.side_effect = [None, None, "job1", "job1"]
    redis.set.return_value = True
    monkeypatch.setattr(dream_film.redis_client, "redis", redis)
    dream = SimpleNamespace(dream_description="личная запись" * 400)
    db = SimpleNamespace(scalar=AsyncMock(return_value=dream))
    args = (uuid4(), dream_film.Response(), db, SimpleNamespace(id=uuid4()))
    for body in [None, dream_film.ClipRequest(consent=False)]:
        with pytest.raises(dream_film.HTTPException) as exc:
            await dream_film.film(*args, request=body)
        assert exc.value.status_code == 403
    db.scalar.assert_not_called()
    assert await dream_film.read_film(*args) == {"state": "absent"}
    redis.set.assert_not_called()
    generate = AsyncMock(return_value='{"subject":"lighthouse","light":"starlight","extra":"личная запись"}')
    monkeypatch.setattr(dream_film, "UnifiedLLMService", lambda: SimpleNamespace(generate=generate))
    client = MagicMock()
    client.__aenter__.return_value = client
    client.post = AsyncMock(return_value=MagicMock())
    client.post.return_value.json.return_value = {"id": "job1"}
    client.get = AsyncMock(return_value=MagicMock())
    url = "https://cdn.replicate.delivery/file.mp4"
    client.get.return_value.json.side_effect = [
        {"status": "processing"}, {"status": "succeeded", "output": url},
        {"status": "succeeded", "output": "https://replicate.delivery.example.org/file.mp4"}]
    monkeypatch.setattr(dream_film.httpx, "AsyncClient", lambda **kw: client)
    yes = dream_film.ClipRequest(consent=True)
    assert await dream_film.film(*args, request=yes) == {"state": "processing"}
    assert await dream_film.read_film(*args) == {"state": "ready", "url": url}
    assert await dream_film.film(*args, request=yes) == {"state": "failed"}
    generate.assert_awaited_once()
    assert len(generate.await_args.kwargs["prompt"]) == 3000
    client.post.assert_awaited_once()
    prompt = client.post.await_args.kwargs["json"]["input"]["prompt"]
    assert "lighthouse" in prompt and "личная" not in prompt
    assert args[1].headers["Cache-Control"] == "private, no-store"


def test_reject_freeform_scene():
    with pytest.raises(ValueError):
        dream_film.landscape('{"subject":"forest and private details","light":"starlight"}')
