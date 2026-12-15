"""Truy vấn của Khu vườn bí mật. `author_id` và `reporter_id` chỉ dùng để lọc, không trả ra."""

from collections.abc import Sequence
from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import Select, delete, exists, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.core.pagination import Page, PageQuery
from app.modules.games.models import (
    GardenFlower,
    GardenHeart,
    GardenReply,
    GardenReport,
    ReportRestriction,
)
from app.modules.identity.public import active_user_ids

VISIBLE = "VISIBLE"
AUTO_HIDDEN = "AUTO_HIDDEN"
DELETED = "DELETED_BY_AUTHOR"
FLOWER = "FLOWER"
REPLY = "REPLY"


async def lock_user(db: AsyncSession, user_id: UUID, purpose: str) -> None:
    """Khóa tới hết transaction, để hai request cùng lúc không cùng thấy "còn lượt"."""
    key = f"garden:{purpose}:{user_id}"
    await db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(key, 0))))


# ---- hoa ----


def _reported_by(user_id: UUID, target_type: str, target: Any) -> Any:
    return exists().where(
        GardenReport.target_type == target_type,
        GardenReport.target_id == target,
        GardenReport.reporter_id == user_id,
    )


def _pickable(viewer_id: UUID) -> list[Any]:
    """Hoa người xem được hái: đang hiện, của người khác còn làm việc, chưa bị mình báo cáo."""
    return [
        GardenFlower.status == VISIBLE,
        GardenFlower.author_id != viewer_id,
        GardenFlower.author_id.in_(active_user_ids()),
        ~_reported_by(viewer_id, FLOWER, GardenFlower.id),
    ]


async def blooming_count(db: AsyncSession) -> int:
    query = select(func.count()).where(
        GardenFlower.status == VISIBLE, GardenFlower.author_id.in_(active_user_ids())
    )
    return await db.scalar(query) or 0


async def flowers_since(db: AsyncSession, author_id: UUID, since: datetime) -> int:
    """Hoa đã trồng từ `since`, kể cả hoa đã tự xóa: xóa không trả lại lượt."""
    query = select(func.count()).where(
        GardenFlower.author_id == author_id, GardenFlower.created_at >= since
    )
    return await db.scalar(query) or 0


async def replies_since(db: AsyncSession, author_id: UUID, since: datetime) -> int:
    query = select(func.count()).where(
        GardenReply.author_id == author_id, GardenReply.created_at >= since
    )
    return await db.scalar(query) or 0


async def add_flower(db: AsyncSession, flower: GardenFlower) -> None:
    db.add(flower)
    await db.flush()


async def random_flower(
    db: AsyncSession, viewer_id: UUID, after: UUID | None
) -> GardenFlower | None:
    """Một hoa ngẫu nhiên; tránh bông vừa xem, trừ khi chỉ còn đúng bông đó."""
    base = select(GardenFlower).where(*_pickable(viewer_id)).order_by(func.random()).limit(1)
    if after is not None:
        found = await fetch_one(db, base.where(GardenFlower.id != after))
        if found is not None:
            return found
    return await fetch_one(db, base)


async def visible_flower(
    db: AsyncSession, flower_id: UUID, viewer_id: UUID, *, lock: bool = False
) -> GardenFlower | None:
    query = select(GardenFlower).where(GardenFlower.id == flower_id, *_pickable(viewer_id))
    if lock:
        query = query.with_for_update(of=GardenFlower)
    return await fetch_one(db, query.execution_options(populate_existing=True))


async def own_flower(db: AsyncSession, flower_id: UUID, author_id: UUID) -> GardenFlower | None:
    query = (
        select(GardenFlower)
        .where(GardenFlower.id == flower_id, GardenFlower.author_id == author_id)
        .with_for_update()
    )
    return await fetch_one(db, query)


async def liked(db: AsyncSession, flower_id: UUID, user_id: UUID) -> bool:
    query = select(
        exists().where(GardenHeart.flower_id == flower_id, GardenHeart.user_id == user_id)
    )
    return bool(await db.scalar(query))


async def replied(db: AsyncSession, flower_id: UUID, user_id: UUID) -> bool:
    query = select(
        exists().where(GardenReply.flower_id == flower_id, GardenReply.author_id == user_id)
    )
    return bool(await db.scalar(query))


