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


async def purge_expired(container: Container) -> int:
    async with container.session_factory() as db:
        removed = await idempotency.purge_expired(db)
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


@shared_task(name="purge_expired_data", bind=True)
def purge_expired_data(self: "Task[[], None]") -> None:
    removed = _run(purge_expired)
    log.info("expired_data_purged", extra={"task": self.name, "count": removed})


@shared_task(name="maintain_audit_partitions", bind=True)
def maintain_audit_partitions(self: "Task[[], None]") -> None:
    dropped = _run(maintain_audit_partitions_job)
    log.info("audit_partitions_maintained", extra={"task": self.name, "count": dropped})
