from collections.abc import Collection, Sequence
from datetime import datetime
from uuid import UUID

from sqlalchemy import ColumnElement, and_, case, delete, func, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.core.errors import AppError, Detail, ErrorCode
from app.core.pagination import Page, PageQuery, contains, fetch_page, order_by
from app.modules.safety.models import BannedKeyword, SosEscalation

_SORT = {"groupNumber": BannedKeyword.group_number, "term": BannedKeyword.term}


async def list_keywords(
    db: AsyncSession,
    page: PageQuery,
    *,
    sort: str,
    group_number: int | None,
    is_active: bool | None,
    q: str | None,
) -> Page[BannedKeyword]:
    query = select(BannedKeyword).order_by(*order_by(sort, _SORT, BannedKeyword.id))
    if group_number is not None:
        query = query.where(BannedKeyword.group_number == group_number)
    if is_active is not None:
        query = query.where(BannedKeyword.is_active == is_active)
    if q:
        query = query.where(contains(BannedKeyword.term, q))
    return await fetch_page(db, query, page)


async def active_for_channel(db: AsyncSession, channel: str) -> list[BannedKeyword]:
    query = select(BannedKeyword).where(
        BannedKeyword.is_active, BannedKeyword.channels.contains([channel])
    )
    return list(await db.scalars(query))


async def get_for_update(db: AsyncSession, keyword_id: UUID) -> BannedKeyword | None:
    query = select(BannedKeyword).where(BannedKeyword.id == keyword_id).with_for_update()
    return await fetch_one(db, query.execution_options(populate_existing=True))


async def save(db: AsyncSession, keyword: BannedKeyword) -> None:
    db.add(keyword)
    try:
        await db.flush()
    except IntegrityError as exc:
        if "banned_keywords_group_number_term_key" in str(exc.orig):
            detail = Detail("Từ này đã có trong nhóm.", field="term", code="TERM_TAKEN")
            raise AppError(ErrorCode.COMMON_409, [detail]) from None
        raise


async def add_missing(db: AsyncSession, rows: list[dict[str, object]]) -> None:
    await db.execute(insert(BannedKeyword).values(rows).on_conflict_do_nothing())


# ---- Ca SOS ----

CLOCK_STATES = ("SENT_PRIMARY", "PRIMARY_ESCALATED")
ACTIVE_STATES = ("SENT_PRIMARY", "PRIMARY_ESCALATED", "ADMIN_NOTIFIED", "ACCEPTED")
OPEN_STATES = ("PENDING_AI_CONFIRM", *ACTIVE_STATES)
UNANSWERED_STATES = ("SENT_PRIMARY", "PRIMARY_ESCALATED", "ADMIN_NOTIFIED")


async def open_for_subject(
    db: AsyncSession, *, session_id: UUID | None, assessment_id: UUID | None
) -> SosEscalation | None:
    query = select(SosEscalation).where(SosEscalation.state != "ACKNOWLEDGED")
    if session_id is not None:
        query = query.where(SosEscalation.session_id == session_id)
    else:
        query = query.where(SosEscalation.assessment_id == assessment_id)
    return await fetch_one(db, query.with_for_update().execution_options(populate_existing=True))


async def get_escalation(
    db: AsyncSession, escalation_id: UUID, *, skip_locked: bool = False, lock: bool = True
) -> SosEscalation | None:
    query = select(SosEscalation).where(SosEscalation.id == escalation_id)
    if lock:
        query = query.with_for_update(skip_locked=skip_locked)
    return await fetch_one(db, query.execution_options(populate_existing=True))


async def stale_pending_ids(db: AsyncSession, before: datetime) -> list[UUID]:
    rows = await db.scalars(
        select(SosEscalation.id)
        .where(
            SosEscalation.state == "PENDING_AI_CONFIRM", SosEscalation.keyword_matched_at <= before
        )
        .order_by(SosEscalation.keyword_matched_at, SosEscalation.id)
    )
    return list(rows)


async def clock_running_ids(db: AsyncSession) -> list[UUID]:
    rows = await db.scalars(
        select(SosEscalation.id)
        .where(SosEscalation.state.in_(CLOCK_STATES))
        .order_by(SosEscalation.level_started_at, SosEscalation.id)
    )
    return list(rows)


