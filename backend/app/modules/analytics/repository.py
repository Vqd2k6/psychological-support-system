from collections.abc import Collection, Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.analytics.models import DashboardSuppression, StatEvent

_BATCH = 1000


@dataclass(frozen=True, slots=True)
class EventRow:
    event_type: str
    employee: str | None
    case: str | None
    codes: dict[str, Any]
    day: date
    department_id: UUID | None
    group_id: UUID | None


async def events_between(db: AsyncSession, start: date, end: date) -> list[EventRow]:
    """Theo thứ tự ghi. Phòng ban và Khối là giá trị lúc phát sinh sự kiện.

    Lấy của cả công ty: quyết định ẩn ô phải xét mọi phạm vi cùng lúc.
    """
    query = (
        select(
            StatEvent.event_type,
            StatEvent.employee_anon_hash,
            StatEvent.case_anon_hash,
            StatEvent.metadata_codes,
            StatEvent.event_date,
            StatEvent.department_id,
            StatEvent.group_id,
        )
        .where(StatEvent.event_date.between(start, end))
        .order_by(StatEvent.seq)
    )
    return [EventRow(*row) for row in await db.execute(query)]


async def suppressed(
    db: AsyncSession, scope_keys: Collection[str], period_keys: Collection[str]
) -> Sequence[DashboardSuppression]:
    query = select(DashboardSuppression).where(
        DashboardSuppression.scope_key.in_(scope_keys),
        DashboardSuppression.period_key.in_(period_keys),
    )
    return (await db.scalars(query)).all()


async def remember_suppressed(db: AsyncSession, rows: list[dict[str, str]]) -> None:
    # Chia lô: một câu lệnh PostgreSQL chỉ nhận tối đa 32767 tham số.
    for start in range(0, len(rows), _BATCH):
        batch = insert(DashboardSuppression).values(rows[start : start + _BATCH])
        await db.execute(batch.on_conflict_do_nothing())
