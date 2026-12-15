"""Nhà cung cấp Gemini qua SDK `google-genai`: Vertex AI, hoặc khóa API khi phát triển và thử."""

import asyncio
import json
from collections.abc import AsyncIterator, Sequence
from functools import cached_property
from typing import Any

from google import genai
from google.genai import errors, types

from app.core.config import AiBackend, Settings
from app.core.logging import get_logger
from app.modules.ai import prompts
from app.modules.ai.provider import (
    REASON_CODES,
    SIGNAL_TOPICS,
    AiBlocked,
    AiUnavailable,
    AnonymizedMessage,
    RiskClassification,
    RiskLevel,
    SignalSummary,
)

log = get_logger(__name__)

CLASSIFY_TIMEOUT_SECONDS = 10
REPLY_TIMEOUT_SECONDS = 60
SUMMARY_TIMEOUT_SECONDS = 60
IMAGE_TIMEOUT_SECONDS = 60

# Dừng vì lý do này là bình thường; mọi lý do khác coi như bị nhà cung cấp chặn.
_FINISHED = {types.FinishReason.STOP, types.FinishReason.MAX_TOKENS}
_RISK_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "level": {"type": "string", "enum": [level.value for level in RiskLevel]},
        "reasonCode": {"type": "string", "enum": list(REASON_CODES)},
    },
    "required": ["level", "reasonCode"],
}
_SUMMARY_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "topics": {"type": "array", "items": {"type": "string", "enum": list(SIGNAL_TOPICS)}},
        "timeline": {"type": "array", "items": {"type": "string"}, "maxItems": 5},
        "safetyFlag": {"type": "boolean"},
    },
    "required": ["topics", "timeline", "safetyFlag"],
}


def to_contents(messages: Sequence[AnonymizedMessage]) -> list[types.Content]:
    """Chỉ vai trò và nội dung đi ra ngoài."""
    return [
        types.Content(role=message.role, parts=[types.Part(text=message.content)])
        for message in messages
    ]


class GeminiProvider:
    def __init__(self, settings: Settings, client: genai.Client | None = None) -> None:
        self._settings = settings
        self._injected = client

    @cached_property
    def _client(self) -> genai.Client:
        return self._injected or make_client(self._settings)

    def _config(
        self, system: str, timeout: float, *, schema: dict[str, Any] | None = None
    ) -> types.GenerateContentConfig:
        return types.GenerateContentConfig(
            system_instruction=system,
            temperature=0.0 if schema else 0.7,
            thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW),
            response_mime_type="application/json" if schema else None,
            response_json_schema=schema,
            http_options=types.HttpOptions(timeout=int(timeout * 1000)),
        )

    async def stream_reply(self, messages: Sequence[AnonymizedMessage]) -> AsyncIterator[str]:
        config = self._config(prompts.CHAT_SYSTEM_PROMPT, REPLY_TIMEOUT_SECONDS)
        try:
            stream = await self._client.aio.models.generate_content_stream(
                model=self._settings.llm_chat_model,
                contents=to_contents(messages),
                config=config,
            )
            async for chunk in stream:
                _raise_if_blocked(chunk)
                if text := chunk.text:
                    yield text
        except errors.APIError as exc:
            raise _unavailable(exc) from None
        except (TimeoutError, OSError) as exc:
            raise _unavailable(exc) from None

    async def classify_risk(self, messages: Sequence[AnonymizedMessage]) -> RiskClassification:
        data = await self._json(
            self._settings.llm_sos_model,
            messages,
            self._config(prompts.RISK_SYSTEM_PROMPT, CLASSIFY_TIMEOUT_SECONDS, schema=_RISK_SCHEMA),
            CLASSIFY_TIMEOUT_SECONDS,
        )
        try:
            return RiskClassification(RiskLevel(data["level"]), str(data["reasonCode"]))
        except (KeyError, ValueError, TypeError):
            raise AiUnavailable("Kết quả phân loại sai định dạng.") from None

    async def summarize(self, messages: Sequence[AnonymizedMessage]) -> SignalSummary:
        data = await self._json(
            self._settings.llm_summary_model,
            messages,
            self._config(
                prompts.SUMMARY_SYSTEM_PROMPT, SUMMARY_TIMEOUT_SECONDS, schema=_SUMMARY_SCHEMA
            ),
            SUMMARY_TIMEOUT_SECONDS,
        )
        try:
            return SignalSummary(
                topics=tuple(str(item) for item in data["topics"]),
                timeline=tuple(str(item) for item in data["timeline"]),
                safety_flag=bool(data["safetyFlag"]),
            )
        except (KeyError, TypeError):
            raise AiUnavailable("Bản tóm tắt sai định dạng.") from None

    async def _json(
        self,
        model: str,
        messages: Sequence[AnonymizedMessage],
        config: types.GenerateContentConfig,
        deadline: float,
    ) -> dict[str, Any]:
        try:
            async with asyncio.timeout(deadline):
                response = await self._client.aio.models.generate_content(
                    model=model, contents=to_contents(messages), config=config
                )
        except errors.APIError as exc:
            raise _unavailable(exc) from None
        except (TimeoutError, OSError) as exc:
            raise _unavailable(exc) from None
        _raise_if_blocked(response)
        try:
            data = json.loads(response.text or "")
        except json.JSONDecodeError:
            raise AiUnavailable("Trả lời không phải JSON.") from None
        if not isinstance(data, dict):
            raise AiUnavailable("Trả lời sai định dạng.")
        return data


