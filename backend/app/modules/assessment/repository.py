from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.modules.assessment.models import AssessmentSubmission

DRAFT = "DRAFT"
SUBMITTED = "SUBMITTED"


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


async def delete_draft(db: AsyncSession, submission_id: UUID) -> None:
    await db.execute(delete(AssessmentSubmission).where(AssessmentSubmission.id == submission_id))
