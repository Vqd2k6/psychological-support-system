"""Chat AI của nhân viên: gửi tin, trả lời nền, xác nhận SOS, gửi và thu hồi phiên.

Việc gọi AI chạy ở tác vụ nền tách khỏi kết nối SSE: đóng tab thì câu trả lời vẫn được lưu và ca SOS
vẫn được chốt. Nếu cả tiến trình chết, `SosService.tick` chốt ca còn treo sau 30 giây.
"""

import asyncio
from collections.abc import AsyncIterator, Callable, Collection, Coroutine
from datetime import datetime, timedelta
from functools import partial
from typing import Any
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.core.crypto import Cipher
from app.core.db import SessionFactory, unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.core.logging import get_logger
from app.core.pagination import Page
from app.modules.ai.public import (
    AiBlocked,
    AiError,
    AiQuota,
    AiUnavailable,
    AnonymizedMessage,
    LLMProvider,
)
from app.modules.analytics.public import Analytics, StatEventType
from app.modules.audit.public import AuditAction, record
from app.modules.cases.clinical import open_or_find_case
from app.modules.chat import repository
from app.modules.chat.models import ChatMessage, ChatSession
from app.modules.chat.schemas import (
    ChatMessageOut,
    ChatSessionDetail,
    ChatSessionOut,
    ChatSessionQuery,
)
from app.modules.chat.shared import SharedChat, SharedSession
from app.modules.chat.subject import (
    ESCALATED,
    MESSAGES_COLUMN,
    MESSAGES_TABLE,
    PENDING,
    PRIVATE,
    SUBMITTED,
    SUMMARY_COLUMN,
    SUMMARY_TABLE,
    decrypt_message,
    decrypt_summary,
    shared_messages,
)
from app.modules.configuration.public import max_chat_turns, working_hours
from app.modules.identity.public import Accounts
from app.modules.notifications.public import (
    NotificationChannel,
    NotificationPriority,
    add_notification,
    delete_unread,
)
from app.modules.safety.public import (
    Channel,
    Resolution,
    SosNotRoutable,
    SosService,
    SosSource,
    build_block,
    hotline_briefs,
    scan,
)

log = get_logger(__name__)

Event = tuple[str, dict[str, Any]]
Job = Callable[[], Coroutine[Any, Any, None]]

DEFAULT_TITLE = "Cuộc trò chuyện mới"
# Khóa "AI đang trả lời" tự hết hạn để API chết giữa chừng không khóa phiên mãi.
REPLY_LOCK = timedelta(seconds=90)
REPLY_DEADLINE = 80.0
SUMMARY_DEADLINE = 60.0
_SENT = (SUBMITTED, ESCALATED)

_UNAVAILABLE = "Mình chưa trả lời được lúc này. Bạn thử gửi lại sau một chút nhé."
_BLOCKED = (
    "Mình không trả lời được nội dung này. "
    "Nếu bạn cần được hỗ trợ ngay, hãy liên hệ các số bên dưới nhé."
)


def _replying(session: ChatSession, now: datetime) -> bool:
    return session.reply_expires_at is not None and session.reply_expires_at > now


def _busy(session: ChatSession, now: datetime) -> bool:
    return session.visibility == PENDING or _replying(session, now)


def _route(case_id: UUID, session_id: UUID) -> str:
    return f"/psychologist/cases/{case_id}/chat-sessions/{session_id}"


async def _drain(queue: "asyncio.Queue[Event | None]") -> AsyncIterator[Event]:
    while (item := await queue.get()) is not None:
        yield item


