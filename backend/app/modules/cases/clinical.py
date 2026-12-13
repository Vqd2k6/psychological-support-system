"""Cửa riêng vào hồ sơ: mở hồ sơ, và đọc hồ sơ cho cổng Tâm lý viên. Không nằm trong `public.py`.

Chỉ `safety`, `chat`, `assessment`, `care` được import (kiểm ở tests/test_architecture.py). Nhờ vậy
code quản trị không có đường nào biết nhân viên nào có hồ sơ.
"""

from collections.abc import Collection
from datetime import datetime
from enum import StrEnum
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.cases import repository
from app.modules.cases.models import PsychologyCase

__all__ = [
    "CaseStatus",
    "PsychologyCase",
    "cases_of_employee",
    "cases_of_psychologist",
    "employees_due_for_purge",
    "frozen_without_employee",
    "get_case",
    "open_or_find_case",
]


class CaseStatus(StrEnum):
    PENDING_REVIEW = "PENDING_REVIEW"
    REVIEWED = "REVIEWED"
    SCHEDULED = "SCHEDULED"
    PLAN_ACTIVE = "PLAN_ACTIVE"
    ARCHIVED = "ARCHIVED"
    FROZEN_OFFBOARDED = "FROZEN_OFFBOARDED"
    PURGED = "PURGED"


async def get_case(db: AsyncSession, case_id: UUID, *, lock: bool = False) -> PsychologyCase | None:
    """Người gọi phải tự kiểm quyền trên `psychologist_id` hoặc `employee_id`."""
    return await repository.get(db, case_id, lock=lock)


async def cases_of_psychologist(
    db: AsyncSession, psychologist_id: UUID, statuses: Collection[CaseStatus]
) -> list[PsychologyCase]:
    return await repository.of_psychologist(db, psychologist_id, statuses)


async def cases_of_employee(db: AsyncSession, employee_id: UUID) -> list[PsychologyCase]:
    return await repository.of_employee(db, employee_id)


async def employees_due_for_purge(db: AsyncSession, now: datetime) -> list[UUID]:
    return [found for found in await repository.due_for_purge(db, now) if found is not None]


async def frozen_without_employee(db: AsyncSession, now: datetime) -> list[PsychologyCase]:
    return await repository.frozen_without_employee(db, now)


async def open_or_find_case(
    db: AsyncSession, *, employee_id: UUID, psychologist_id: UUID, year: int
) -> UUID:
    """Hồ sơ đang mở của nhân viên, hoặc tạo mới cho Tâm lý viên chính nếu chưa có (D18).

    Hai yêu cầu cùng lúc không tạo hai hồ sơ: chỉ mục duy nhất một phần chặn lần chèn thứ hai.
    """
    if (existing := await repository.open_case_of(db, employee_id)) is not None:
        return existing
    number = await repository.next_case_number(db)
    await repository.insert_open_case(
        db,
        case_id=uuid4(),
        case_code=f"WW-CASE-{year}-{number:04d}",
        employee_id=employee_id,
        psychologist_id=psychologist_id,
    )
    found = await repository.open_case_of(db, employee_id)
    if found is None:
        raise RuntimeError("Không tìm thấy hồ sơ vừa tạo hoặc hồ sơ đang mở.")
    return found
