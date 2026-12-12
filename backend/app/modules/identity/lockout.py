"""Khóa đăng nhập tạm sau 5 lần sai liên tiếp trong 15 phút. Redis là nguồn quyết định duy nhất."""

from collections.abc import Awaitable
from typing import cast

from redis.asyncio import Redis

MAX_FAILURES = 5
WINDOW_SECONDS = 900

# Giữ chỗ TRƯỚC khi kiểm tra mật khẩu. Nếu đếm sau, hàng trăm request gửi cùng lúc sẽ cùng lọt qua
# bước kiểm tra trước khi bộ đếm kịp tăng.
_RESERVE = """
local n = tonumber(redis.call('GET', KEYS[1]) or '0')
if n >= tonumber(ARGV[1]) then return {0, redis.call('TTL', KEYS[1])} end
n = redis.call('INCR', KEYS[1])
if n == 1 or n >= tonumber(ARGV[1]) then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
return {n, redis.call('TTL', KEYS[1])}
"""


class LoginLockout:
    def __init__(self, redis: Redis) -> None:
        self._redis = redis

    async def reserve(self, email: str) -> tuple[bool, bool, int]:
        """Trả (được thử, đây là lượt cuối, số giây còn lại của cửa sổ)."""
        result = await cast(
            Awaitable[list[int]],
            self._redis.eval(_RESERVE, 1, _key(email), str(MAX_FAILURES), str(WINDOW_SECONDS)),
        )
        attempt, ttl = result
        return attempt > 0, attempt >= MAX_FAILURES, max(ttl, 1)

    async def clear(self, email: str) -> None:
        await self._redis.delete(_key(email))


def _key(email: str) -> str:
    return f"auth:fail:{email}"
