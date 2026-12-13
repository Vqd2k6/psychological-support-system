from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import ForeignKey, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class SystemConfig(Base):
    __tablename__ = "system_configs"

    config_key: Mapped[str] = mapped_column(String(80), primary_key=True)
    config_value: Mapped[Any] = mapped_column(JSONB(none_as_null=False))
    updated_by: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())


class QuickPrompt(Base):
    """Câu hỏi gợi mở hiện ở khung chat AI."""

    __tablename__ = "quick_prompts"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    topic_code: Mapped[str] = mapped_column(String(40))
    prompt_text: Mapped[str] = mapped_column(String(300))
    sort_order: Mapped[int] = mapped_column(server_default="0", default=0)
    is_active: Mapped[bool] = mapped_column(server_default="true", default=True)


class SosHotline(Base):
    __tablename__ = "sos_hotlines"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    label: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(40))
    hours_note: Mapped[str | None] = mapped_column(String(200))
    info_url: Mapped[str | None] = mapped_column(String(255))
    sort_order: Mapped[int] = mapped_column(server_default="0", default=0)
    is_active: Mapped[bool] = mapped_column(server_default="true", default=True)
