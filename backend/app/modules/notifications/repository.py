from collections.abc import Collection
from datetime import datetime
from uuid import UUID

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.core.pagination import Page, PageQuery, fetch_page
from app.modules.notifications.models import EmailOutbox, Notification


def add(db: AsyncSession, email: EmailOutbox) -> None:
    db.add(email)


async def next_due(db: AsyncSession, now: datetime) -> EmailOutbox | None:
    """Lấy và khóa một email đến hạn. Bỏ qua email worker khác đang gửi."""
    return await fetch_one(
        db,
        select(EmailOutbox)
        .where(EmailOutbox.status == "PENDING", EmailOutbox.next_attempt_at <= now)
        # Email SOS (priority cao) đi trước mọi email khác (D44).
        .order_by(EmailOutbox.priority.desc(), EmailOutbox.next_attempt_at, EmailOutbox.id)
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


def add_notification(db: AsyncSession, notification: Notification) -> None:
    db.add(notification)


async def list_for(db: AsyncSession, recipient_id: UUID, page: PageQuery) -> Page[Notification]:
    query = (
        select(Notification)
        .where(Notification.recipient_id == recipient_id)
        .order_by(Notification.created_at.desc(), Notification.id)
    )
    return await fetch_page(db, query, page)


async def unread_count(db: AsyncSession, recipient_id: UUID) -> int:
    count = await db.scalar(
        select(func.count()).where(
            Notification.recipient_id == recipient_id, Notification.is_read.is_(False)
        )
    )
    return count or 0


async def get_owned(
    db: AsyncSession, recipient_id: UUID, notification_id: UUID
) -> Notification | None:
    query = select(Notification).where(
        Notification.id == notification_id, Notification.recipient_id == recipient_id
    )
    return await fetch_one(db, query.with_for_update())


async def count_owned(db: AsyncSession, recipient_id: UUID, ids: Collection[UUID]) -> int:
    count = await db.scalar(
        select(func.count()).where(
            Notification.recipient_id == recipient_id, Notification.id.in_(ids)
        )
    )
    return count or 0


async def mark_read(db: AsyncSession, recipient_id: UUID, ids: Collection[UUID] | None) -> int:
    """Đánh dấu đã đọc; `ids=None` là tất cả. Trả số thông báo thật sự đổi trạng thái."""
    statement = (
        update(Notification)
        .where(Notification.recipient_id == recipient_id, Notification.is_read.is_(False))
        .values(is_read=True)
    )
    if ids is not None:
        statement = statement.where(Notification.id.in_(ids))
    result = await db.execute(statement)
    return int(result.rowcount)  # type: ignore[attr-defined]


async def delete_unread_by_target(db: AsyncSession, target_route: str) -> None:
    await db.execute(
        delete(Notification).where(
            Notification.target_route == target_route, Notification.is_read.is_(False)
        )
    )


async def cancel_pending_for_target(db: AsyncSession, target_route: str) -> None:
    ids = select(Notification.id).where(Notification.target_route == target_route)
    await db.execute(
        update(EmailOutbox)
        .where(EmailOutbox.status == "PENDING", EmailOutbox.notification_id.in_(ids))
        .values(status="CANCELLED", payload_encrypted=None)
    )
