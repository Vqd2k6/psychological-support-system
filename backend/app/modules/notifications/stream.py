"""Luồng SSE đẩy thông báo trong ứng dụng (`GET /notifications/stream`)."""

import json
from collections.abc import AsyncIterator, Awaitable, Callable
from datetime import datetime, timedelta
from uuid import UUID

from redis.exceptions import RedisError

from app.core.db import SessionFactory
from app.core.logging import get_logger
from app.modules.notifications import repository
from app.modules.notifications.bus import NotificationBus
from app.modules.notifications.schemas import NotificationOut

log = get_logger(__name__)

# `created_at` là lúc transaction bắt đầu, nên dòng commit muộn có giờ sớm hơn lúc đọc.
_LATE_COMMIT = timedelta(minutes=5)


def _event(name: str, data: dict[str, object]) -> str:
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


class _Feed:
    """Nhớ đã gửi gì để mỗi thông báo mới chỉ đi một lần."""

    def __init__(self, session_factory: SessionFactory, user_id: UUID) -> None:
        self._session_factory = session_factory
        self._user_id = user_id
        self._since: datetime | None = None
        self._seen: set[UUID] = set()

    async def read(self) -> tuple[list[NotificationOut], int]:
        """(thông báo mới theo thứ tự tạo, số chưa đọc). Lần đọc đầu không coi gì là mới."""
        async with self._session_factory() as db:
            now = await repository.database_now(db)
            first = self._since is None
            since = self._since or now - _LATE_COMMIT
            rows = await repository.created_since(db, self._user_id, since)
            unread = await repository.unread_count(db, self._user_id)
        fresh = [] if first else [r for r in rows if r.id not in self._seen]
        self._since = max(since, now - _LATE_COMMIT)
        self._seen = {r.id for r in rows}
        return [NotificationOut.model_validate(r) for r in fresh], unread


async def events(
    session_factory: SessionFactory,
    bus: NotificationBus,
    user_id: UUID,
    still_signed_in: Callable[[], Awaitable[bool]],
    heartbeat: float,
) -> AsyncIterator[str]:
    """Dừng khi hết phiên đăng nhập hoặc Redis lỗi; client kết nối lại và tải lại danh sách."""
    feed = _Feed(session_factory, user_id)
    try:
        async with bus.subscribe(user_id) as signals:
            _, unread = await feed.read()
            yield _event("unread_count", {"unreadCount": unread})
            while True:
                woken = await signals.wait(heartbeat)
                if not await still_signed_in():
                    return
                # Đọc cả khi chỉ đến nhịp heartbeat, phòng tín hiệu bị mất.
                fresh, count = await feed.read()
                for item in fresh:
                    notification = item.model_dump(mode="json", by_alias=True)
                    yield _event(
                        "notification", {"notification": notification, "unreadCount": count}
                    )
                if count != unread:
                    unread = count
                    yield _event("unread_count", {"unreadCount": count})
                if not woken:
                    yield ": ping\n\n"
    except RedisError as exc:
        log.warning("notification_stream_closed", extra={"error_type": type(exc).__name__})
