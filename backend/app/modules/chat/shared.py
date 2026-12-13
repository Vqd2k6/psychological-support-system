"""Những gì chat trao cho cổng Tâm lý viên, thay cho model DB."""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from app.modules.safety.public import SosMessage


@dataclass(frozen=True, slots=True)
class SharedSession:
    id: UUID
    case_id: UUID
    title: str
    # None với phiên vào hồ sơ qua ca SOS, không do nhân viên bấm gửi.
    submitted_at: datetime | None
    reviewed_at: datetime | None


@dataclass(frozen=True, slots=True)
class SharedChat:
    messages: list[SosMessage]
    ai_signal_summary: str | None
