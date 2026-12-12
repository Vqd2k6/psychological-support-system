from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class UserImport(Base):
    __tablename__ = "user_imports"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    created_by: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    status: Mapped[str] = mapped_column(String(12))
    file_name: Mapped[str] = mapped_column(String(255))
    total_rows: Mapped[int]
    valid_rows: Mapped[int]
    errors: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, server_default="[]")
    rows_encrypted: Mapped[str | None] = mapped_column(Text)
    expires_at: Mapped[datetime]
    committed_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
