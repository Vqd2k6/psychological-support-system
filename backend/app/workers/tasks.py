"""Task Celery. Mỗi task chỉ là vỏ mỏng gọi đúng service mà API dùng."""

import asyncio
from collections.abc import Awaitable, Callable

from celery import Task, shared_task
from celery.signals import setup_logging

from app.container import Container, build_container
from app.core import idempotency
from app.core.config import get_settings
from app.core.db import create_engine, create_session_factory
from app.core.logging import configure_logging, get_logger
from app.modules.audit.public import maintain_partitions
from app.modules.notifications.public import SmtpMailer, dispatch_outbox
from app.modules.workforce.public import expire_imports

log = get_logger(__name__)


@setup_logging.connect
def _configure_logging(**_: object) -> None:
    configure_logging(get_settings().log_level)


def _run[T](job: Callable[[Container], Awaitable[T]]) -> T:
    """Mỗi task có event loop riêng, nên kết nối cũng phải tạo mới và đóng lại trong task."""

    async def main() -> T:
        container = build_container(get_settings(), pooled=False)
        try:
            return await job(container)
        finally:
            await container.close()

    return asyncio.run(main())


async def send_due_emails(container: Container) -> int:
    async with container.session_factory() as db:
        return await dispatch_outbox(
            db, container.cipher, SmtpMailer(container.settings), container.clock
        )


async def tick_sos(container: Container) -> int:
    """Chốt ca chờ AI quá hạn, leo thang ca quá giờ, rồi gửi ngay các email khẩn vừa xếp hàng."""
    async with container.session_factory() as db:
        result = await container.sos.tick(db)
    if result.resolved or result.advanced:
        await send_due_emails(container)
    return result.resolved + result.advanced


async def send_digest(container: Container) -> int:
    """Xếp email gom và email nhắc lịch, rồi gửi ngay."""
    async with container.session_factory() as db:
        queued = await container.digest.run(db)
    if queued:
        await send_due_emails(container)
    return queued


async def purge_offboarded_job(container: Container) -> int:
    return await container.wiper.purge_offboarded(container.session_factory)


async def summarize_sessions(container: Container) -> int:
    return await container.chat.summarize_pending()


async def purge_expired(container: Container) -> int:
    async with container.session_factory() as db:
        removed = await idempotency.purge_expired(db)
        removed += await container.assessment.expire_drafts(db)
        return removed + await expire_imports(db, container.clock.now())


async def maintain_audit_partitions_job(container: Container) -> int:
    url = container.settings.database_retention_url
    if url is None:
        raise RuntimeError("Worker cần DATABASE_RETENTION_URL để quản lý phân vùng nhật ký")
    engine = create_engine(container.settings, pooled=False, url=url.get_secret_value())
    try:
        async with create_session_factory(engine)() as db:
            return await maintain_partitions(db, container.clock.now().date())
    finally:
        await engine.dispose()


@shared_task(name="dispatch_email_outbox", bind=True)
def dispatch_email_outbox(self: "Task[[], None]") -> None:
    sent = _run(send_due_emails)
    log.info("outbox_dispatched", extra={"task": self.name, "count": sent})


@shared_task(name="tick_sos_escalations", bind=True)
def tick_sos_escalations(self: "Task[[], None]") -> None:
    changed = _run(tick_sos)
    log.info("sos_ticked", extra={"task": self.name, "count": changed})


@shared_task(name="send_email_digest", bind=True)
def send_email_digest(self: "Task[[], None]") -> None:
    queued = _run(send_digest)
    log.info("email_digest_sent", extra={"task": self.name, "count": queued})


@shared_task(name="purge_offboarded", bind=True)
def purge_offboarded(self: "Task[[], None]") -> None:
    purged = _run(purge_offboarded_job)
    log.info("offboarded_purged", extra={"task": self.name, "count": purged})


@shared_task(name="generate_signal_summaries", bind=True)
def generate_signal_summaries(self: "Task[[], None]") -> None:
    done = _run(summarize_sessions)
    log.info("signal_summaries_generated", extra={"task": self.name, "count": done})


@shared_task(name="purge_expired_data", bind=True)
def purge_expired_data(self: "Task[[], None]") -> None:
    removed = _run(purge_expired)
    log.info("expired_data_purged", extra={"task": self.name, "count": removed})


@shared_task(name="maintain_audit_partitions", bind=True)
def maintain_audit_partitions(self: "Task[[], None]") -> None:
    dropped = _run(maintain_audit_partitions_job)
    log.info("audit_partitions_maintained", extra={"task": self.name, "count": dropped})
