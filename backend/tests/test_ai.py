"""Lớp trừu tượng AI: nhà cung cấp giả và cách dựng yêu cầu gửi Gemini (không gọi mạng)."""

import asyncio
from collections.abc import AsyncIterator
from types import SimpleNamespace
from typing import Any

import pytest
from google.genai import errors, types

from app.cli import probe_ai
from app.core.config import AiBackend, Settings
from app.modules.ai.gemini import GeminiProvider
from app.modules.ai.public import (
    SUMMARY_DISCLAIMER,
    AiBlocked,
    AiUnavailable,
    AnonymizedMessage,
    FakeProvider,
    RiskLevel,
    SignalSummary,
    build_provider,
)
from tests.support import World

HISTORY = [
    AnonymizedMessage("user", "Dạo này mình ngủ ít."),
    AnonymizedMessage("model", "Bạn ngủ ít từ bao giờ?"),
]


def reply(text: str, finish: types.FinishReason = types.FinishReason.STOP) -> Any:
    content = types.Content(role="model", parts=[types.Part(text=text)])
    return types.GenerateContentResponse(
        candidates=[types.Candidate(content=content, finish_reason=finish)]
    )


class FakeModels:
    def __init__(self, *responses: Any) -> None:
        self.responses = list(responses)
        self.calls: list[dict[str, Any]] = []

    async def generate_content(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        return self._next()

    async def generate_content_stream(self, **kwargs: Any) -> AsyncIterator[Any]:
        self.calls.append(kwargs)
        items = self._next()

        async def iterate() -> AsyncIterator[Any]:
            for item in items:
                yield item

        return iterate()

    def _next(self) -> Any:
        item = self.responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


def provider(settings: Settings, *responses: Any) -> tuple[GeminiProvider, FakeModels]:
    models = FakeModels(*responses)
    client = SimpleNamespace(aio=SimpleNamespace(models=models))
    return GeminiProvider(settings, client=client), models  # type: ignore[arg-type]


async def test_the_container_uses_the_fake_provider_in_tests(world: World) -> None:
    assert isinstance(world.container.ai, FakeProvider)
    assert build_provider(
        world.container.settings.model_copy(update={"ai_backend": AiBackend.FAKE})
    )


async def test_check_ai_reports_each_job() -> None:
    fake = FakeProvider()
    assert set((await probe_ai(fake)).values()) == {None}
    fake.fail()
    assert set((await probe_ai(fake)).values()) == {"AiUnavailable"}


async def test_fake_provider_is_controllable_and_records_what_it_was_sent() -> None:
    fake = FakeProvider()
    fake.rules = {"deadline": RiskLevel.LOW_RISK}
    chunks = [chunk async for chunk in fake.stream_reply(HISTORY)]
    assert "".join(chunks) == "Mình đang lắng nghe bạn."
    low = await fake.classify_risk([AnonymizedMessage("user", "Deadline này làm mình muốn chết")])
    assert low.level is RiskLevel.LOW_RISK
    assert (await fake.classify_risk(HISTORY)).level is RiskLevel.HIGH_RISK
    assert [name for name, _ in fake.calls] == ["stream_reply", "classify_risk", "classify_risk"]
    fake.block()
    with pytest.raises(AiBlocked):
        await fake.summarize(HISTORY)
    fake.fail()
    with pytest.raises(AiUnavailable):
        await fake.classify_risk(HISTORY)


async def test_fake_provider_can_be_held_mid_call() -> None:
    fake = FakeProvider()
    fake.gate = asyncio.Event()
    task = asyncio.create_task(fake.classify_risk(HISTORY))
    await asyncio.sleep(0.01)
    assert not task.done()
    fake.gate.set()
    assert (await task).level is RiskLevel.HIGH_RISK


async def test_only_role_and_content_are_sent(settings: Settings) -> None:
    gemini, models = provider(settings, [reply("Chào "), reply("bạn.")])
    chunks = [chunk async for chunk in gemini.stream_reply(HISTORY)]
    assert chunks == ["Chào ", "bạn."]
    [call] = models.calls
    assert call["model"] == settings.llm_chat_model
    contents = [content.model_dump(exclude_none=True) for content in call["contents"]]
    assert contents == [
        {"role": "user", "parts": [{"text": "Dạo này mình ngủ ít."}]},
        {"role": "model", "parts": [{"text": "Bạn ngủ ít từ bao giờ?"}]},
    ]
    config = call["config"]
    assert config.thinking_config.thinking_level is types.ThinkingLevel.LOW
    assert "Trợ lý AI Seahorses" in config.system_instruction
    assert "115" in config.system_instruction


async def test_classification_uses_json_and_the_sos_model(settings: Settings) -> None:
    body = '{"level": "LOW_RISK", "reasonCode": "FIGURE_OF_SPEECH"}'
    gemini, models = provider(
        settings, reply(body), reply('{"level": "HIGH_RISK", "reasonCode": "X"}')
    )
    result = await gemini.classify_risk(HISTORY)
    assert (result.level, result.reason_code) == (RiskLevel.LOW_RISK, "FIGURE_OF_SPEECH")
    config = models.calls[0]["config"]
    assert models.calls[0]["model"] == settings.llm_sos_model
    assert config.response_mime_type == "application/json"
    assert config.temperature == 0
    assert config.http_options.timeout == 10_000
    assert set(config.response_json_schema["properties"]["level"]["enum"]) == {
        "HIGH_RISK",
        "LOW_RISK",
        "UNCERTAIN",
    }
    # Mã lý do lạ vẫn là kết quả hợp lệ; mức rủi ro lạ thì không.
    assert (await gemini.classify_risk(HISTORY)).level is RiskLevel.HIGH_RISK


@pytest.mark.parametrize(
    "text", ["", "khong phai json", "[]", '{"level": "MAYBE", "reasonCode": "X"}', "{}"]
)
async def test_malformed_classification_is_unavailable(settings: Settings, text: str) -> None:
    gemini, _ = provider(settings, reply(text))
    with pytest.raises(AiUnavailable):
        await gemini.classify_risk(HISTORY)


@pytest.mark.parametrize(
    "finish",
    [types.FinishReason.SAFETY, types.FinishReason.PROHIBITED_CONTENT, types.FinishReason.OTHER],
)
async def test_blocked_content_is_reported(settings: Settings, finish: types.FinishReason) -> None:
    gemini, _ = provider(settings, reply("", finish), [reply("Một ", finish)])
    with pytest.raises(AiBlocked):
        await gemini.classify_risk(HISTORY)
    with pytest.raises(AiBlocked):
        [chunk async for chunk in gemini.stream_reply(HISTORY)]
    gemini, _ = provider(
        settings,
        types.GenerateContentResponse(
            prompt_feedback=types.GenerateContentResponsePromptFeedback(
                block_reason=types.BlockedReason.SAFETY
            )
        ),
    )
    with pytest.raises(AiBlocked):
        await gemini.summarize(HISTORY)


async def test_provider_errors_become_unavailable(settings: Settings) -> None:
    failure = errors.APIError(503, {"error": {"message": "nội dung nhạy cảm không được ghi lại"}})
    gemini, _ = provider(settings, failure, failure, TimeoutError())
    with pytest.raises(AiUnavailable):
        await gemini.classify_risk(HISTORY)
    with pytest.raises(AiUnavailable) as raised:
        [chunk async for chunk in gemini.stream_reply(HISTORY)]
    assert "nhạy cảm" not in str(raised.value)
    with pytest.raises(AiUnavailable):
        await gemini.summarize(HISTORY)


async def test_summary_is_parsed_and_always_carries_the_disclaimer(settings: Settings) -> None:
    body = '{"topics": ["WORKLOAD_DEMANDS"], "timeline": ["Áp lực deadline."], "safetyFlag": false}'
    gemini, models = provider(settings, reply(body))
    summary = await gemini.summarize(HISTORY)
    assert summary == SignalSummary(("WORKLOAD_DEMANDS",), ("Áp lực deadline.",), False)
    assert models.calls[0]["model"] == settings.llm_summary_model
    text = summary.render()
    assert text.endswith(SUMMARY_DISCLAIMER)
    assert "Cờ tín hiệu an toàn: Không" in text
    assert "Cờ tín hiệu an toàn: Có" in SignalSummary((), (), True).render()
