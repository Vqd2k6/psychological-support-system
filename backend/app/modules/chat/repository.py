from collections.abc import Collection, Sequence
from uuid import UUID

from sqlalchemy import ColumnElement, and_, delete, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.core.pagination import Page, PageQuery, fetch_page
from app.modules.chat.models import ChatMessage, ChatSession

EMPLOYEE = "EMPLOYEE"
AI = "AI"


def _later_than(message: ChatMessage) -> ColumnElement[bool]:
    """Sau `message` theo thứ tự (thời điểm, id) mà `messages_of` dùng."""
    return or_(
        ChatMessage.created_at > message.created_at,
        and_(ChatMessage.created_at == message.created_at, ChatMessage.id > message.id),
    )


async def get_owned(
    db: AsyncSession, employee_id: UUID, session_id: UUID, *, lock: bool
) -> ChatSession | None:
    query = select(ChatSession).where(
        ChatSession.id == session_id, ChatSession.employee_id == employee_id
    )
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return await fetch_one(db, query)


async def get_session(
    db: AsyncSession, session_id: UUID, *, lock: bool = False
) -> ChatSession | None:
    query = select(ChatSession).where(ChatSession.id == session_id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return await fetch_one(db, query)


async def of_cases(db: AsyncSession, case_ids: Collection[UUID]) -> Sequence[ChatSession]:
    """Phiên đang nằm trong các hồ sơ: đã gửi, hoặc đã gắn ca SOS. Thu hồi thì rời hồ sơ."""
    query = select(ChatSession).where(ChatSession.case_id.in_(case_ids))
    return (await db.scalars(query)).all()


async def list_sessions(
    db: AsyncSession, employee_id: UUID, visibility: str | None, page: PageQuery
) -> Page[ChatSession]:
    query = (
        select(ChatSession)
        .where(ChatSession.employee_id == employee_id)
        .order_by(ChatSession.updated_at.desc(), ChatSession.id)
    )
    if visibility is not None:
        query = query.where(ChatSession.visibility == visibility)
    return await fetch_page(db, query, page)


async def messages_of(db: AsyncSession, session_id: UUID) -> Sequence[ChatMessage]:
    query = (
        select(ChatMessage)
        .where(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at, ChatMessage.id)
    )
    return (await db.scalars(query)).all()


async def message_by_key(db: AsyncSession, session_id: UUID, key: str) -> ChatMessage | None:
    query = select(ChatMessage).where(
        ChatMessage.session_id == session_id, ChatMessage.client_key == key
    )
    return await fetch_one(db, query)


async def message_after(db: AsyncSession, message: ChatMessage) -> ChatMessage | None:
    """Tin ngay sau `message` trong phiên, nếu có."""
    query = (
        select(ChatMessage)
        .where(
            ChatMessage.session_id == message.session_id,
            _later_than(message),
        )
        .order_by(ChatMessage.created_at, ChatMessage.id)
        .limit(1)
    )
    return await fetch_one(db, query)


async def turns_through(db: AsyncSession, message: ChatMessage) -> int:
    count = await db.scalar(
        select(func.count()).where(
            ChatMessage.session_id == message.session_id,
            ChatMessage.sender == EMPLOYEE,
            ~_later_than(message),
        )
    )
    return count or 0


def add_message(db: AsyncSession, message: ChatMessage) -> None:
    db.add(message)


async def clear_reply_lock(db: AsyncSession, session_id: UUID) -> None:
    await db.execute(
        update(ChatSession).where(ChatSession.id == session_id).values(reply_expires_at=None)
    )


async def unflag_latest_trigger(db: AsyncSession, session_id: UUID) -> None:
    """`LOW_RISK`: tin vừa khớp không còn mang dấu vết đã từng kích hoạt SOS (D43)."""
    latest = (
        select(ChatMessage.id)
        .where(ChatMessage.session_id == session_id, ChatMessage.triggered_sos.is_(True))
        .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
        .limit(1)
        .scalar_subquery()
    )
    await db.execute(
        update(ChatMessage).where(ChatMessage.id == latest).values(triggered_sos=False)
    )


async def delete_session(db: AsyncSession, session: ChatSession) -> None:
    await db.execute(delete(ChatSession).where(ChatSession.id == session.id))


async def unsummarized(db: AsyncSession, limit: int) -> list[UUID]:
    """Phiên đã gửi Tâm lý viên mà chưa có tóm tắt (AI lỗi lần trước hoặc tác vụ nền mất)."""
    query = (
        select(ChatSession.id)
        .where(
            ChatSession.visibility.in_(("SUBMITTED", "SOS_ESCALATED")),
            ChatSession.ai_signal_summary_encrypted.is_(None),
            ChatSession.message_count > 0,
        )
        .order_by(ChatSession.updated_at)
        .limit(limit)
    )
    return list(await db.scalars(query))


async def delete_owned_by(
    db: AsyncSession, employee_id: UUID | None, case_ids: Collection[UUID]
) -> None:
    """Xóa phiên (và tin nhắn) của các hồ sơ; có `employee_id` thì xóa cả phiên của người đó."""
    wanted: ColumnElement[bool] = ChatSession.case_id.in_(case_ids)
    if employee_id is not None:
        wanted = or_(wanted, ChatSession.employee_id == employee_id)
    await db.execute(delete(ChatSession).where(wanted))
