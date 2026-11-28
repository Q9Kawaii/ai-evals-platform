import httpx
import pytest
import respx

from app.core.gemini import API_BASE, GeminiClient, GeminiError, redact

KEY = "AIzaSyTESTKEY_abcdefghijklmnopqrstuv"
URL = f"{API_BASE}/models/m:generateContent"


def ok(text: str) -> httpx.Response:
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})


def client() -> GeminiClient:
    return GeminiClient(KEY, "m", base_delay=0.0, max_retries=2)


@respx.mock
async def test_generate_returns_text_and_sends_key_in_header() -> None:
    route = respx.post(URL).mock(return_value=ok("hello"))
    assert await client().generate("hi", json_mode=True) == "hello"
    req = route.calls[0].request
    assert req.headers["x-goog-api-key"] == KEY
    assert KEY not in str(req.url)
    assert b"application/json" in req.content


@respx.mock
async def test_retries_on_429_then_succeeds() -> None:
    route = respx.post(URL).mock(side_effect=[httpx.Response(429), httpx.Response(503), ok("x")])
    assert await client().generate("hi") == "x"
    assert route.call_count == 3


@respx.mock
async def test_gives_up_after_max_retries() -> None:
    route = respx.post(URL).mock(return_value=httpx.Response(500))
    with pytest.raises(GeminiError) as e:
        await client().generate("hi")
    assert e.value.status == 500 and route.call_count == 3


@respx.mock
async def test_no_retry_on_400_and_key_redacted() -> None:
    route = respx.post(URL).mock(return_value=httpx.Response(
        400, json={"error": {"message": f"API key not valid: {KEY}"}}))
    with pytest.raises(GeminiError) as e:
        await client().generate("hi")
    assert route.call_count == 1 and e.value.status == 400
    assert KEY not in str(e.value) and "[REDACTED]" in str(e.value)


@respx.mock
async def test_timeout_raises() -> None:
    respx.post(URL).mock(side_effect=httpx.ReadTimeout("slow"))
    with pytest.raises(GeminiError, match="timed out"):
        await client().generate("hi")


@respx.mock
async def test_blocked_prompt_raises() -> None:
    respx.post(URL).mock(return_value=httpx.Response(
        200, json={"promptFeedback": {"blockReason": "SAFETY"}}))
    with pytest.raises(GeminiError, match="SAFETY"):
        await client().generate("hi")


def test_empty_key_rejected() -> None:
    with pytest.raises(GeminiError):
        GeminiClient("  ", "m")


def test_redact_generic_key_pattern() -> None:
    assert "AIza" not in redact(f"oops {KEY} oops")
    assert redact("secret123 here", "secret123") == "[REDACTED] here"


def test_redact_new_aq_key_format() -> None:
    assert "AQ." not in redact("err AQ.Zx9fakefakefakefakefakefake-_12 end")


def test_retry_after_parsing() -> None:
    from app.core.gemini import retry_after

    assert retry_after(httpx.Response(429, headers={"retry-after": "7"})) == 7.0
    body = {"error": {"details": [{"@type": "x.RetryInfo", "retryDelay": "17s"}]}}
    assert retry_after(httpx.Response(429, json=body)) == 17.0
    assert retry_after(httpx.Response(429, text="nope")) is None


@respx.mock
async def test_429_waits_for_retry_hint(monkeypatch: pytest.MonkeyPatch) -> None:
    import app.core.gemini as g

    waits: list[float] = []

    async def fake_sleep(s: float) -> None:
        waits.append(s)

    monkeypatch.setattr(g.asyncio, "sleep", fake_sleep)
    body = {"error": {"details": [{"retryDelay": "12s"}]}}
    respx.post(URL).mock(side_effect=[httpx.Response(429, json=body), ok("x")])
    assert await client().generate("hi") == "x"
    assert waits == [12.0]
