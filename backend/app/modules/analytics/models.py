from datetime import date, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import CHAR, BigInteger, ForeignKey, Identity, String, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class StatEvent(Base):
    """Sự kiện thống kê ẩn danh. Chỉ giữ ngày, không giữ giờ phút: so giờ với phiên chat sẽ tìm ra
    người. Dòng `SOS_KEYWORD_DISMISSED` không có mã băm nhân viên hay phòng ban."""

    __tablename__ = "anonymized_stat_events"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    department_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL")
    )
    group_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("department_groups.id", ondelete="SET NULL")
    )
    employee_anon_hash: Mapped[str | None] = mapped_column(CHAR(64))
    case_anon_hash: Mapped[str | None] = mapped_column(CHAR(64))
    event_type: Mapped[str] = mapped_column(String(40))
    metadata_codes: Mapped[Any] = mapped_column(
        JSONB, server_default=text("'{}'::jsonb"), default=dict
    )
    event_date: Mapped[date]
    # Thứ tự ghi, thay cho thời điểm ghi.
    seq: Mapped[int] = mapped_column(BigInteger, Identity(always=True))


class DashboardSuppression(Base):
    """Ô Dashboard đã từng bị ẩn. Ghi một lần và không bao giờ bỏ (docs/08 mục 4.1)."""

    __tablename__ = "dashboard_suppressions"
    __table_args__ = (UniqueConstraint("scope_key", "period_key", "dimension", "code"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    scope_key: Mapped[str] = mapped_column(String(60))
    period_key: Mapped[str] = mapped_column(String(40))
    dimension: Mapped[str] = mapped_column(String(30))
    code: Mapped[str] = mapped_column(String(40))
    reason: Mapped[str] = mapped_column(String(30))
    decided_at: Mapped[datetime] = mapped_column(server_default=func.now())
