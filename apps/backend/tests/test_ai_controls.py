import os
import json
from types import SimpleNamespace
from uuid import uuid4

import httpx
import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker
from fastapi import FastAPI
from app.api.ai_controls import router, Price
from app.core.database import engine, get_db
from app.core.deps import require_admin
from app.services import ai_controls as controls, llm


def test_cost_boundaries():
    config = dict(model="fixture", purpose="general", prompt_version=2, rate_version=3)
    usage = dict(prompt_tokens=100, completion_tokens=5)
    assert "amount" not in controls.counters(usage, config, False)
    config["rates"] = dict(currency="USD", input="2", hit="1", output="4")
    assert "amount" not in controls.counters(usage, config, False)
    usage["prompt_cache_hit_tokens"] = 20
    assert controls.counters(usage, config, True)["amount"] == "0.0002"
    assert "amount" not in controls.counters(dict(usage, prompt_cache_miss_tokens=100), config, True)
    assert "amount" not in controls.counters(None, config, True)
    for invalid in ("-1", "NaN", "1e10", "0.0000001"):
        with pytest.raises(ValueError):
            Price(base=0, model="test", currency="USD", input=invalid, hit="1", output="1")


@pytest.mark.skipif(os.getenv("MIRASTROS_TEST_POSTGRES") != "1", reason="requires disposable PostgreSQL")
@pytest.mark.asyncio
async def test_publish_restore_and_stream(monkeypatch):
    model = str(uuid4())
    monkeypatch.setattr(llm.settings, "DEEPSEEK_MODEL", model)
    monkeypatch.setattr(llm.settings, "DEEPSEEK_API_KEY", "fixture")
    async with engine.connect() as conn:
        transaction = await conn.begin()
        sessions = async_sessionmaker(conn, expire_on_commit=False, join_transaction_mode="create_savepoint")
        monkeypatch.setattr(controls, "AsyncSessionLocal", sessions)

        async def session():
            async with sessions() as db:
                yield db

        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_db] = session
        app.dependency_overrides[require_admin] = lambda: SimpleNamespace(id=uuid4())
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test/admin/ai/") as api:
            path = "history/result_explanation"
            start = (await api.get(path)).json()["revisions"]
            base = start[0]["version"] if start else 0
            for i, text in enumerate(["first", "second", "first"]):
                res = await api.post(path, json={"base":base+i, "text":text})
                assert res.status_code == 201
            assert (await api.post(path, json={"base":base, "text":"lost"})).status_code == 409
            history = (await api.get(path)).json()["revisions"]
            assert [r["text"] for r in history[:3]] == ["first","second","first"]
            price = dict(base=0, model=model, currency="USD", input="2", hit="1", output="4")
            assert (await api.post("history/price", json=price)).status_code == 201
            assert (await api.post(path, json=price)).status_code == 422
            real = httpx.AsyncClient

            def respond(request):
                body = json.loads(request.content)
                system = body["messages"][0]["content"]
                assert "first" in system and system.endswith("fixed")
                stats = dict(prompt_tokens=100, completion_tokens=5, prompt_cache_hit_tokens=20)
                if body.get("stream"):
                    assert body["stream_options"]["include_usage"]
                    chunks = [dict(choices=[dict(delta={"content":"abc"}, finish_reason="stop")]),
                              dict(choices=[],usage=stats)]
                    return httpx.Response(200, text="".join("data: "+json.dumps(c)+"\n\n" for c in chunks)+"data: [DONE]\n\n")
                return httpx.Response(200,json=dict(choices=[dict(message={"content":"abc"})],usage=stats))

            monkeypatch.setattr(llm.httpx,"AsyncClient",lambda **kw:real(transport=httpx.MockTransport(respond)))
            service = llm.UnifiedLLMService()
            args = dict(prompt="private_data",purpose="result_explanation",system_instruction="fixed")
            assert await service.generate(**args) == "abc"
            stream = await service.generate(**args,stream=True)
            assert [e["type"] async for e in stream] == ["quick_response","token","done"]
            assert (await api.post("history/price", json=dict(price,base=1,input="9"))).status_code == 201
            assert await service.generate(**args) == "abc"
            result = (await api.get("expenses")).json()
            rows = [r for r in result if r["model"]==model]
            assert [(r["rate"],r["calls"],r["amount"]) for r in rows] == [("1",2,"0.0004"),("2",1,"0.00076")]
            assert "private_data" not in str(rows)
        await transaction.rollback()
    await engine.dispose()
