"""Giới hạn tần suất bằng cửa sổ cố định trong Redis."""

import hashlib
from collections.abc import Awaitable, Callable
from typing import cast

from fastapi import Request
from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger

log = get_logger(__name__)

# Tăng và đặt hạn trong một lệnh, để không có khóa nào bị kẹt mãi mãi vì thiếu hạn.
_HIT = """
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {n, redis.call('TTL', KEYS[1])}
"""


class RateLimiter:
    def __init__(self, redis: Redis) -> None:
        self._redis = redis

    async def hit(self, name: str, subject: str, *, limit: int, window: int) -> int | None:
        """Ghi nhận một lượt. Trả số giây cần chờ nếu đã vượt giới hạn, ngược lại trả None."""
        digest = hashlib.sha256(subject.encode()).hexdigest()[:32]
        result = await cast(
            Awaitable[list[int]], self._redis.eval(_HIT, 1, f"rl:{name}:{digest}", str(window))
        )
        count, ttl = result
        return max(ttl, 1) if count > limit else None


def limit_by_ip(
    name: str, *, limit: int, window: int, fail_open: bool = False
) -> Callable[[Request], Awaitable[None]]:
    async def dependency(request: Request) -> None:
        limiter: RateLimiter = request.app.state.rate_limiter
        client = request.client.host if request.client else "unknown"
        try:
            wait = await limiter.hit(name, client, limit=limit, window=window)
        except RedisError:
            if fail_open:
                log.warning("rate_limiter_unavailable")
                return
            raise
        if wait is not None:
            raise AppError(ErrorCode.COMMON_429, headers={"Retry-After": str(wait)})

    return dependency
