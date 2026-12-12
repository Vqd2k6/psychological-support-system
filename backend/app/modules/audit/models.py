from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class AuditLog(Base):
    """Chỉ thêm mới. Bảng phân vùng theo tháng, trigger chặn sửa và xóa."""

    __tablename__ = "audit_logs"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    created_at: Mapped[datetime] = mapped_column(primary_key=True, server_default=func.now())
    category: Mapped[str] = mapped_column(String(15))
    case_id: Mapped[UUID | None]
    actor_id: Mapped[UUID | None]
    action_code: Mapped[str] = mapped_column(String(80))
    # `metadata` là tên riêng của SQLAlchemy nên thuộc tính mang tên khác.
    details: Mapped[dict[str, Any]] = mapped_column("metadata", JSONB, default=dict)
