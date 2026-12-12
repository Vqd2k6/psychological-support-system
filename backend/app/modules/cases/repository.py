from collections.abc import Collection
from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.cases.models import PsychologyCase

FROZEN = "FROZEN_OFFBOARDED"
PURGED = "PURGED"


async def freeze(
    db: AsyncSession, employee_id: UUID, now: datetime, retention_months: int
) -> list[tuple[UUID, datetime]]:
    rows = await db.execute(
        update(PsychologyCase)
        .where(
            PsychologyCase.employee_id == employee_id,
            PsychologyCase.status.not_in([FROZEN, PURGED]),
        )
        .values(
            status=FROZEN,
            # Cộng tháng theo lịch, không quy về 30 ngày.
            purge_scheduled_at=now + func.make_interval(0, retention_months),
        )
        .returning(PsychologyCase.id, PsychologyCase.purge_scheduled_at)
    )
    return [(case_id, purge_at) for case_id, purge_at in rows if purge_at]


async def reassign_of_employees(
    db: AsyncSession, employee_ids: Collection[UUID], to_id: UUID
) -> list[tuple[UUID, UUID]]:
    """Đổi người phụ trách mọi hồ sơ của các nhân viên. Trả (hồ sơ, người phụ trách cũ)."""
    rows = await db.execute(
        select(PsychologyCase.id, PsychologyCase.psychologist_id)
        .where(
            PsychologyCase.employee_id.in_(employee_ids), PsychologyCase.psychologist_id != to_id
        )
        .order_by(PsychologyCase.id)
        .with_for_update()
    )
    return await _move(db, [(case_id, old) for case_id, old in rows], to_id)


async def reassign_all_from(
    db: AsyncSession, from_id: UUID, to_id: UUID
) -> list[tuple[UUID, UUID]]:
    """Hồ sơ còn sót đứng tên người cũ, ví dụ hồ sơ đã ẩn danh không còn gắn với nhân viên nào."""
    rows = await db.scalars(
        select(PsychologyCase.id)
        .where(PsychologyCase.psychologist_id == from_id)
        .order_by(PsychologyCase.id)
        .with_for_update()
    )
    return await _move(db, [(case_id, from_id) for case_id in rows], to_id)


async def _move(
    db: AsyncSession, cases: list[tuple[UUID, UUID]], to_id: UUID
) -> list[tuple[UUID, UUID]]:
    if cases:
        await db.execute(
            update(PsychologyCase)
            .where(PsychologyCase.id.in_([case_id for case_id, _ in cases]))
            .values(psychologist_id=to_id)
        )
    return cases


async def has_cases(db: AsyncSession, psychologist_id: UUID) -> bool:
    found = await db.scalar(
        select(PsychologyCase.id).where(PsychologyCase.psychologist_id == psychologist_id).limit(1)
    )
    return found is not None
