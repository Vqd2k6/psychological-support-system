from collections.abc import Awaitable, Callable, Collection, Mapping, Sequence
from datetime import datetime, timedelta
from enum import StrEnum
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.core.crypto import Cipher, DecryptionError
from app.core.db import after_commit, unit_of_work
from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger
from app.core.pagination import Page, PageQuery
from app.modules.notifications import repository
from app.modules.notifications.bus import wake_after_commit
from app.modules.notifications.mailer import Mailer
from app.modules.notifications.models import EmailOutbox, Notification
from app.modules.notifications.schemas import NotificationOut
from app.modules.notifications.templates import EmailTemplate, render

log = get_logger(__name__)

MAX_ATTEMPTS = 10
_MAX_BACKOFF = timedelta(hours=1)
# Email khẩn không bao giờ bỏ cuộc và thử lại dày hơn: ca chỉ dừng khi đã có người nhận (D44).
URGENT = 10
_URGENT_MAX_BACKOFF = timedelta(minutes=5)
_TABLE = "email_outbox"
_COLUMN = "payload_encrypted"


class EmailQueue:
    """Xếp email vào outbox trong transaction của người gọi."""

    def __init__(
        self, cipher: Cipher, wake_worker: Callable[[], Awaitable[None]], clock: Clock
    ) -> None:
        self._cipher = cipher
        self._wake_worker = wake_worker
        self._clock = clock

    def enqueue(
        self,
        db: AsyncSession,
        *,
        recipient_user_id: UUID,
        to: str,
        template: EmailTemplate,
        values: Mapping[str, str],
        expires_at: datetime | None = None,
        priority: int = 0,
        notification_id: UUID | None = None,
    ) -> None:
        email_id = uuid4()
        payload = self._cipher.encrypt_json(
            {"to": to, "values": dict(values)}, table=_TABLE, column=_COLUMN, record_id=email_id
        )
        email = EmailOutbox(
            id=email_id,
            notification_id=notification_id,
            recipient_user_id=recipient_user_id,
            template_code=template,
            priority=priority,
            payload_encrypted=payload,
            expires_at=expires_at,
            # Đến hạn theo cùng đồng hồ mà bộ gửi dùng để so (test chỉnh được giờ).
            next_attempt_at=self._clock.now(),
        )
        repository.add(db, email)
        # Báo worker gửi ngay; nếu lời báo bị mất thì tác vụ quét mỗi phút vẫn gửi.
        after_commit(db, self._wake_worker)

    async def cancel_pending(
        self,
        db: AsyncSession,
        user_ids: Collection[UUID],
        template: EmailTemplate | None = None,
    ) -> None:
        await repository.cancel_pending(db, user_ids, template)

    async def cancel_for_target(self, db: AsyncSession, target_route: str) -> None:
        """Hủy email chờ gửi của thông báo trỏ tới `target_route` (ví dụ ca đã có người nhận)."""
        await repository.cancel_pending_for_target(db, target_route)


async def dispatch_outbox(
    db: AsyncSession, cipher: Cipher, mailer: Mailer, clock: Clock, *, batch: int = 200
) -> int:
    """Gửi các email đến hạn, mỗi email một transaction. Trả số email đã gửi.

    Worker chết sau khi SMTP nhận thư nhưng trước khi commit thì thư sẽ được gửi lần nữa.
    Chấp nhận gửi trùng để không bao giờ mất thư.
    """
    sent = 0
    for _ in range(batch):
        async with unit_of_work(db):
            email = await repository.next_due(db, clock.now())
            if email is None:
                break
            sent += await _deliver(email, cipher, mailer, clock)
    return sent


