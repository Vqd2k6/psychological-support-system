from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import ForeignKey, SmallInteger, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class AssessmentSubmission(Base):
    """Bài tự đánh giá.

    `DRAFT` chỉ có khi câu mở dính Nhóm 1 trước khi nộp (D40). Quá 24 giờ thì thành `EXPIRED`.
    """

    __tablename__ = "assessment_submissions"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    employee_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    case_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("psychology_cases.id", ondelete="CASCADE")
    )
    status: Mapped[str] = mapped_column(String(12), server_default="SUBMITTED", default="SUBMITTED")
    # Bộ câu hỏi nhân viên đã thấy; chữ của từng bộ nằm ở frontend (`questions.ts`).
    question_set: Mapped[int] = mapped_column(SmallInteger, server_default="1")
    open_answers_encrypted: Mapped[str] = mapped_column(Text)
    # Câu mở đã kích hoạt SOS, giữ riêng dù nhân viên sửa lại.
    sos_answer_encrypted: Mapped[str | None] = mapped_column(Text)
    quiz_choices: Mapped[Any | None] = mapped_column(JSONB)
    not_ready_count: Mapped[int] = mapped_column(server_default="0", default=0)
    triggered_sos: Mapped[bool] = mapped_column(server_default="false", default=False)
    submitted_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    reviewed_at: Mapped[datetime | None]
