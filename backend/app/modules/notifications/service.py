from collections.abc import Awaitable, Callable, Collection, Mapping
from datetime import datetime, timedelta
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.core.crypto import Cipher, DecryptionError
from app.core.db import after_commit, unit_of_work
from app.core.logging import get_logger
from app.modules.notifications import repository
from app.modules.notifications.mailer import Mailer
from app.modules.notifications.models import EmailOutbox
from app.modules.notifications.templates import EmailTemplate, render

log = get_logger(__name__)

MAX_ATTEMPTS = 10
_MAX_BACKOFF = timedelta(hours=1)
_TABLE = "email_outbox"
_COLUMN = "payload_encrypted"


class EmailQueue:
    """Xếp email vào outbox trong transaction của người gọi."""

    def __init__(self, cipher: Cipher, wake_worker: Callable[[], Awaitable[None]]) -> None:
        self._cipher = cipher
        self._wake_worker = wake_worker

    def enqueue(
        self,
        db: AsyncSession,
        *,
        recipient_user_id: UUID,
        to: str,
        template: EmailTemplate,
        values: Mapping[str, str],
        expires_at: datetime | None = None,
    ) -> None:
        email_id = uuid4()
        payload = self._cipher.encrypt_json(
            {"to": to, "values": dict(values)}, table=_TABLE, column=_COLUMN, record_id=email_id
        )
        email = EmailOutbox(
            id=email_id,
            recipient_user_id=recipient_user_id,
            template_code=template,
            payload_encrypted=payload,
            expires_at=expires_at,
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
        if email.attempts >= MAX_ATTEMPTS:
            log.error("email_failed", extra=details)
            _close(email, "FAILED")
        else:
            log.warning("email_retry", extra=details)
            backoff = min(timedelta(minutes=2 ** (email.attempts - 1)), _MAX_BACKOFF)
            email.next_attempt_at = now + backoff
        return False
    _close(email, "SENT")
    email.sent_at = clock.now()
    return True


def _close(email: EmailOutbox, status: str) -> None:
    email.status = status
    email.payload_encrypted = None