class GeminiImageProvider:
    """Tạo ảnh "lúc nhỏ" bằng model `LLM_IMAGE_MODEL` (FR-GAME-01)."""

    def __init__(self, settings: Settings, client: genai.Client | None = None) -> None:
        self._settings = settings
        self._injected = client

    @cached_property
    def _client(self) -> genai.Client:
        return self._injected or make_client(self._settings)

    async def generate_childhood(self, image: bytes, mime: str) -> bytes:
        config = types.GenerateContentConfig(
            response_modalities=["TEXT", "IMAGE"],
            http_options=types.HttpOptions(timeout=IMAGE_TIMEOUT_SECONDS * 1000),
        )
        contents = [
            types.Content(
                role="user",
                parts=[
                    types.Part.from_bytes(data=image, mime_type=mime),
                    types.Part(text=prompts.CHILDHOOD_IMAGE_PROMPT),
                ],
            )
        ]
        try:
            async with asyncio.timeout(IMAGE_TIMEOUT_SECONDS):
                response = await self._client.aio.models.generate_content(
                    model=self._settings.llm_image_model, contents=contents, config=config
                )
        except errors.APIError as exc:
            raise _unavailable(exc) from None
        except (TimeoutError, OSError) as exc:
            raise _unavailable(exc) from None
        _raise_if_blocked(response)
        for candidate in response.candidates or []:
            for part in (candidate.content.parts if candidate.content else None) or []:
                if part.inline_data is not None and part.inline_data.data:
                    return part.inline_data.data
        # Model trả chữ thay cho ảnh: thường là từ chối (không thấy khuôn mặt, chính sách nội dung).
        raise AiBlocked("Không có ảnh trong kết quả.")


def make_client(settings: Settings) -> genai.Client:
    try:
        if settings.ai_backend is AiBackend.VERTEX:
            return genai.Client(
                vertexai=True,
                project=settings.google_cloud_project,
                location=settings.google_cloud_location,
            )
        key = settings.gemini_api_key
        # `vertexai=False` để biến GOOGLE_* còn sót trong môi trường không đổi đường gọi.
        return genai.Client(vertexai=False, api_key=key.get_secret_value() if key else None)
    except ValueError as exc:
        log.error("ai_client_misconfigured", extra={"error_type": type(exc).__name__})
        raise AiUnavailable("AI chưa được cấu hình.") from None


def _raise_if_blocked(response: types.GenerateContentResponse) -> None:
    feedback = response.prompt_feedback
    if feedback is not None and feedback.block_reason is not None:
        raise AiBlocked("Nội dung bị chặn.")
    for candidate in response.candidates or []:
        if candidate.finish_reason is not None and candidate.finish_reason not in _FINISHED:
            raise AiBlocked("Nội dung bị chặn.")


def _unavailable(exc: Exception) -> AiUnavailable:
    # Chỉ ghi loại lỗi: nội dung lỗi có thể chứa lại lời nhắn của nhân viên.
    # Mã HTTP: 429 hết hạn mức, 404 sai tên model, 400/403 sai khóa hoặc thiếu quyền.
    status = exc.code if isinstance(exc, errors.APIError) else None
    log.warning("ai_call_failed", extra={"error_type": type(exc).__name__, "status": status})
    return AiUnavailable("AI tạm thời không phản hồi.")
