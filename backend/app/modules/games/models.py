"""Bảng của thư giãn và trò chơi (migration 0005)."""

from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import REAL, ForeignKey, SmallInteger, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class RelaxCertificate(Base):
    __tablename__ = "relax_certificates"
    __table_args__ = (UniqueConstraint("user_id", "activity_type", "completed_date"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    activity_type: Mapped[str] = mapped_column(String(20))
    completed_date: Mapped[date]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class FortuneQuote(Base):
    """Câu luận quẻ của Thầy Mèo, chia bốn nhóm."""

    __tablename__ = "fortune_quotes"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    group_number: Mapped[int] = mapped_column(SmallInteger)
    content: Mapped[str] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(server_default="true", default=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())


class GardenFlower(Base):
    """Bông hoa ở Khu vườn bí mật. `author_id` không bao giờ ra khỏi module (NFR-SEC-09)."""

    __tablename__ = "secret_garden_flowers"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    author_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    flower_type: Mapped[str] = mapped_column(String(20))
    content: Mapped[str] = mapped_column(String(280))
    heart_count: Mapped[int] = mapped_column(server_default="0", default=0)
    report_count: Mapped[int] = mapped_column(server_default="0", default=0)
    status: Mapped[str] = mapped_column(String(25), server_default="VISIBLE", default="VISIBLE")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    # Vị trí trên rạn, theo phần của cả dải rạn (ngang) và của lớp đáy cát (dọc), 0..1 (D51).
    pos_x: Mapped[float] = mapped_column(REAL)
    pos_y: Mapped[float] = mapped_column(REAL)
    # Người đã hái: chỉ dùng để lọc như `author_id`, không bao giờ trả ra (D51).
    picked_by: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    picked_at: Mapped[datetime | None]


class GardenReply(Base):
    __tablename__ = "secret_garden_replies"
    __table_args__ = (UniqueConstraint("flower_id", "author_id"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    flower_id: Mapped[UUID] = mapped_column(
        ForeignKey("secret_garden_flowers.id", ondelete="CASCADE")
    )
    author_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    content: Mapped[str] = mapped_column(String(280))
    report_count: Mapped[int] = mapped_column(server_default="0", default=0)
    status: Mapped[str] = mapped_column(String(25), server_default="VISIBLE", default="VISIBLE")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class GardenHeart(Base):
    __tablename__ = "secret_garden_hearts"

    flower_id: Mapped[UUID] = mapped_column(
        ForeignKey("secret_garden_flowers.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class GardenReport(Base):
    __tablename__ = "secret_garden_reports"
    __table_args__ = (UniqueConstraint("target_type", "target_id", "reporter_id"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    target_type: Mapped[str] = mapped_column(String(10))
    target_id: Mapped[UUID]
    target_author_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    reporter_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    reason: Mapped[str] = mapped_column(String(60))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class ReportRestriction(Base):
    """Khóa quyền báo cáo khi báo cáo bất thường (D15, D24). Không báo cho ai."""

    __tablename__ = "report_restrictions"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    blocked_until: Mapped[datetime]
    reason_code: Mapped[str] = mapped_column(String(50))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class AiGenerationQuota(Base):
    """Số lượt tạo ảnh AI của Dear Little Me mỗi người mỗi ngày (giờ Việt Nam)."""

    __tablename__ = "ai_generation_quotas"
    __table_args__ = (UniqueConstraint("user_id", "quota_date"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    quota_date: Mapped[date]
    used_count: Mapped[int] = mapped_column(server_default="0", default=0)
