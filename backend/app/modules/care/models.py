"""Phần việc của Tâm lý viên trên hồ sơ, và yêu cầu xóa sớm.

Mọi nội dung chữ đều mã hóa. Phiếu đánh giá chỉ có trường chọn, không có chữ tự do (BR-06).
"""

from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import ForeignKey, String, Text, func, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


def _case_fk() -> ForeignKey:
    return ForeignKey("psychology_cases.id", ondelete="CASCADE")


class Advice(Base):
    __tablename__ = "psychologist_advice"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    case_id: Mapped[UUID] = mapped_column(_case_fk())
    psychologist_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    content_encrypted: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class Evaluation(Base):
    __tablename__ = "psychologist_evaluations"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    case_id: Mapped[UUID] = mapped_column(_case_fk())
    psychologist_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    issue_category_codes: Mapped[list[str]] = mapped_column(ARRAY(Text))
    severity_level: Mapped[str] = mapped_column(String(20))
    progress_status: Mapped[str] = mapped_column(String(20))
    sources: Mapped[list[str]] = mapped_column(
        ARRAY(Text), server_default=text("'{}'"), default=list
    )
    evaluated_at: Mapped[datetime] = mapped_column(server_default=func.now())


class Appointment(Base):
    """Mỗi hồ sơ một lịch hẹn; đặt lại thì ghi đè."""

    __tablename__ = "appointments"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    case_id: Mapped[UUID] = mapped_column(_case_fk(), unique=True)
    scheduled_at: Mapped[datetime]
    details_encrypted: Mapped[str] = mapped_column(Text)
    reminded_on: Mapped[date | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class SupportPlan(Base):
    """Mỗi hồ sơ một kế hoạch, sửa tại chỗ."""

    __tablename__ = "support_plans"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    case_id: Mapped[UUID] = mapped_column(_case_fk(), unique=True)
    goal_encrypted: Mapped[str] = mapped_column(Text)
    employee_actions_encrypted: Mapped[str] = mapped_column(Text)
    specialist_support_encrypted: Mapped[str] = mapped_column(Text)
    review_date: Mapped[date]
    review_notified_on: Mapped[date | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class Checkin(Base):
    __tablename__ = "progress_checkins"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    plan_id: Mapped[UUID] = mapped_column(ForeignKey("support_plans.id", ondelete="CASCADE"))
    progress_note_encrypted: Mapped[str] = mapped_column(Text)
    barriers_note_encrypted: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class ErasureRequest(Base):
    __tablename__ = "erasure_requests"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    assigned_psy_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    status: Mapped[str] = mapped_column(String(25), server_default="RECEIVED", default="RECEIVED")
    legal_retention_note: Mapped[str | None] = mapped_column(Text)
    requested_at: Mapped[datetime] = mapped_column(server_default=func.now())
    due_at: Mapped[datetime]
    completed_at: Mapped[datetime | None]
    due_notified_on: Mapped[date | None]
