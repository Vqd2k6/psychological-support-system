from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import ForeignKey, SmallInteger, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Notification(Base):
    """Thông báo trong ứng dụng. M2 ghi và đọc; đẩy tức thời qua SSE và email gom làm ở M3."""

    __tablename__ = "notifications"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    recipient_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    channel: Mapped[str] = mapped_column(String(25))
    priority: Mapped[str] = mapped_column(String(25), server_default="NORMAL")
    neutral_title: Mapped[str] = mapped_column(String(255))
    target_route: Mapped[str | None] = mapped_column(String(255))
    is_read: Mapped[bool] = mapped_column(server_default="false", default=False)
    email_sent_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class EmailOutbox(Base):
    """Email chờ gửi. Nội dung được mã hóa và xóa ngay khi không còn cần."""

    __tablename__ = "email_outbox"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    notification_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("notifications.id", ondelete="SET NULL")
    )
    recipient_user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    template_code: Mapped[str] = mapped_column(String(40))
    # Email SOS có độ ưu tiên cao hơn mọi email khác (D44).
    priority: Mapped[int] = mapped_column(SmallInteger, server_default="0", default=0)
    payload_encrypted: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), server_default="PENDING", default="PENDING")
    attempts: Mapped[int] = mapped_column(SmallInteger, server_default="0", default=0)
    next_attempt_at: Mapped[datetime] = mapped_column(server_default=func.now())
    expires_at: Mapped[datetime | None]
    sent_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
