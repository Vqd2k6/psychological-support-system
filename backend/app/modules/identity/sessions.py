"""Phiên đăng nhập trong Redis. Khóa là mã băm của session_id nên lộ Redis cũng không lộ phiên."""

import hashlib
import secrets
import time
from collections.abc import Awaitable
from dataclasses import dataclass
from typing import Any, cast
from uuid import UUID

from redis.asyncio import Redis

from app.core.auth import Role

STAFF_IDLE_SECONDS = 1800
EMPLOYEE_IDLE_SECONDS = 3600

# Đọc và gia hạn trong một lệnh. Phiên vừa bị xóa thì không được tạo lại một phần.
_TOUCH = """
if redis.call('EXISTS', KEYS[1]) == 0 then return nil end
local data = redis.call('HGETALL', KEYS[1])
redis.call('HSET', KEYS[1], 'last_activity_at', ARGV[1])
redis.call('EXPIRE', KEYS[1], redis.call('HGET', KEYS[1], 'idle'))
return data
"""


def idle_seconds(role: Role) -> int:
    return EMPLOYEE_IDLE_SECONDS if role is Role.EMPLOYEE else STAFF_IDLE_SECONDS


@dataclass(frozen=True, slots=True)
class NewSession:
    session_id: str
    csrf_token: str


@dataclass(frozen=True, slots=True)
class StoredSession:
    user_id: UUID
    role: Role
    csrf_token: str
    version: int


class SessionStore:
    def __init__(self, redis: Redis) -> None:
        self._redis = redis

    async def create(self, user_id: UUID, role: Role, version: int) -> NewSession:
        session = NewSession(secrets.token_urlsafe(32), secrets.token_urlsafe(32))
        now = int(time.time())
        idle = idle_seconds(role)
        data: dict[str, Any] = {
            "user_id": str(user_id),
            "role": role.value,
            "csrf": session.csrf_token,
            "version": version,
            "idle": idle,
            "created_at": now,
            "last_activity_at": now,
        }
        key = _key(session.session_id)
        async with self._redis.pipeline(transaction=True) as pipe:
            pipe.hset(key, mapping=cast(Any, data))
            pipe.expire(key, idle)
            await pipe.execute()
        return session

    async def touch(self, session_id: str) -> StoredSession | None:
        raw = await cast(
            Awaitable[list[str] | None],
            self._redis.eval(_TOUCH, 1, _key(session_id), str(int(time.time()))),
        )
        if not raw:
            return None
        return _stored(dict(zip(raw[::2], raw[1::2], strict=True)))

    async def peek(self, session_id: str) -> StoredSession | None:
        """Đọc mà không gia hạn: một luồng đang mở không được giữ phiên sống mãi."""
        data = await cast(Awaitable[dict[str, str]], self._redis.hgetall(_key(session_id)))
        return _stored(data) if data else None

    async def delete(self, session_id: str) -> None:
        await self._redis.delete(_key(session_id))


def _stored(data: dict[str, str]) -> StoredSession:
    return StoredSession(
        user_id=UUID(data["user_id"]),
        role=Role(data["role"]),
        csrf_token=data["csrf"],
        version=int(data["version"]),
    )


def _key(session_id: str) -> str:
    return f"sess:{hashlib.sha256(session_id.encode()).hexdigest()}"
