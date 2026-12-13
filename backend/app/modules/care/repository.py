from collections.abc import Collection, Sequence
from datetime import date, datetime
from uuid import UUID

from sqlalchemy import case, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.core.pagination import Page, PageQuery, fetch_page
from app.modules.care.models import (
    Advice,
    Appointment,
    Checkin,
    ErasureRequest,
    Evaluation,
    SupportPlan,
)
from app.modules.cases.clinical import CaseStatus, PsychologyCase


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


# Hồ sơ đã đóng thì không còn việc gì để nhắc.
_OPEN = PsychologyCase.status.not_in(
    [CaseStatus.ARCHIVED, CaseStatus.FROZEN_OFFBOARDED, CaseStatus.PURGED]
)


async def appointments_to_remind(
    db: AsyncSession, after: datetime, before: datetime, today: date
) -> list[tuple[Appointment, PsychologyCase]]:
    """Lịch còn lại trong ngày, chưa nhắc hôm nay."""
    query = (
        select(Appointment, PsychologyCase)
        .join(PsychologyCase, PsychologyCase.id == Appointment.case_id)
        .where(
            Appointment.scheduled_at > after,
            Appointment.scheduled_at < before,
            Appointment.reminded_on.is_distinct_from(today),
            _OPEN,
        )
        .with_for_update(of=Appointment, skip_locked=True)
    )
    return [(appointment, case) for appointment, case in await db.execute(query)]


async def plans_to_review(
    db: AsyncSession, today: date
) -> list[tuple[SupportPlan, PsychologyCase]]:
    """Kế hoạch đến hạn hoặc quá hạn rà soát mà chưa nhắc. Đổi ngày rà soát thì được nhắc lại."""
    query = (
        select(SupportPlan, PsychologyCase)
        .join(PsychologyCase, PsychologyCase.id == SupportPlan.case_id)
        .where(SupportPlan.review_date <= today, SupportPlan.review_notified_on.is_(None), _OPEN)
        .with_for_update(of=SupportPlan, skip_locked=True)
    )
    return [(plan, case) for plan, case in await db.execute(query)]


async def delete_case_records(db: AsyncSession, case_ids: Collection[UUID]) -> None:
    """Lời khuyên, phiếu đánh giá, lịch hẹn, kế hoạch (check-in đi theo kế hoạch)."""
    for model in (Advice, Evaluation, Appointment, SupportPlan):
        await db.execute(delete(model).where(model.case_id.in_(case_ids)))


# ---- yêu cầu xóa sớm ----

_PENDING = ErasureRequest.status.in_(["RECEIVED", "IN_PROGRESS"])


async def erasure_requests(
    db: AsyncSession, page: PageQuery, status: str | None, assigned_to: UUID | None = None
) -> Page[ErasureRequest]:
    """Chưa xong và gần hạn lên trước, rồi tới các yêu cầu vừa hoàn tất."""
    query = select(ErasureRequest).order_by(
        case((_PENDING, ErasureRequest.due_at)).asc().nulls_last(),
        ErasureRequest.completed_at.desc(),
        ErasureRequest.id,
    )
    if status:
        query = query.where(ErasureRequest.status == status)
    if assigned_to:
        query = query.where(ErasureRequest.assigned_psy_id == assigned_to)
    return await fetch_page(db, query, page)


async def erasure_request(db: AsyncSession, request_id: UUID) -> ErasureRequest | None:
    query = select(ErasureRequest).where(ErasureRequest.id == request_id)
    return await fetch_one(db, query.with_for_update().execution_options(populate_existing=True))


async def open_erasure_of(db: AsyncSession, user_id: UUID) -> ErasureRequest | None:
    query = select(ErasureRequest).where(ErasureRequest.user_id == user_id, _PENDING)
    return await fetch_one(db, query)


async def erasures_due(db: AsyncSession, before: datetime) -> list[ErasureRequest]:
    """Chưa xong, tới hạn trước `before` và chưa nhắc."""
    query = select(ErasureRequest).where(
        _PENDING, ErasureRequest.due_at < before, ErasureRequest.due_notified_on.is_(None)
    )
    return list(await db.scalars(query.with_for_update(skip_locked=True)))
