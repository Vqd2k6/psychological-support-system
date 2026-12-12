from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class PsychologyCase(Base):
    __tablename__ = "psychology_cases"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    case_code: Mapped[str] = mapped_column(String(32), unique=True)
    employee_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    psychologist_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    status: Mapped[str] = mapped_column(
        String(25), server_default="PENDING_REVIEW", default="PENDING_REVIEW"
    )
    reason_for_contact_encrypted: Mapped[str | None] = mapped_column(Text)
    private_notes_encrypted: Mapped[str | None] = mapped_column(Text)
    archived_at: Mapped[datetime | None]
    purge_scheduled_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())