async def _deliver(email: EmailOutbox, cipher: Cipher, mailer: Mailer, clock: Clock) -> bool:
    now = clock.now()
    if email.expires_at is not None and email.expires_at <= now:
        _close(email, "CANCELLED")
        return False
    email.attempts += 1
    try:
        payload = cipher.decrypt_json(
            email.payload_encrypted or "", table=_TABLE, column=_COLUMN, record_id=email.id
        )
        message = render(EmailTemplate(email.template_code), payload["values"])
        await mailer.send(to=payload["to"], subject=message.subject, text=message.text)
    except DecryptionError:
        log.error("email_undecryptable", extra={"outbox_id": email.id})
        _close(email, "FAILED")
        return False
    except Exception as exc:
        details = {
            "outbox_id": email.id,
            "attempts": email.attempts,
            "error_type": type(exc).__name__,
        }
        urgent = email.priority > 0
        if not urgent and email.attempts >= MAX_ATTEMPTS:
            log.error("email_failed", extra=details)
            _close(email, "FAILED")
        else:
            log.warning("email_retry", extra=details)
            exponent = min(email.attempts - 1, 12)
            backoff = min(
                timedelta(minutes=2**exponent), _URGENT_MAX_BACKOFF if urgent else _MAX_BACKOFF
            )
            email.next_attempt_at = now + backoff
        return False
    _close(email, "SENT")
    email.sent_at = clock.now()
    return True


def _close(email: EmailOutbox, status: str) -> None:
    email.status = status
    email.payload_encrypted = None


# ---- Thông báo trong ứng dụng ----


class NotificationPriority(StrEnum):
    NORMAL = "NORMAL"
    HIGH_SOS = "HIGH_SOS"
    ADMIN_NO_CONTENT = "ADMIN_NO_CONTENT"


class NotificationChannel(StrEnum):
    IN_APP = "IN_APP"
    # Hiện trong ứng dụng, đồng thời chờ gom vào email đầu ca.
    EMAIL_DIGEST = "EMAIL_DIGEST"


def add_notification(
    db: AsyncSession,
    *,
    recipient_id: UUID,
    neutral_title: str,
    target_route: str | None = None,
    priority: NotificationPriority = NotificationPriority.NORMAL,
    channel: NotificationChannel = NotificationChannel.IN_APP,
) -> UUID:
    """Ghi thông báo trong transaction của người gọi. Tiêu đề phải trung tính."""
    notification = Notification(
        id=uuid4(),
        recipient_id=recipient_id,
        channel=channel.value,
        priority=priority.value,
        neutral_title=neutral_title,
        target_route=target_route,
    )
    repository.add_notification(db, notification)
    wake_after_commit(db, recipient_id)
    return notification.id


async def delete_unread(db: AsyncSession, target_route: str) -> None:
    for recipient_id in await repository.delete_unread_by_target(db, target_route):
        wake_after_commit(db, recipient_id)


async def delete_all_for(db: AsyncSession, recipient_id: UUID) -> None:
    await repository.delete_all_for(db, recipient_id)
    wake_after_commit(db, recipient_id)


async def pending_digest(
    db: AsyncSession, before: datetime, also: Collection[UUID] = ()
) -> Sequence[Notification]:
    """Thông báo chờ vào email gom: tạo trước mốc `before`, cộng các id trong `also`."""
    return await repository.pending_digest(db, before, also)


async def mark_emailed(db: AsyncSession, ids: Collection[UUID], now: datetime) -> None:
    await repository.mark_emailed(db, ids, now)


async def list_notifications(
    db: AsyncSession, recipient_id: UUID, query: PageQuery
) -> tuple[Page[NotificationOut], int]:
    page = await repository.list_for(db, recipient_id, query)
    items = [NotificationOut.model_validate(row) for row in page.items]
    return Page(items, page.total), await repository.unread_count(db, recipient_id)


async def set_read(
    db: AsyncSession, recipient_id: UUID, notification_id: UUID, is_read: bool
) -> NotificationOut:
    async with unit_of_work(db):
        row = await repository.get_owned(db, recipient_id, notification_id)
        if row is None:
            # Của người khác và không tồn tại trả cùng một lỗi.
            raise AppError(ErrorCode.COMMON_403)
        row.is_read = is_read
        wake_after_commit(db, recipient_id)
    return NotificationOut.model_validate(row)


async def mark_batch_read(db: AsyncSession, recipient_id: UUID, ids: list[UUID] | None) -> int:
    """Được hết hoặc không gì cả: một id không thuộc người gọi thì cả lô bị từ chối."""
    unique = set(ids) if ids is not None else None
    async with unit_of_work(db):
        if unique is not None:
            owned = await repository.count_owned(db, recipient_id, unique)
            if owned != len(unique):
                raise AppError(ErrorCode.COMMON_403)
        wake_after_commit(db, recipient_id)
        return await repository.mark_read(db, recipient_id, unique)
