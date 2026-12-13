from collections.abc import Collection, Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.analytics.models import DashboardSuppression, StatEvent


@dataclass(frozen=True, slots=True)
class EventRow:
    event_type: str
    employee: str | None
    case: str | None
    codes: dict[str, Any]
    day: date


async def events_between(
    db: AsyncSession,
    start: date,
    end: date,
    *,
    department_id: UUID | None = None,
    group_id: UUID | None = None,
) -> list[EventRow]:
    """Theo thứ tự ghi. Phòng ban và Khối là giá trị lúc phát sinh sự kiện."""
    query = (
        select(
            StatEvent.event_type,
            StatEvent.employee_anon_hash,
            StatEvent.case_anon_hash,
            StatEvent.metadata_codes,
            StatEvent.event_date,
        )
        .where(StatEvent.event_date.between(start, end))
        .order_by(StatEvent.seq)
    )
    if department_id is not None:
        query = query.where(StatEvent.department_id == department_id)
    if group_id is not None:
        query = query.where(StatEvent.group_id == group_id)
    return [EventRow(*row) for row in await db.execute(query)]


async def suppressed(
    db: AsyncSession, scope_key: str, period_keys: Collection[str]
) -> Sequence[DashboardSuppression]:
    query = select(DashboardSuppression).where(
        DashboardSuppression.scope_key == scope_key,
        DashboardSuppression.period_key.in_(period_keys),
    )
    return (await db.scalars(query)).all()


async def remember_suppressed(db: AsyncSession, rows: list[dict[str, str]]) -> None:
    if rows:
        await db.execute(insert(DashboardSuppression).values(rows).on_conflict_do_nothing())
