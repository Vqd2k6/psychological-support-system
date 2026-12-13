from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class ChatSession(Base):
    __tablename__ = "ai_chat_sessions"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    employee_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    case_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("psychology_cases.id", ondelete="SET NULL")
    )
    title: Mapped[str] = mapped_column(String(200))
    visibility: Mapped[str] = mapped_column(String(25), server_default="PRIVATE", default="PRIVATE")
    message_count: Mapped[int] = mapped_column(server_default="0", default=0)
    # Khóa "AI đang trả lời": tự hết hạn nên API chết giữa chừng không khóa phiên mãi.
    reply_expires_at: Mapped[datetime | None]
    ai_signal_summary_encrypted: Mapped[str | None] = mapped_column(Text)
    submitted_at: Mapped[datetime | None]
    reviewed_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class ChatMessage(Base):
    __tablename__ = "ai_chat_messages"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(ForeignKey("ai_chat_sessions.id", ondelete="CASCADE"))
    sender: Mapped[str] = mapped_column(String(15))
    content_encrypted: Mapped[str] = mapped_column(Text)
    # Idempotency-Key của lượt gửi; chỉ có ở tin nhắn của nhân viên.
    client_key: Mapped[str | None] = mapped_column(String(80))
    triggered_sos: Mapped[bool] = mapped_column(server_default="false", default=False)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
