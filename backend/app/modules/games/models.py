"""Bảng của thư giãn và trò chơi. Bảng Khu vườn bí mật và ảnh thêm model khi làm tính năng."""

from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import ForeignKey, SmallInteger, String, Text, UniqueConstraint, func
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