class ChatService:
    def __init__(
        self,
        *,
        session_factory: SessionFactory,
        accounts: Accounts,
        sos: SosService,
        analytics: Analytics,
        ai: LLMProvider,
        quota: AiQuota,
        cipher: Cipher,
        clock: Clock,
    ) -> None:
        self._quota = quota
        self._factory = session_factory
        self._accounts = accounts
        self._sos = sos
        self._analytics = analytics
        self._ai = ai
        self._cipher = cipher
        self._clock = clock
        self._tasks: set[asyncio.Task[None]] = set()

    # ---- tác vụ nền ----

    def _spawn(self, work: Coroutine[Any, Any, None]) -> None:
        task = asyncio.create_task(work)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def idle(self) -> None:
        """Chờ các tác vụ nền đang chạy xong (test và tắt máy)."""
        while self._tasks:
            await asyncio.gather(*self._tasks, return_exceptions=True)

    async def aclose(self) -> None:
        for task in list(self._tasks):
            task.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)

    # ---- phiên ----

    async def create_session(self, db: AsyncSession, employee_id: UUID) -> ChatSessionOut:
        session = ChatSession(id=uuid4(), employee_id=employee_id, title=DEFAULT_TITLE)
        db.add(session)
        await db.flush()
        await db.refresh(session)
        return ChatSessionOut.model_validate(session)

    async def list_sessions(
        self, db: AsyncSession, employee_id: UUID, query: ChatSessionQuery
    ) -> Page[ChatSessionOut]:
        page = await repository.list_sessions(db, employee_id, query.visibility, query)
        return Page([ChatSessionOut.model_validate(s) for s in page.items], page.total)

    async def get_session(
        self, db: AsyncSession, employee_id: UUID, session_id: UUID
    ) -> ChatSessionDetail:
        session = await self._owned(db, employee_id, session_id)
        messages = [
            ChatMessageOut(
                id=m.id,
                sender="EMPLOYEE" if m.sender == repository.EMPLOYEE else "AI",
                content=decrypt_message(self._cipher, m),
                triggered_sos=m.triggered_sos,
                created_at=m.created_at,
            )
            for m in await repository.messages_of(db, session.id)
        ]
        base = ChatSessionOut.model_validate(session)
        return ChatSessionDetail(
            **base.model_dump(),
            is_replying=_busy(session, self._clock.now()),
            max_turns=await max_chat_turns(db),
            messages=messages,
        )

    async def rename(
        self, db: AsyncSession, employee_id: UUID, session_id: UUID, title: str
    ) -> ChatSessionOut:
        async with unit_of_work(db):
            session = await self._owned(db, employee_id, session_id, lock=True)
            if session.visibility != PRIVATE:
                raise AppError(ErrorCode.CHAT_005)
            session.title = title
            await db.flush()
            await db.refresh(session)
            return ChatSessionOut.model_validate(session)

    async def purge(
        self, db: AsyncSession, employee_id: UUID | None, case_ids: Collection[UUID]
    ) -> None:
        """Xóa cứng khi hết hạn lưu trữ hoặc theo yêu cầu xóa sớm; `employee_id` là mọi phiên,
        kể cả riêng tư."""
        await repository.delete_owned_by(db, employee_id, case_ids)

    async def delete(self, db: AsyncSession, employee_id: UUID, session_id: UUID) -> None:
        """Xóa cứng. Thống kê ẩn danh đã ghi không bị đụng tới."""
        async with unit_of_work(db):
            session = await self._owned(db, employee_id, session_id, lock=True)
            if session.visibility != PRIVATE:
                raise AppError(ErrorCode.CHAT_003)
            if _replying(session, self._clock.now()):
                raise AppError(ErrorCode.CHAT_006)
            await repository.delete_session(db, session)

    async def _owned(
        self, db: AsyncSession, employee_id: UUID, session_id: UUID, *, lock: bool = False
    ) -> ChatSession:
        # Không tồn tại và của người khác trả cùng một lỗi.
        session = await repository.get_owned(db, employee_id, session_id, lock=lock)
        if session is None:
            raise AppError(ErrorCode.COMMON_403)
        return session

    # ---- gửi tin ----

    async def send_message(
        self, db: AsyncSession, employee_id: UUID, session_id: UUID, key: str, content: str
    ) -> AsyncIterator[Event]:
        """Kiểm tra và lưu tin trong một transaction ngắn, rồi trả luồng sự kiện của tác vụ nền."""
        queue: asyncio.Queue[Event | None] = asyncio.Queue()
        async with unit_of_work(db):
            job = await self._prepare(db, employee_id, session_id, key, content, queue)
        if job is not None:
            self._spawn(job())
        return _drain(queue)

    async def _prepare(
        self,
        db: AsyncSession,
        employee_id: UUID,
        session_id: UUID,
        key: str,
        content: str,
        queue: "asyncio.Queue[Event | None]",
    ) -> Job | None:
        session = await self._owned(db, employee_id, session_id, lock=True)
        now = self._clock.now()
        existing = await repository.message_by_key(db, session.id, key)
        if existing is not None:
            return await self._retry(db, session, existing, content, now, queue)
        if session.visibility == SUBMITTED:
            raise AppError(ErrorCode.CHAT_005)
        if _busy(session, now):
            raise AppError(ErrorCode.CHAT_006)
        employee = await self._accounts.find(db, employee_id)
        if employee is None:
            raise AppError(ErrorCode.COMMON_403)
        # Lọc Nhóm 1 chạy trước giới hạn lượt (D42).
        triggered = (await scan(db, content, Channel.AI_CHAT)).matched
        if not triggered:
            await self._quota.charge(employee_id)
        if not triggered and session.message_count >= await max_chat_turns(db):
            raise AppError(ErrorCode.CHAT_002)
        message = ChatMessage(
            id=uuid4(),
            session_id=session.id,
            sender=repository.EMPLOYEE,
            client_key=key,
            triggered_sos=triggered,
        )
        message.content_encrypted = self._cipher.encrypt(
            content, table=MESSAGES_TABLE, column=MESSAGES_COLUMN, record_id=message.id
        )
        repository.add_message(db, message)
        session.message_count += 1
        if session.message_count == 1:
            await self._analytics.record_for_employee(
                db,
                StatEventType.AI_SESSION,
                employee_id=employee.id,
                department_id=employee.department_id,
            )
        if not triggered:
            session.reply_expires_at = now + REPLY_LOCK
            await db.flush()
            return partial(self._reply, session.id, message.id, queue)
        return await self._start_sos(db, session, employee.id, queue, now)

    async def _start_sos(
        self,
        db: AsyncSession,
        session: ChatSession,
        employee_id: UUID,
        queue: "asyncio.Queue[Event | None]",
        now: datetime,
    ) -> Job | None:
        block = await build_block(db, now)
        queue.put_nowait(("sos_triggered", {"sessionId": str(session.id), **_dump(block)}))
        try:
            opened = await self._sos.open(
                db, source=SosSource.CHAT, subject_id=session.id, employee_id=employee_id
            )
        except SosNotRoutable:
            # Chưa có Tâm lý viên nhận ca: vẫn hiện đường dây nóng, Quản trị cần phân công.
            log.error("sos_not_routable", extra={"source": "CHAT"})
            queue.put_nowait(_result(session.id, PRIVATE))
            queue.put_nowait(None)
            return None
        if not opened.created:
            # Phiên này đã có ca đang chạy; không gửi thêm thư (docs/08 mục 4.2).
            queue.put_nowait(_result(session.id, ESCALATED))
            queue.put_nowait(None)
            return None
        session.visibility = PENDING
        await db.flush()
        return partial(self._confirm, session.id, opened.escalation_id, queue)

    async def _retry(
        self,
        db: AsyncSession,
        session: ChatSession,
        existing: ChatMessage,
        content: str,
        now: datetime,
        queue: "asyncio.Queue[Event | None]",
    ) -> Job | None:
        """Gửi lại cùng Idempotency-Key: phát lại câu trả lời đã có, hoặc sinh lại nếu chưa có."""
        if decrypt_message(self._cipher, existing) != content:
            detail = Detail(
                "Idempotency-Key này đã dùng cho một nội dung khác.",
                field="Idempotency-Key",
                code="KEY_REUSED",
            )
            raise AppError(ErrorCode.COMMON_409, [detail])
        if existing.triggered_sos:
            if session.visibility == PENDING:
                raise AppError(ErrorCode.CHAT_006)
            block = await build_block(db, now)
            queue.put_nowait(("sos_triggered", {"sessionId": str(session.id), **_dump(block)}))
            queue.put_nowait(
                _result(session.id, PRIVATE if session.visibility == PRIVATE else ESCALATED)
            )
            queue.put_nowait(None)
            return None
        reply = await repository.message_after(db, existing)
        if reply is not None and reply.sender == repository.AI:
            queue.put_nowait(("message_delta", {"delta": decrypt_message(self._cipher, reply)}))
            done = {
                "messageId": str(reply.id),
                "messageCount": await repository.turns_through(db, existing),
            }
            queue.put_nowait(("message_done", done))
            queue.put_nowait(None)
            return None
        if session.visibility == SUBMITTED:
            raise AppError(ErrorCode.CHAT_005)
        if _busy(session, now):
            raise AppError(ErrorCode.CHAT_006)
        if reply is not None:
            # Đã nhắn tiếp sau tin này nên không sinh lại câu trả lời ở giữa cuộc trò chuyện.
            raise AppError(ErrorCode.COMMON_409)
        session.reply_expires_at = now + REPLY_LOCK
        await db.flush()
        return partial(self._reply, session.id, existing.id, queue)

    # ---- việc nền: trả lời ----

    async def _reply(
        self, session_id: UUID, message_id: UUID, queue: "asyncio.Queue[Event | None]"
    ) -> None:
        try:
            async with self._factory() as db:
                history = await self._history(db, session_id, through=message_id)
            chunks: list[str] = []
            try:
                async with asyncio.timeout(REPLY_DEADLINE):
                    async for delta in self._ai.stream_reply(history):
                        chunks.append(delta)
                        queue.put_nowait(("message_delta", {"delta": delta}))
                text = "".join(chunks).strip()
                if not text:
                    raise AiUnavailable("empty reply")
            except (AiError, TimeoutError) as exc:
                await self._reply_failed(session_id, queue, exc)
                return
            async with self._factory() as db, unit_of_work(db):
                session = await repository.get_session(db, session_id, lock=True)
                if session is None:
                    return
                reply = ChatMessage(id=uuid4(), session_id=session_id, sender=repository.AI)
                reply.content_encrypted = self._cipher.encrypt(
                    text, table=MESSAGES_TABLE, column=MESSAGES_COLUMN, record_id=reply.id
                )
                repository.add_message(db, reply)
                session.reply_expires_at = None
                count = session.message_count
            queue.put_nowait(("message_done", {"messageId": str(reply.id), "messageCount": count}))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            log.error("chat_reply_crashed", extra={"error_type": type(exc).__name__})
            await self._reply_failed(session_id, queue, AiUnavailable("crashed"))
        finally:
            queue.put_nowait(None)

    async def _reply_failed(
        self, session_id: UUID, queue: "asyncio.Queue[Event | None]", error: Exception
    ) -> None:
        log.warning("chat_reply_failed", extra={"error_type": type(error).__name__})
        blocked = isinstance(error, AiBlocked)
        hotlines: list[dict[str, Any]] = []
        try:
            async with self._factory() as db:
                async with unit_of_work(db):
                    await repository.clear_reply_lock(db, session_id)
                hotlines = [_dump(h) for h in await hotline_briefs(db)]
        except Exception as exc:
            log.error("chat_unlock_failed", extra={"error_type": type(exc).__name__})
        payload = {
            "code": "AI_BLOCKED" if blocked else "AI_UNAVAILABLE",
            "message": _BLOCKED if blocked else _UNAVAILABLE,
            "hotlines": hotlines,
        }
        queue.put_nowait(("reply_failed", payload))

    # ---- việc nền: xác nhận SOS ----

    async def _confirm(
        self, session_id: UUID, escalation_id: UUID, queue: "asyncio.Queue[Event | None]"
    ) -> None:
        try:
            async with self._factory() as db:
                history = await self._history(db, session_id)
            resolution = await self._sos.confirm(self._factory, self._ai, escalation_id, history)
            async with self._factory() as db:
                session = await repository.get_session(db, session_id)
                state = session.visibility if session is not None else PRIVATE
            queue.put_nowait(_result(session_id, state))
            if resolution is Resolution.ESCALATED:
                self._spawn(self.summarize(session_id))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            # Ca vẫn ở PENDING_AI_CONFIRM; tác vụ quét mỗi phút sẽ chốt sau 30 giây.
            log.error("sos_confirm_crashed", extra={"error_type": type(exc).__name__})
        finally:
            queue.put_nowait(None)

    async def _history(
        self, db: AsyncSession, session_id: UUID, *, through: UUID | None = None
    ) -> list[AnonymizedMessage]:
        history: list[AnonymizedMessage] = []
        for message in await repository.messages_of(db, session_id):
            text = decrypt_message(self._cipher, message)
            if message.sender == repository.EMPLOYEE:
                history.append(AnonymizedMessage("user", text))
            else:
                history.append(AnonymizedMessage("model", text))
            if message.id == through:
                break
        return history

    # ---- gửi và thu hồi ----

    async def submit(self, db: AsyncSession, employee_id: UUID, session_id: UUID) -> ChatSessionOut:
        newly = False
        async with unit_of_work(db):
            session = await self._owned(db, employee_id, session_id, lock=True)
            if session.visibility in _SENT:
                return ChatSessionOut.model_validate(session)
            now = self._clock.now()
            if _busy(session, now):
                raise AppError(ErrorCode.CHAT_006)
            employee = await self._accounts.find(db, employee_id)
            if session.message_count == 0 or employee is None:
                detail = Detail("Phiên chưa có nội dung để gửi.", code="EMPTY_SESSION")
                raise AppError(ErrorCode.COMMON_422, [detail])
            if employee.primary_psychologist_id is None:
                detail = Detail("Bạn chưa có Tâm lý viên phụ trách.", code="NO_PSYCHOLOGIST")
                raise AppError(ErrorCode.COMMON_422, [detail])
            hours = await working_hours(db)
            case_id = await open_or_find_case(
                db,
                employee_id=employee.id,
                psychologist_id=employee.primary_psychologist_id,
                year=now.astimezone(ZoneInfo(hours.timezone)).year,
            )
            session.visibility, session.submitted_at, session.case_id = SUBMITTED, now, case_id
            record(db, AuditAction.CHAT_SUBMITTED, actor_id=employee.id, case_id=case_id)
            await self._analytics.record_for_employee(
                db,
                StatEventType.CHAT_SUBMITTED,
                employee_id=employee.id,
                department_id=employee.department_id,
                case_id=case_id,
            )
            add_notification(
                db,
                recipient_id=employee.primary_psychologist_id,
                neutral_title="Có nội dung mới được gửi vào hồ sơ của bạn",
                target_route=_route(case_id, session.id),
                priority=NotificationPriority.NORMAL,
                channel=NotificationChannel.EMAIL_DIGEST,
            )
            await db.flush()
            await db.refresh(session)
            result = ChatSessionOut.model_validate(session)
            newly = True
        if newly:
            self._spawn(self.summarize(session_id))
        return result

    async def retract(
        self, db: AsyncSession, employee_id: UUID, session_id: UUID
    ) -> ChatSessionOut:
        async with unit_of_work(db):
            session = await self._owned(db, employee_id, session_id, lock=True)
            if session.visibility == PRIVATE:
                return ChatSessionOut.model_validate(session)
            if session.visibility != SUBMITTED or session.reviewed_at is not None:
                raise AppError(ErrorCode.CHAT_004)
            if _busy(session, self._clock.now()):
                raise AppError(ErrorCode.CHAT_006)
            case_id = session.case_id
            if case_id is not None:
                await delete_unread(db, _route(case_id, session.id))
                record(db, AuditAction.CHAT_RETRACTED, actor_id=employee_id, case_id=case_id)
            await self._analytics.retract_submitted(
                db, self._analytics.hasher.employee(employee_id)
            )
            # Hồ sơ rỗng sau khi thu hồi vẫn giữ nguyên ở PENDING_REVIEW.
            session.visibility = PRIVATE
            session.submitted_at = None
            session.case_id = None
            session.ai_signal_summary_encrypted = None
            await db.flush()
            await db.refresh(session)
            return ChatSessionOut.model_validate(session)

    # ---- phần dành cho cổng Tâm lý viên; người gọi đã kiểm quyền trên hồ sơ ----

    async def shared_with_cases(
        self, db: AsyncSession, case_ids: Collection[UUID]
    ) -> list[SharedSession]:
        return [
            SharedSession(s.id, s.case_id, s.title, s.submitted_at, s.reviewed_at)
            for s in await repository.of_cases(db, case_ids)
            if s.case_id is not None
        ]

    async def shared_content(
        self, db: AsyncSession, case_id: UUID, session_id: UUID
    ) -> SharedChat | None:
        """None khi phiên không thuộc hồ sơ, gồm cả phiên đã thu hồi."""
        session = await repository.get_session(db, session_id)
        if session is None or session.case_id != case_id:
            return None
        messages = await shared_messages(db, self._cipher, session.id)
        return SharedChat(messages, decrypt_summary(self._cipher, session))

    async def mark_reviewed(
        self, db: AsyncSession, case_id: UUID, session_id: UUID
    ) -> datetime | None:
        """Ghi lần đọc đầu; từ đó nhân viên không thu hồi được. None khi không thuộc hồ sơ."""
        session = await repository.get_session(db, session_id, lock=True)
        if session is None or session.case_id != case_id:
            return None
        if session.reviewed_at is None:
            session.reviewed_at = self._clock.now()
            await db.flush()
        return session.reviewed_at

    # ---- tóm tắt tín hiệu ----

    async def summarize(self, session_id: UUID) -> None:
        """Sinh tóm tắt cho phiên đã gửi. AI lỗi thì bỏ qua; `summarize_pending` thử lại sau."""
        try:
            async with self._factory() as db:
                session = await repository.get_session(db, session_id)
                if (
                    session is None
                    or session.visibility not in _SENT
                    or session.ai_signal_summary_encrypted is not None
                ):
                    return
                history = await self._history(db, session_id)
            async with asyncio.timeout(SUMMARY_DEADLINE):
                text = (await self._ai.summarize(history)).render()
            async with self._factory() as db, unit_of_work(db):
                session = await repository.get_session(db, session_id, lock=True)
                # Phiên có thể đã được thu hồi trong lúc AI đang tóm tắt.
                if (
                    session is None
                    or session.visibility not in _SENT
                    or session.ai_signal_summary_encrypted is not None
                ):
                    return
                session.ai_signal_summary_encrypted = self._cipher.encrypt(
                    text, table=SUMMARY_TABLE, column=SUMMARY_COLUMN, record_id=session.id
                )
        except asyncio.CancelledError:
            raise
        except (AiError, TimeoutError) as exc:
            log.warning("chat_summary_failed", extra={"error_type": type(exc).__name__})
        except Exception as exc:
            log.error("chat_summary_crashed", extra={"error_type": type(exc).__name__})

    async def summarize_pending(self, limit: int = 20) -> int:
        async with self._factory() as db:
            ids = await repository.unsummarized(db, limit)
        for session_id in ids:
            await self.summarize(session_id)
        return len(ids)


def _dump(model: Any) -> dict[str, Any]:
    dumped: dict[str, Any] = model.model_dump(by_alias=True, mode="json")
    return dumped


def _result(session_id: UUID, state: str) -> Event:
    shown = ESCALATED if state == ESCALATED else PRIVATE
    return (
        "sos_confirmation_result",
        {"sessionId": str(session_id), "state": shown, "retractable": False},
    )
