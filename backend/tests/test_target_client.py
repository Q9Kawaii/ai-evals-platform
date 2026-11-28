import json

import httpx
import pytest
import respx

from app.core.target_client import (
    TargetConfig,
    call_target,
    extract_path,
    render_body,
    render_url,
    validate_template,
)


async def public_resolver(host: str, port: int) -> list[str]:
    return ["93.184.216.34"]


URL = "https://bot.example.com/ask"
KW = dict(resolver=public_resolver, backoff_s=0)


# ---------- templating ----------

def test_render_body_escapes_quotes_and_newlines() -> None:
    body = render_body('{"q": "{{question}}"}', 'say "hi"\nnow')
    assert json.loads(body) == {"q": 'say "hi"\nnow'}


def test_render_body_requires_placeholder() -> None:
    with pytest.raises(ValueError):
        render_body('{"q": "x"}', "hi")


def test_render_body_nested() -> None:
    tpl = '{"messages": [{"role": "user", "content": "{{question}}"}], "stream": false}'
    assert json.loads(render_body(tpl, "hello"))["messages"][0]["content"] == "hello"


def test_validate_template_rejects_bad_json() -> None:
    with pytest.raises(ValueError):
        validate_template('{"q": {{question}}}')  # unquoted -> invalid JSON
    validate_template('{"q": "{{question}}"}')


def test_render_url_encodes() -> None:
    assert render_url("https://x.com/a?q={{question}}", "a b&c") == "https://x.com/a?q=a%20b%26c"


# ---------- extract_path ----------

@pytest.mark.parametrize(
    "data,path,expected",
    [
        ({"answer": "hi"}, "answer", "hi"),
        ({"data": {"reply": "yo"}}, "data.reply", "yo"),
        ({"choices": [{"message": {"content": "c"}}]}, "choices.0.message.content", "c"),
        ({"n": 5}, "n", "5"),
        ("plain", "", "plain"),
        ({"a": {"b": 1}}, "a", '{"b": 1}'),
    ],
)
def test_extract_path(data, path, expected) -> None:
    assert extract_path(data, path) == expected


@pytest.mark.parametrize(
    "data,path",
    [({"a": 1}, "b"), ({"l": [1]}, "l.5"), ({"l": [1]}, "l.x"), ({"a": "s"}, "a.b"), ({"a": None}, "a")],
)
def test_extract_path_errors(data, path) -> None:
    with pytest.raises(KeyError):
        extract_path(data, path)


def test_extract_path_lists_available_keys() -> None:
    with pytest.raises(KeyError, match="reply"):
        extract_path({"reply": "x"}, "answer")


# ---------- call_target ----------

@respx.mock
async def test_success_and_latency() -> None:
    route = respx.post(URL).mock(return_value=httpx.Response(200, json={"answer": "42"}))
    res = await call_target(TargetConfig(url=URL), "what?", **KW)
    assert res.ok and res.answer == "42" and res.attempts == 1
    assert res.latency_ms is not None and res.latency_ms >= 0
    sent = route.calls[0].request
    assert json.loads(sent.content) == {"question": "what?"}
    assert sent.headers["content-type"] == "application/json"


@respx.mock
async def test_custom_headers_sent() -> None:
    route = respx.post(URL).mock(return_value=httpx.Response(200, json={"answer": "ok"}))
    cfg = TargetConfig(url=URL, headers={"Authorization": "Bearer secret-123"})
    await call_target(cfg, "q", **KW)
    assert route.calls[0].request.headers["authorization"] == "Bearer secret-123"


@respx.mock
async def test_get_method_uses_url_template() -> None:
    route = respx.get("https://bot.example.com/ask?q=hi%20there").mock(
        return_value=httpx.Response(200, json={"answer": "ok"})
    )
    cfg = TargetConfig(url=URL + "?q={{question}}", method="get")
    res = await call_target(cfg, "hi there", **KW)
    assert res.ok and route.called


@respx.mock
async def test_retries_on_500_then_succeeds() -> None:
    route = respx.post(URL).mock(
        side_effect=[httpx.Response(500), httpx.Response(200, json={"answer": "ok"})]
    )
    res = await call_target(TargetConfig(url=URL), "q", **KW)
    assert res.ok and res.attempts == 2 and route.call_count == 2


@respx.mock
async def test_gives_up_after_retries() -> None:
    route = respx.post(URL).mock(return_value=httpx.Response(503, text="down"))
    res = await call_target(TargetConfig(url=URL), "q", retries=2, **KW)
    assert not res.ok and res.attempts == 3 and route.call_count == 3
    assert "503" in (res.error or "") and res.status_code == 503


@respx.mock
async def test_no_retry_on_400() -> None:
    route = respx.post(URL).mock(return_value=httpx.Response(400, text="bad"))
    res = await call_target(TargetConfig(url=URL), "q", **KW)
    assert not res.ok and route.call_count == 1


@respx.mock
async def test_timeout_flagged() -> None:
    respx.post(URL).mock(side_effect=httpx.ReadTimeout("slow"))
    res = await call_target(TargetConfig(url=URL), "q", retries=0, **KW)
    assert res.timed_out and "Timed out" in (res.error or "")


@respx.mock
async def test_connect_error() -> None:
    respx.post(URL).mock(side_effect=httpx.ConnectError("refused"))
    res = await call_target(TargetConfig(url=URL), "q", retries=1, **KW)
    assert not res.ok and res.attempts == 2


@respx.mock
async def test_redirect_not_followed() -> None:
    respx.post(URL).mock(
        return_value=httpx.Response(302, headers={"Location": "http://169.254.169.254/"})
    )
    res = await call_target(TargetConfig(url=URL), "q", **KW)
    assert not res.ok and "redirect" in (res.error or "")
    assert len(respx.calls) == 1


@respx.mock
async def test_response_too_large() -> None:
    respx.post(URL).mock(return_value=httpx.Response(200, content=b"x" * 2000))
    res = await call_target(TargetConfig(url=URL), "q", max_bytes=1000, **KW)
    assert not res.ok and "larger" in (res.error or "")


@respx.mock
async def test_non_json_response() -> None:
    respx.post(URL).mock(return_value=httpx.Response(200, text="hello"))
    res = await call_target(TargetConfig(url=URL), "q", **KW)
    assert not res.ok and "JSON" in (res.error or "")


@respx.mock
async def test_bad_response_path() -> None:
    respx.post(URL).mock(return_value=httpx.Response(200, json={"reply": "x"}))
    res = await call_target(TargetConfig(url=URL, response_path="answer"), "q", **KW)
    assert not res.ok and "reply" in (res.error or "")


async def test_ssrf_blocked_without_request() -> None:
    with respx.mock(assert_all_called=False) as mock:
        res = await call_target(TargetConfig(url="http://127.0.0.1:9000/ask"), "q", **KW)
        assert not res.ok and "private" in (res.error or "")
        assert len(mock.calls) == 0


@respx.mock
async def test_error_never_leaks_header_values() -> None:
    respx.post(URL).mock(side_effect=httpx.ConnectError("boom"))
    cfg = TargetConfig(url=URL, headers={"X-Api-Key": "sk-very-secret"})
    res = await call_target(cfg, "q", retries=0, **KW)
    assert "sk-very-secret" not in (res.error or "")


def test_forbidden_header_rejected() -> None:
    with pytest.raises(ValueError):
        TargetConfig(url=URL, headers={"Host": "evil.com"})
