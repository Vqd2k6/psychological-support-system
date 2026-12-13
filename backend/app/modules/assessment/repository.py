from collections.abc import Collection, Sequence
from datetime import datetime
from uuid import UUID

from sqlalchemy import ColumnElement, delete, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.modules.assessment.models import AssessmentSubmission

DRAFT = "DRAFT"
SUBMITTED = "SUBMITTED"
EXPIRED = "EXPIRED"


async def draft_of(
    db: AsyncSession, employee_id: UUID, *, lock: bool
) -> AssessmentSubmission | None:
    query = select(AssessmentSubmission).where(
        AssessmentSubmission.employee_id == employee_id, AssessmentSubmission.status == DRAFT
    )
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return await fetch_one(db, query)


async def get(
    db: AsyncSession, submission_id: UUID, *, lock: bool = False
) -> AssessmentSubmission | None:
    query = select(AssessmentSubmission).where(AssessmentSubmission.id == submission_id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return await fetch_one(db, query)


async def of_cases(db: AsyncSession, case_ids: Collection[UUID]) -> Sequence[AssessmentSubmission]:
    """Bài đang nằm trong các hồ sơ: đã nộp, hoặc nháp đã gắn ca SOS."""
    query = select(AssessmentSubmission).where(AssessmentSubmission.case_id.in_(case_ids))
    return (await db.scalars(query)).all()


async def expire_drafts(db: AsyncSession, created_before: datetime) -> int:
    result = await db.execute(
        update(AssessmentSubmission)
        .where(
            AssessmentSubmission.status == DRAFT,
            AssessmentSubmission.created_at < created_before,
        )
        .values(status=EXPIRED)
    )
    return result.rowcount  # type: ignore[attr-defined, no-any-return]


async def delete_draft(db: AsyncSession, submission_id: UUID) -> None:
    await db.execute(delete(AssessmentSubmission).where(AssessmentSubmission.id == submission_id))


async def delete_owned_by(
    db: AsyncSession, employee_id: UUID | None, case_ids: Collection[UUID]
) -> None:
    """Xóa bài của các hồ sơ; có `employee_id` thì xóa cả nháp và bài của người đó."""
    wanted: ColumnElement[bool] = AssessmentSubmission.case_id.in_(case_ids)
    if employee_id is not None:
        wanted = or_(wanted, AssessmentSubmission.employee_id == employee_id)
    await db.execute(delete(AssessmentSubmission).where(wanted))
