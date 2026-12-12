from collections.abc import Collection
from datetime import datetime
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.modules.notifications.models import EmailOutbox


def add(db: AsyncSession, email: EmailOutbox) -> None:
    db.add(email)


async def next_due(db: AsyncSession, now: datetime) -> EmailOutbox | None:
    """Lấy và khóa một email đến hạn. Bỏ qua email worker khác đang gửi."""
    return await fetch_one(
        db,
        select(EmailOutbox)
        .where(EmailOutbox.status == "PENDING", EmailOutbox.next_attempt_at <= now)
        .order_by(EmailOutbox.next_attempt_at, EmailOutbox.id)
        .limit(1)
        .with_for_update(skip_locked=True),
    )


async def cancel_pending(
    db: AsyncSession, user_ids: Collection[UUID], template_code: str | None
) -> None:
    statement = (
        update(EmailOutbox)
        .where(EmailOutbox.recipient_user_id.in_(user_ids), EmailOutbox.status == "PENDING")
        .values(status="CANCELLED", payload_encrypted=None)
    )
    if template_code:
        statement = statement.where(EmailOutbox.template_code == template_code)
    await db.execute(statement)
