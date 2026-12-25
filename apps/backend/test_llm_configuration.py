"""Provider wiring without a real key, outbound requests or paid generation."""
from unittest.mock import Mock

import httpx
import pytest

from app.services import llm


@pytest.mark.asyncio
@pytest.mark.parametrize("stream", [False, True])
async def test_unconfigured_generation_sends_no_provider_request(monkeypatch, stream):
    monkeypatch.setattr(llm.settings, "DEEPSEEK_API_KEY", "  ")
    service = llm.UnifiedLLMService()
    client = Mock(side_effect=AssertionError("No provider request is allowed"))
    monkeypatch.setattr(llm.httpx, "AsyncClient", client)
    assert not service.is_loaded
    await service.load_model()
    with pytest.raises(llm.AIProviderUnavailable, match="not configured"):
        await service.generate("Explain a stored result", stream=stream)
    client.assert_not_called()


@pytest.mark.asyncio
async def test_configured_request_uses_server_credentials_and_model(monkeypatch):
    monkeypatch.setattr(llm.settings, "DEEPSEEK_API_KEY", "fixture-not-a-secret")
    service = llm.UnifiedLLMService()
    client_type = httpx.AsyncClient
    calls = []

    def response(request):
        import json
        calls.append(request)
        body = json.loads(request.content)
        assert request.headers["Authorization"] == "Bearer fixture-not-a-secret"
        assert body["model"] == service.model_name
        assert body["max_tokens"] == 120
        assert body["thinking"] == {"type": "disabled"}
        assert body["messages"][0]["role"] == "system"
        return httpx.Response(200, json={"choices": [{"message": {"content": "Символическое пояснение"}}]})

    monkeypatch.setattr(llm.httpx, "AsyncClient", lambda **kwargs: client_type(transport=httpx.MockTransport(response)))
    assert await service.generate("Explain this calculated result", max_tokens=120, purpose="result_explanation") == "Символическое пояснение"
    assert len(calls) == 1


@pytest.mark.asyncio
async def test_provider_failure_does_not_expose_its_raw_body(monkeypatch):
    monkeypatch.setattr(llm.settings, "DEEPSEEK_API_KEY", "fixture-not-a-secret")
    service = llm.UnifiedLLMService()
    client_type = httpx.AsyncClient
    monkeypatch.setattr(llm.httpx, "AsyncClient", lambda **kwargs: client_type(transport=httpx.MockTransport(lambda request: httpx.Response(401, text="fixture-sensitive-upstream-body"))))
    with pytest.raises(RuntimeError, match="HTTP 401") as error:
        await service.generate("Explain this result", purpose="result_explanation")
    assert "fixture-sensitive" not in str(error.value)


@pytest.mark.asyncio
async def test_failed_provider_probe_is_not_reported_as_loaded(monkeypatch, capsys):
    monkeypatch.setattr(llm.settings, "DEEPSEEK_API_KEY", "fixture-not-a-secret")
    service = llm.UnifiedLLMService()
    client_type = httpx.AsyncClient
    monkeypatch.setattr(llm.httpx, "AsyncClient", lambda **kwargs: client_type(transport=httpx.MockTransport(lambda request: httpx.Response(401, text="fixture-sensitive-upstream-body"))))
    await service.load_model()
    assert not service.is_loaded
    assert "fixture-sensitive" not in capsys.readouterr().out


@pytest.mark.asyncio
async def test_adding_key_does_not_activate_legacy_unbounded_generation(monkeypatch):
    monkeypatch.setattr(llm.settings, "DEEPSEEK_API_KEY", "fixture-not-a-secret")
    monkeypatch.setattr(llm.settings, "AI_RESULT_EXPLANATIONS_ONLY", True)
    service = llm.UnifiedLLMService()
    client = Mock(side_effect=AssertionError("Legacy generation must not call provider"))
    monkeypatch.setattr(llm.httpx, "AsyncClient", client)
    with pytest.raises(llm.AIProviderUnavailable, match="bounded"):
        await service.generate("An old endpoint's unbounded request")
    client.assert_not_called()


@pytest.mark.asyncio
async def test_welcome_preserves_paragraphs_and_uses_its_own_voice(monkeypatch):
    import json
    monkeypatch.setattr(llm.settings, "DEEPSEEK_API_KEY", "fixture-not-a-secret")
    service = llm.UnifiedLLMService()
    client_type = httpx.AsyncClient
    def response(request):
        body = json.loads(request.content)
        assert body["messages"][0]["content"] == "Third person guide"
        assert body["stop"] == ["User:"]
        assert body["thinking"] == {"type": "disabled"}
        return httpx.Response(200, json={"choices": [{"message": {"content": "First\n\nSecond\n\nThird"}}]})
    monkeypatch.setattr(llm.httpx, "AsyncClient", lambda **kwargs: client_type(transport=httpx.MockTransport(response)))
    assert await service.generate("Verified facts", purpose="welcome_message", system_instruction="Third person guide") == "First\n\nSecond\n\nThird"
    with pytest.raises(llm.AIProviderUnavailable, match="complete validated"):
        await service.generate("Verified facts", stream=True, purpose="welcome_message")


@pytest.fixture(autouse=True)
def isolated_editor(monkeypatch):
    from unittest.mock import AsyncMock
    monkeypatch.setattr(llm, "snapshot", AsyncMock(return_value={}))
    monkeypatch.setattr(llm, "record_usage", AsyncMock())
