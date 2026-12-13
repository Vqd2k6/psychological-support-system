from datetime import date, datetime
from uuid import UUID

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.pagination import Page, PageQuery, fetch_page, order_by
from app.modules.audit.models import AuditLog

_SORT = {"createdAt": AuditLog.created_at}


def add(db: AsyncSession, entry: AuditLog) -> None:
    db.add(entry)


async def search(
    db: AsyncSession,
    page: PageQuery,
    *,
    sort: str,
    categories: list[str],
    action_code: str | None,
    actor_id: UUID | None,
    since: datetime | None,
    until: datetime | None,
) -> Page[AuditLog]:
    query: Select[tuple[AuditLog]] = select(AuditLog).where(AuditLog.category.in_(categories))
    if action_code:
        query = query.where(AuditLog.action_code == action_code)
    if actor_id:
        query = query.where(AuditLog.actor_id == actor_id)
    if since:
        query = query.where(AuditLog.created_at >= since)
    if until:
        query = query.where(AuditLog.created_at <= until)
    return await fetch_page(db, query.order_by(*order_by(sort, _SORT, AuditLog.id)), page)


async def of_case(db: AsyncSession, case_id: UUID, limit: int) -> list[AuditLog]:
    query = (
        select(AuditLog)
        .where(AuditLog.case_id == case_id, AuditLog.category == "CLINICAL")
        .order_by(AuditLog.created_at.desc(), AuditLog.id)
        .limit(limit)
    )
    return list(await db.scalars(query))


async def create_partition(db: AsyncSession, month: date) -> None:
    await db.execute(select(func.audit_create_partition(month)))


async def drop_expired_partitions(db: AsyncSession) -> int:
    return await db.scalar(select(func.audit_drop_expired_partitions())) or 0
