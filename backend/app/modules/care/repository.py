from collections.abc import Collection, Sequence
from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.modules.care.models import Advice, Appointment, Checkin, Evaluation, SupportPlan


async def advice_of(db: AsyncSession, case_id: UUID) -> Sequence[Advice]:
    query = select(Advice).where(Advice.case_id == case_id).order_by(Advice.created_at, Advice.id)
    return (await db.scalars(query)).all()


async def evaluations_of(db: AsyncSession, case_id: UUID) -> Sequence[Evaluation]:
    query = (
        select(Evaluation)
        .where(Evaluation.case_id == case_id)
        .order_by(Evaluation.evaluated_at.desc(), Evaluation.id)
    )
    return (await db.scalars(query)).all()


async def has_evaluation(db: AsyncSession, case_id: UUID) -> bool:
    query = select(Evaluation.id).where(Evaluation.case_id == case_id).limit(1)
    return await db.scalar(query) is not None


async def appointment_of(db: AsyncSession, case_id: UUID) -> Appointment | None:
    return await fetch_one(db, select(Appointment).where(Appointment.case_id == case_id))


async def plan_of(db: AsyncSession, case_id: UUID) -> SupportPlan | None:
    return await fetch_one(db, select(SupportPlan).where(SupportPlan.case_id == case_id))


async def plan_by_id(db: AsyncSession, plan_id: UUID) -> SupportPlan | None:
    return await fetch_one(db, select(SupportPlan).where(SupportPlan.id == plan_id))


async def plans_of(db: AsyncSession, case_ids: Collection[UUID]) -> dict[UUID, SupportPlan]:
    query = select(SupportPlan).where(SupportPlan.case_id.in_(case_ids))
    return {plan.case_id: plan for plan in await db.scalars(query)}


async def checkins_of(db: AsyncSession, plan_id: UUID) -> Sequence[Checkin]:
    query = (
        select(Checkin)
        .where(Checkin.plan_id == plan_id)
        .order_by(Checkin.created_at.desc(), Checkin.id)
    )
    return (await db.scalars(query)).all()


async def checkin_stats(
    db: AsyncSession, plan_ids: Collection[UUID]
) -> dict[UUID, tuple[int, datetime]]:
    """Số lần check-in và lần gần nhất của từng kế hoạch."""
    query = (
        select(Checkin.plan_id, func.count(), func.max(Checkin.created_at))
        .where(Checkin.plan_id.in_(plan_ids))
        .group_by(Checkin.plan_id)
    )
    return {plan_id: (count, last) for plan_id, count, last in await db.execute(query)}
