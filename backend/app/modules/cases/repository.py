from collections.abc import Collection
from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select, text, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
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


async def open_case_of(db: AsyncSession, employee_id: UUID) -> UUID | None:
    # Khóa chia sẻ: nếu Tâm lý viên đang lưu trữ hồ sơ này thì chờ, rồi mở hồ sơ đợt mới.
    found: UUID | None = await db.scalar(
        select(PsychologyCase.id)
        .where(
            PsychologyCase.employee_id == employee_id,
            PsychologyCase.status.not_in(["ARCHIVED", FROZEN, PURGED]),
        )
        .with_for_update(read=True)
    )
    return found


async def get(db: AsyncSession, case_id: UUID, *, lock: bool) -> PsychologyCase | None:
    query = select(PsychologyCase).where(PsychologyCase.id == case_id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return await fetch_one(db, query)


async def of_psychologist(
    db: AsyncSession, psychologist_id: UUID, statuses: Collection[str]
) -> list[PsychologyCase]:
    query = select(PsychologyCase).where(
        PsychologyCase.psychologist_id == psychologist_id, PsychologyCase.status.in_(statuses)
    )
    return list(await db.scalars(query))


async def due_for_purge(db: AsyncSession, now: datetime) -> list[UUID | None]:
    """Nhân viên (không trùng) có hồ sơ đóng băng đã tới hạn xóa."""
    query = select(PsychologyCase.employee_id).where(
        PsychologyCase.status == FROZEN, PsychologyCase.purge_scheduled_at <= now
    )
    return list(await db.scalars(query.distinct()))


async def frozen_without_employee(db: AsyncSession, now: datetime) -> list[PsychologyCase]:
    query = select(PsychologyCase).where(
        PsychologyCase.status == FROZEN,
        PsychologyCase.purge_scheduled_at <= now,
        PsychologyCase.employee_id.is_(None),
    )
    return list(await db.scalars(query.with_for_update()))


async def of_employee(db: AsyncSession, employee_id: UUID) -> list[PsychologyCase]:
    """Mọi đợt của một nhân viên, mới nhất trước."""
    query = (
        select(PsychologyCase)
        .where(PsychologyCase.employee_id == employee_id)
        .order_by(PsychologyCase.created_at.desc(), PsychologyCase.case_code.desc())
    )
    return list(await db.scalars(query))


async def next_case_number(db: AsyncSession) -> int:
    number = await db.scalar(text("SELECT nextval('case_code_seq')"))
    if number is None:
        raise RuntimeError("Sequence case_code_seq không trả số.")
    return int(number)


async def insert_open_case(
    db: AsyncSession, *, case_id: UUID, case_code: str, employee_id: UUID, psychologist_id: UUID
) -> bool:
    """Tạo hồ sơ; trả False nếu nhân viên đã có hồ sơ đang mở (chỉ mục duy nhất một phần)."""
    inserted = await db.scalar(
        insert(PsychologyCase)
        .values(
            id=case_id,
            case_code=case_code,
            employee_id=employee_id,
            psychologist_id=psychologist_id,
        )
        .on_conflict_do_nothing()
        .returning(PsychologyCase.id)
    )
    return inserted is not None


async def has_cases(db: AsyncSession, psychologist_id: UUID) -> bool:
    found = await db.scalar(
        select(PsychologyCase.id).where(PsychologyCase.psychologist_id == psychologist_id).limit(1)
    )
    return found is not None
