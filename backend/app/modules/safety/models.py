from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import ForeignKey, SmallInteger, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class SosEscalation(Base):
    """Ca SOS. Không có cột nội dung: nội dung nằm ở phiên chat hoặc bài đánh giá."""

    __tablename__ = "sos_escalations"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    session_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("ai_chat_sessions.id", ondelete="SET NULL")
    )
    assessment_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("assessment_submissions.id", ondelete="SET NULL")
    )
    case_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("psychology_cases.id", ondelete="SET NULL")
    )
    employee_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    primary_psychologist_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    backup_psychologist_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    state: Mapped[str] = mapped_column(
        String(30), server_default="PENDING_AI_CONFIRM", default="PENDING_AI_CONFIRM"
    )
    ai_risk_level: Mapped[str | None] = mapped_column(String(20))
    review_outcome: Mapped[str | None] = mapped_column(String(20))
    # Mốc bắt đầu của cấp hiện tại; số phút làm việc được tính từ đây mỗi lần quét (D44).
    level_started_at: Mapped[datetime | None]
    keyword_matched_at: Mapped[datetime] = mapped_column(server_default=func.now())
    ai_confirmed_at: Mapped[datetime | None]
    sent_at: Mapped[datetime | None]
    escalated_at: Mapped[datetime | None]
    admin_notified_at: Mapped[datetime | None]
    accepted_at: Mapped[datetime | None]
    accepted_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    acknowledged_at: Mapped[datetime | None]
    acknowledged_by_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    legal_retain_until: Mapped[datetime | None]


class BannedKeyword(Base):
    __tablename__ = "banned_keywords"
    __table_args__ = (UniqueConstraint("group_number", "term"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    group_number: Mapped[int] = mapped_column(SmallInteger)
    term: Mapped[str] = mapped_column(String(150))
    match_undiacritized: Mapped[bool] = mapped_column(server_default="false", default=False)
    channels: Mapped[list[str]] = mapped_column(ARRAY(Text))
    is_active: Mapped[bool] = mapped_column(server_default="true", default=True)