async def of_employees_unfinished(
    db: AsyncSession, employee_ids: Collection[UUID]
) -> list[SosEscalation]:
    query = (
        select(SosEscalation)
        .where(SosEscalation.employee_id.in_(employee_ids), SosEscalation.state != "ACKNOWLEDGED")
        .order_by(SosEscalation.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    return list(await db.scalars(query))


def visible_to(psychologist_id: UUID) -> ColumnElement[bool]:
    """TLV chính thấy ca từ lúc gửi; TLV dự phòng từ lúc leo thang tới khi có kết luận."""
    return or_(
        and_(
            SosEscalation.primary_psychologist_id == psychologist_id,
            SosEscalation.sent_at.is_not(None),
        ),
        and_(
            SosEscalation.backup_psychologist_id == psychologist_id,
            SosEscalation.escalated_at.is_not(None),
            or_(
                SosEscalation.state != "ACKNOWLEDGED",
                SosEscalation.acknowledged_by_id == psychologist_id,
            ),
        ),
    )


async def list_visible(
    db: AsyncSession, psychologist_id: UUID, page: PageQuery, *, acknowledged: bool
) -> Page[SosEscalation]:
    unanswered = case((SosEscalation.state.in_(UNANSWERED_STATES), 0), else_=1)
    query = (
        select(SosEscalation)
        .where(
            visible_to(psychologist_id),
            (SosEscalation.state == "ACKNOWLEDGED")
            if acknowledged
            else (SosEscalation.state != "ACKNOWLEDGED"),
        )
        .order_by(unanswered, SosEscalation.sent_at.desc(), SosEscalation.id)
    )
    return await fetch_page(db, query, page)


async def list_admin_notified(db: AsyncSession, page: PageQuery) -> Page[SosEscalation]:
    query = (
        select(SosEscalation)
        .where(SosEscalation.state == "ADMIN_NOTIFIED")
        .order_by(SosEscalation.admin_notified_at, SosEscalation.id)
    )
    return await fetch_page(db, query, page)


async def sent_of_cases(db: AsyncSession, case_ids: Collection[UUID]) -> Sequence[SosEscalation]:
    """Ca đã gửi cho Tâm lý viên, cũ nhất trước."""
    query = (
        select(SosEscalation)
        .where(SosEscalation.case_id.in_(case_ids), SosEscalation.sent_at.is_not(None))
        .order_by(SosEscalation.sent_at, SosEscalation.id)
    )
    return (await db.scalars(query)).all()


async def has_unfinished_for(db: AsyncSession, psychologist_id: UUID) -> bool:
    found = await db.scalar(
        select(SosEscalation.id)
        .where(
            SosEscalation.state != "ACKNOWLEDGED",
            or_(
                SosEscalation.primary_psychologist_id == psychologist_id,
                SosEscalation.backup_psychologist_id == psychologist_id,
            ),
        )
        .limit(1)
    )
    return found is not None


async def delete_escalation(db: AsyncSession, escalation: SosEscalation) -> None:
    await db.delete(escalation)
    await db.flush()


def _records_of(employee_id: UUID | None, case_ids: Collection[UUID]) -> ColumnElement[bool]:
    wanted: ColumnElement[bool] = SosEscalation.case_id.in_(case_ids)
    if employee_id is not None:
        wanted = or_(wanted, SosEscalation.employee_id == employee_id)
    return wanted


async def retain(
    db: AsyncSession,
    employee_id: UUID | None,
    case_ids: Collection[UUID],
    now: datetime,
    months: int,
) -> bool:
    """Đặt hạn giữ cho biên bản ca chưa có hạn. Trả True khi có ít nhất một ca."""
    wanted = _records_of(employee_id, case_ids)
    await db.execute(
        update(SosEscalation)
        .where(wanted, SosEscalation.legal_retain_until.is_(None))
        .values(legal_retain_until=now + func.make_interval(0, months))
    )
    return await db.scalar(select(SosEscalation.id).where(wanted).limit(1)) is not None


async def employees_with_records(db: AsyncSession, employee_ids: Collection[UUID]) -> set[UUID]:
    query = select(SosEscalation.employee_id).where(SosEscalation.employee_id.in_(employee_ids))
    return {found for found in await db.scalars(query.distinct()) if found is not None}


async def delete_expired_records(db: AsyncSession, now: datetime) -> int:
    statement = delete(SosEscalation).where(SosEscalation.legal_retain_until <= now)
    return len((await db.scalars(statement.returning(SosEscalation.id))).all())
