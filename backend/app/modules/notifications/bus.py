"""Tín hiệu đánh thức stream SSE qua Redis Pub/Sub (kênh `notif:{userId}`).

Tín hiệu không mang dữ liệu: stream luôn đọc lại từ DB, nên mất tín hiệu cũng không mất thông báo.
"""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from uuid import UUID

from redis.asyncio import Redis
from redis.asyncio.client import PubSub
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import after_commit, in_unit_of_work

# Khóa trong `AsyncSession.info`, để `add_notification` tìm được bus mà không đổi chữ ký ở mọi nơi.
SESSION_KEY = "notification_bus"


def _channel(user_id: UUID) -> str:
    return f"notif:{user_id}"


class Signals:
    def __init__(self, pubsub: PubSub) -> None:
        self._pubsub = pubsub

    async def wait(self, seconds: float) -> bool:
        """True khi có tín hiệu, False khi hết `seconds` giây."""
        loop = asyncio.get_running_loop()
        deadline = loop.time() + seconds
        while (remaining := deadline - loop.time()) > 0:
            if await self._pubsub.get_message(ignore_subscribe_messages=True, timeout=remaining):
                return True
        return False


class NotificationBus:
    def __init__(self, redis: Redis) -> None:
        self._redis = redis

    async def publish(self, user_id: UUID) -> None:
        await self._redis.publish(_channel(user_id), "1")

    @asynccontextmanager
    async def subscribe(self, user_id: UUID) -> AsyncIterator[Signals]:
        pubsub = self._redis.pubsub()
        try:
            await pubsub.subscribe(_channel(user_id))
            # Đợi Redis xác nhận, để tín hiệu phát sau dòng này chắc chắn tới nơi.
            await pubsub.get_message(timeout=1.0)
            yield Signals(pubsub)
        finally:
            await pubsub.aclose()


@dataclass(frozen=True, slots=True)
class _Wake:
    """So sánh theo giá trị, nên một người chỉ được đánh thức một lần cho mỗi transaction."""

    bus: NotificationBus
    user_id: UUID

    async def __call__(self) -> None:
        await self.bus.publish(self.user_id)


def wake_after_commit(db: AsyncSession, user_id: UUID) -> None:
    """Ngoài `unit_of_work` thì không biết lúc nào commit: để nhịp heartbeat tự thấy."""
    bus: NotificationBus | None = db.info.get(SESSION_KEY)
    if bus is not None and in_unit_of_work(db):
        after_commit(db, _Wake(bus, user_id))
