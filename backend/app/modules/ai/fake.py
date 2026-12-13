"""Nhà cung cấp giả cho test, CI và máy chưa có khóa. Không gọi mạng."""

import asyncio
from collections.abc import AsyncIterator, Sequence

from app.modules.ai.provider import (
    AiBlocked,
    AiError,
    AiUnavailable,
    AnonymizedMessage,
    RiskClassification,
    RiskLevel,
    SignalSummary,
)


class FakeProvider:
    """Test điều khiển được từng kết quả và ghi lại những gì đã được gửi đi."""

    def __init__(self) -> None:
        self.chunks: tuple[str, ...] = ("Mình ", "đang ", "lắng nghe ", "bạn.")
        self.chunk_delay = 0.0
        self.classify_delay = 0.0
        # Khi gán, mọi lời gọi chờ sự kiện này mới chạy tiếp (để giữ AI "đang trả lời").
        self.gate: asyncio.Event | None = None
        self.error: AiError | None = None
        self.fail_after_chunks: int | None = None
        # Câu nào của nhân viên chứa chuỗi bên trái thì phân loại thành mức bên phải.
        self.rules: dict[str, RiskLevel] = {}
        self.default_risk = RiskLevel.HIGH_RISK
        self.summary = SignalSummary(("WORKLOAD_DEMANDS",), ("Nhân viên kể về áp lực.",), False)
        self.calls: list[tuple[str, tuple[AnonymizedMessage, ...]]] = []
        # Được đặt khi có lời gọi đầu tiên, để test chờ đúng lúc AI "đang bận".
        self.called = asyncio.Event()

    def reset(self) -> None:
        """Về trạng thái ban đầu giữa hai test."""
        self.__init__()  # type: ignore[misc]

    def block(self) -> None:
        self.error = AiBlocked("blocked")

    def fail(self) -> None:
        self.error = AiUnavailable("unavailable")

    async def _enter(self, name: str, messages: Sequence[AnonymizedMessage]) -> None:
        self.calls.append((name, tuple(messages)))
        self.called.set()
        if self.gate is not None:
            await self.gate.wait()
        if self.error is not None:
            raise self.error

    async def stream_reply(self, messages: Sequence[AnonymizedMessage]) -> AsyncIterator[str]:
        await self._enter("stream_reply", messages)
        for index, chunk in enumerate(self.chunks):
            if self.fail_after_chunks == index:
                raise AiUnavailable("cut off")
            if self.chunk_delay:
                await asyncio.sleep(self.chunk_delay)
            yield chunk

    async def classify_risk(self, messages: Sequence[AnonymizedMessage]) -> RiskClassification:
        await self._enter("classify_risk", messages)
        if self.classify_delay:
            await asyncio.sleep(self.classify_delay)
        text = " ".join(m.content for m in messages if m.role == "user").lower()
        for needle, level in self.rules.items():
            if needle.lower() in text:
                return RiskClassification(level, "FIGURE_OF_SPEECH")
        return RiskClassification(self.default_risk, "EXPLICIT_INTENT")

    async def summarize(self, messages: Sequence[AnonymizedMessage]) -> SignalSummary:
        await self._enter("summarize", messages)
        return self.summary
