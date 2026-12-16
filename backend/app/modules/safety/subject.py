"""Hợp đồng giữa `safety` và nơi phát sinh ca SOS (chat, bài tự đánh giá).

`safety` không biết chat hay bài đánh giá là gì. Mỗi nguồn cài `SosSubject`; `app/container.py`
đăng ký vào `SubjectRegistry`, cùng cách M1 nối `ActorDirectory`.
"""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Literal, Protocol
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession


class SosSource(StrEnum):
    CHAT = "CHAT"
    ASSESSMENT = "ASSESSMENT"


@dataclass(frozen=True, slots=True)
class SosRef:
    """Thứ nguồn cần để tìm lại nội dung của ca."""

    escalation_id: UUID
    subject_id: UUID | None
    employee_id: UUID | None
    case_id: UUID | None


@dataclass(frozen=True, slots=True)
class SosMessage:
    id: UUID
    sender: Literal["EMPLOYEE", "AI"]
    content: str
    triggered_sos: bool
    created_at: datetime


@dataclass(frozen=True, slots=True)
class SosOpenAnswer:
    position: int
    answer: str
    triggered_sos: bool


@dataclass(frozen=True, slots=True)
class SosContent:
    messages: list[SosMessage]
    open_answers: list[SosOpenAnswer]
    ai_signal_summary: str | None
    # Bộ câu hỏi của bài tự đánh giá; None với phiên chat.
    question_set: int | None = None


class SosSubject(Protocol):
    async def content_for_psychologist(self, db: AsyncSession, ref: SosRef) -> SosContent: ...

    async def mark_escalated(self, db: AsyncSession, ref: SosRef) -> None:
        """Ca đã chốt gửi cho Tâm lý viên: khóa quyền thu hồi, gắn hồ sơ."""
        ...

    async def mark_dismissed(self, db: AsyncSession, ref: SosRef) -> None:
        """`LOW_RISK`: trả nguồn về như chưa có ca (phiên chat về PRIVATE, xóa nháp)."""
        ...


class SubjectRegistry:
    def __init__(self) -> None:
        self._subjects: dict[SosSource, SosSubject] = {}

    def register(self, source: SosSource, subject: SosSubject) -> None:
        self._subjects[source] = subject

    def unregister(self, source: SosSource) -> None:
        self._subjects.pop(source, None)

    def get(self, source: SosSource) -> SosSubject | None:
        return self._subjects.get(source)
