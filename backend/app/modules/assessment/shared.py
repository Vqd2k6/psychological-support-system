"""Những gì bài tự đánh giá trao cho cổng Tâm lý viên, thay cho model DB."""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from app.modules.safety.public import SosOpenAnswer


@dataclass(frozen=True, slots=True)
class SharedSubmission:
    id: UUID
    case_id: UUID
    # None với nháp đã vào hồ sơ qua ca SOS mà chưa nộp.
    submitted_at: datetime | None
    reviewed_at: datetime | None


@dataclass(frozen=True, slots=True)
class SharedAssessment:
    question_set: int
    open_answers: list[SosOpenAnswer]
    quiz_choices: list[int] | None
    not_ready_count: int | None
