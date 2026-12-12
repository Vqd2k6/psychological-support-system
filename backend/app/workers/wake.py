"""Báo worker gửi email ngay sau khi commit, thay vì chờ lượt quét mỗi phút."""

import asyncio


def _send() -> None:
    from app.workers.celery_app import celery_app

    celery_app.send_task("dispatch_email_outbox", retry=False, expires=55)


async def wake_outbox() -> None:
    # Celery gọi Redis theo kiểu đồng bộ nên phải chạy ở luồng khác.
    await asyncio.to_thread(_send)