async def add_heart(db: AsyncSession, flower_id: UUID, user_id: UUID, now: datetime) -> None:
    added = await db.scalar(
        insert(GardenHeart)
        .values(flower_id=flower_id, user_id=user_id, created_at=now)
        .on_conflict_do_nothing()
        .returning(GardenHeart.flower_id)
    )
    if added is not None:
        await _shift_hearts(db, flower_id, 1)


async def remove_heart(db: AsyncSession, flower_id: UUID, user_id: UUID) -> None:
    removed = await db.scalar(
        delete(GardenHeart)
        .where(GardenHeart.flower_id == flower_id, GardenHeart.user_id == user_id)
        .returning(GardenHeart.flower_id)
    )
    if removed is not None:
        await _shift_hearts(db, flower_id, -1)


async def _shift_hearts(db: AsyncSession, flower_id: UUID, step: int) -> None:
    await db.execute(
        update(GardenFlower)
        .where(GardenFlower.id == flower_id)
        .values(heart_count=func.greatest(GardenFlower.heart_count + step, 0))
    )


async def heart_count(db: AsyncSession, flower_id: UUID) -> int:
    query = select(GardenFlower.heart_count).where(GardenFlower.id == flower_id)
    return await db.scalar(query) or 0


def _visible_replies() -> Any:
    return (
        select(func.count())
        .where(GardenReply.flower_id == GardenFlower.id, GardenReply.status == VISIBLE)
        .correlate(GardenFlower)
        .scalar_subquery()
    )


async def my_flowers(
    db: AsyncSession, author_id: UUID, page: PageQuery
) -> Page[tuple[GardenFlower, int]]:
    query = (
        select(GardenFlower, _visible_replies())
        .where(GardenFlower.author_id == author_id, GardenFlower.status != DELETED)
        .order_by(GardenFlower.created_at.desc(), GardenFlower.id)
    )
    return await _page(db, query, page)


# ---- lời đáp ----


async def add_reply(db: AsyncSession, reply: GardenReply) -> bool:
    """False khi người này đã đáp bông hoa (kể cả do request đến cùng lúc)."""
    added = await db.scalar(
        insert(GardenReply)
        .values(
            id=reply.id,
            flower_id=reply.flower_id,
            author_id=reply.author_id,
            content=reply.content,
            status=VISIBLE,
            created_at=reply.created_at,
        )
        .on_conflict_do_nothing()
        .returning(GardenReply.id)
    )
    return added is not None


async def received(
    db: AsyncSession, user_id: UUID, page: PageQuery
) -> Page[tuple[GardenReply, str]]:
    """Lời đáp cho hoa của mình còn đang hiện, trừ lời mình đã báo cáo."""
    query = (
        select(GardenReply, GardenFlower.content)
        .join(GardenFlower, GardenFlower.id == GardenReply.flower_id)
        .where(
            GardenFlower.author_id == user_id,
            GardenFlower.status != DELETED,
            GardenReply.status == VISIBLE,
            ~_reported_by(user_id, REPLY, GardenReply.id),
        )
        .order_by(GardenReply.created_at.desc(), GardenReply.id)
    )
    return await _page(db, query, page)


async def sent(db: AsyncSession, user_id: UUID, page: PageQuery) -> Page[tuple[GardenReply, str]]:
    """Lời mình đã gửi, kể cả lời bị ẩn (D12). Hoa đã bị tác giả xóa thì không hiện nữa."""
    query = (
        select(GardenReply, GardenFlower.content)
        .join(GardenFlower, GardenFlower.id == GardenReply.flower_id)
        .where(GardenReply.author_id == user_id, GardenFlower.status != DELETED)
        .order_by(GardenReply.created_at.desc(), GardenReply.id)
    )
    return await _page(db, query, page)


async def reply_to_me(db: AsyncSession, reply_id: UUID, user_id: UUID) -> GardenReply | None:
    """Lời đáp chỉ tác giả bông hoa thấy, nên chỉ người đó báo cáo được."""
    query = (
        select(GardenReply)
        .join(GardenFlower, GardenFlower.id == GardenReply.flower_id)
        .where(
            GardenReply.id == reply_id,
            GardenReply.status == VISIBLE,
            GardenFlower.author_id == user_id,
            GardenFlower.status != DELETED,
        )
        .with_for_update(of=GardenReply)
    )
    return await fetch_one(db, query.execution_options(populate_existing=True))


