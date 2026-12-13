"""Phiên chat là một nguồn của ca SOS (`SosSubject`)."""

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.crypto import Cipher
from app.modules.chat import repository
from app.modules.chat.models import ChatMessage, ChatSession
from app.modules.safety.public import SosContent, SosMessage, SosRef

MESSAGES_TABLE = "ai_chat_messages"
MESSAGES_COLUMN = "content_encrypted"
SUMMARY_TABLE = "ai_chat_sessions"
SUMMARY_COLUMN = "ai_signal_summary_encrypted"

PRIVATE = "PRIVATE"
SUBMITTED = "SUBMITTED"
PENDING = "SOS_PENDING_CONFIRM"
ESCALATED = "SOS_ESCALATED"


def decrypt_message(cipher: Cipher, message: ChatMessage) -> str:
    return cipher.decrypt(
        message.content_encrypted,
        table=MESSAGES_TABLE,
        column=MESSAGES_COLUMN,
        record_id=message.id,
    )


def decrypt_summary(cipher: Cipher, session: ChatSession) -> str | None:
    if session.ai_signal_summary_encrypted is None:
        return None
    return cipher.decrypt(
        session.ai_signal_summary_encrypted,
        table=SUMMARY_TABLE,
        column=SUMMARY_COLUMN,
        record_id=session.id,
    )


async def shared_messages(db: AsyncSession, cipher: Cipher, session_id: UUID) -> list[SosMessage]:
    """Toàn bộ phiên đã giải mã, cho Tâm lý viên đọc."""
    return [
        SosMessage(
            id=m.id,
            sender="EMPLOYEE" if m.sender == repository.EMPLOYEE else "AI",
            content=decrypt_message(cipher, m),
            triggered_sos=m.triggered_sos,
            created_at=m.created_at,
        )
        for m in await repository.messages_of(db, session_id)
    ]


class ChatSubject:
    def __init__(self, cipher: Cipher) -> None:
        self._cipher = cipher

    async def content_for_psychologist(self, db: AsyncSession, ref: SosRef) -> SosContent:
        if ref.subject_id is None:
            return SosContent([], [], None)
        session = await repository.get_session(db, ref.subject_id)
        if session is None:
            return SosContent([], [], None)
        messages = await shared_messages(db, self._cipher, session.id)
        return SosContent(messages, [], decrypt_summary(self._cipher, session))

    async def mark_escalated(self, db: AsyncSession, ref: SosRef) -> None:
        """Ca đã chốt gửi: phiên khóa quyền thu hồi và gắn vào hồ sơ."""
        session = await self._session(db, ref.subject_id)
        if session is not None:
            session.visibility = ESCALATED
            session.case_id = ref.case_id
            session.reply_expires_at = None

    async def mark_dismissed(self, db: AsyncSession, ref: SosRef) -> None:
        """`LOW_RISK`: về như chưa có ca. Phiên từng được gửi trước đó thì giữ trạng thái cũ."""
        session = await self._session(db, ref.subject_id)
        if session is not None:
            session.visibility = ESCALATED if session.case_id is not None else PRIVATE
            session.reply_expires_at = None
            await repository.unflag_latest_trigger(db, session.id)

    @staticmethod
    async def _session(db: AsyncSession, session_id: UUID | None) -> ChatSession | None:
        if session_id is None:
            return None
        return await repository.get_session(db, session_id, lock=True)
