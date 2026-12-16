"""Truy vấn của Khu vườn bí mật. `author_id`, `picked_by` và `reporter_id` chỉ dùng để lọc."""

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


def _blooming() -> list[Any]:
    """Hoa còn nở trên rạn: đang hiện, chưa ai hái, tác giả còn làm việc."""
    return [
        GardenFlower.status == VISIBLE,
        GardenFlower.picked_at.is_(None),
        GardenFlower.author_id.in_(active_user_ids()),
    ]


def _pickable(viewer_id: UUID) -> list[Any]:
    """Hoa người xem được hái: còn nở, của người khác, chưa bị mình báo cáo."""
    return [
        *_blooming(),
        GardenFlower.author_id != viewer_id,
        ~_reported_by(viewer_id, FLOWER, GardenFlower.id),
    ]


def _picked_by(viewer_id: UUID) -> list[Any]:
    """Hoa người xem đã hái. Chỉ người hái đọc được lời nhắn nên chỉ họ tương tác (D51)."""
    return [
        GardenFlower.status == VISIBLE,
        GardenFlower.picked_by == viewer_id,
        GardenFlower.author_id.in_(active_user_ids()),
    ]


async def blooming_count(db: AsyncSession) -> int:
    return await db.scalar(select(func.count()).where(*_blooming())) or 0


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


async def reef(
    db: AsyncSession, viewer_id: UUID, *, others: int, mine: int
) -> tuple[Sequence[GardenFlower], Sequence[GardenFlower]]:
    """Hoa người xem hái được (chờ lâu nhất trước, để bông nào cũng tới lượt) và hoa của mình."""
    pickable = (
        select(GardenFlower)
        .where(*_pickable(viewer_id))
        .order_by(GardenFlower.created_at, GardenFlower.id)
        .limit(others)
    )
    own = (
        select(GardenFlower)
        .where(
            GardenFlower.author_id == viewer_id,
            GardenFlower.status == VISIBLE,
            GardenFlower.picked_at.is_(None),
        )
        .order_by(GardenFlower.created_at.desc(), GardenFlower.id)
        .limit(mine)
    )
    return (await db.scalars(pickable)).all(), (await db.scalars(own)).all()


async def claim(db: AsyncSession, flower_id: UUID, viewer_id: UUID, now: datetime) -> bool:
    """Hái một bông còn nở. Một câu lệnh: hai người cùng chạm thì chỉ một người được."""
    claimed = await db.scalar(
        update(GardenFlower)
        .where(GardenFlower.id == flower_id, *_pickable(viewer_id))
        .values(picked_by=viewer_id, picked_at=now)
        .returning(GardenFlower.id)
        .execution_options(synchronize_session=False)
    )
    return claimed is not None


async def picks_since(db: AsyncSession, viewer_id: UUID, since: datetime) -> int:
    query = select(func.count()).where(
        GardenFlower.picked_by == viewer_id, GardenFlower.picked_at >= since
    )
    return await db.scalar(query) or 0


async def picked_flower(
    db: AsyncSession, flower_id: UUID, viewer_id: UUID, *, lock: bool = False
) -> GardenFlower | None:
    query = select(GardenFlower).where(GardenFlower.id == flower_id, *_picked_by(viewer_id))
    if lock:
        query = query.with_for_update(of=GardenFlower)
    return await fetch_one(db, query.execution_options(populate_existing=True))


async def my_picks(
    db: AsyncSession, viewer_id: UUID, page: PageQuery
) -> Page[tuple[GardenFlower, bool, bool]]:
    """Giỏ hoa: bông mình đã hái, mới nhất trước, kèm mình đã thả tim hay gửi lời đáp chưa."""
    liked = exists().where(
        GardenHeart.flower_id == GardenFlower.id, GardenHeart.user_id == viewer_id
    )
    replied = exists().where(
        GardenReply.flower_id == GardenFlower.id, GardenReply.author_id == viewer_id
    )
    query = (
        select(GardenFlower, liked.correlate(GardenFlower), replied.correlate(GardenFlower))
        .where(*_picked_by(viewer_id))
        .order_by(GardenFlower.picked_at.desc(), GardenFlower.id)
    )
    return await _page(db, query, page)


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
    # Bông họ đã hái vẫn là đã hái, chỉ không còn biết ai hái.
    await db.execute(
        update(GardenFlower)
        .where(GardenFlower.picked_by == user_id)
        .values(picked_by=None)
        .execution_options(synchronize_session=False)
    )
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