# ---- báo cáo ----


async def find_report(
    db: AsyncSession, target_type: str, target_id: UUID, reporter_id: UUID
) -> GardenReport | None:
    query = select(GardenReport).where(
        GardenReport.target_type == target_type,
        GardenReport.target_id == target_id,
        GardenReport.reporter_id == reporter_id,
    )
    return await fetch_one(db, query)


async def add_report(db: AsyncSession, report: GardenReport) -> bool:
    added = await db.scalar(
        insert(GardenReport)
        .values(
            id=report.id,
            target_type=report.target_type,
            target_id=report.target_id,
            target_author_id=report.target_author_id,
            reporter_id=report.reporter_id,
            reason=report.reason,
            created_at=report.created_at,
        )
        .on_conflict_do_nothing()
        .returning(GardenReport.id)
    )
    return added is not None


async def reporters_of(db: AsyncSession, target_type: str, target_id: UUID) -> int:
    query = select(func.count(func.distinct(GardenReport.reporter_id))).where(
        GardenReport.target_type == target_type, GardenReport.target_id == target_id
    )
    return await db.scalar(query) or 0


async def reports_since(
    db: AsyncSession, reporter_id: UUID, since: datetime, *, target_author_id: UUID | None = None
) -> int:
    conditions = [GardenReport.reporter_id == reporter_id, GardenReport.created_at >= since]
    if target_author_id is not None:
        conditions.append(GardenReport.target_author_id == target_author_id)
    return await db.scalar(select(func.count()).where(*conditions)) or 0


async def blocked_until(db: AsyncSession, user_id: UUID, now: datetime) -> datetime | None:
    query = select(func.max(ReportRestriction.blocked_until)).where(
        ReportRestriction.user_id == user_id, ReportRestriction.blocked_until > now
    )
    found: datetime | None = await db.scalar(query)
    return found


async def add_restriction(db: AsyncSession, restriction: ReportRestriction) -> None:
    db.add(restriction)
    await db.flush()


async def hide(db: AsyncSession, target: GardenFlower | GardenReply) -> None:
    target.status = AUTO_HIDDEN
    target.report_count += 1
    await db.flush()


async def count_report(db: AsyncSession, target: GardenFlower | GardenReply) -> None:
    target.report_count += 1
    await db.flush()


# ---- xóa dữ liệu người nghỉ việc ----


async def wipe(db: AsyncSession, user_id: UUID) -> None:
    """Xóa mọi dấu vết của người này; tim họ từng thả được trừ khỏi hoa của người khác."""
    hearted = list(
        await db.scalars(select(GardenHeart.flower_id).where(GardenHeart.user_id == user_id))
    )
    await db.execute(delete(GardenHeart).where(GardenHeart.user_id == user_id))
    await db.execute(
        delete(GardenReport).where(
            (GardenReport.reporter_id == user_id) | (GardenReport.target_author_id == user_id)
        )
    )
    await db.execute(delete(GardenReply).where(GardenReply.author_id == user_id))
    await db.execute(delete(GardenFlower).where(GardenFlower.author_id == user_id))
    await db.execute(delete(ReportRestriction).where(ReportRestriction.user_id == user_id))
    if hearted:
        recount = (
            select(func.count())
            .where(GardenHeart.flower_id == GardenFlower.id)
            .correlate(GardenFlower)
            .scalar_subquery()
        )
        await db.execute(
            update(GardenFlower)
            .where(GardenFlower.id.in_(hearted))
            .values(heart_count=recount)
            .execution_options(synchronize_session=False)
        )


async def _page(db: AsyncSession, query: Select[Any], page: PageQuery) -> Page[Any]:
    """Như `fetch_page`, cho truy vấn trả nhiều cột."""
    total = await db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    rows: Sequence[Any] = (
        await db.execute(query.limit(page.limit).offset((page.page - 1) * page.limit))
    ).all()
    return Page([tuple(row) for row in rows], total or 0)
