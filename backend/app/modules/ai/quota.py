"""Giới hạn số lượt gọi AI của mỗi nhân viên, để chặn spam và chi phí ngoài ý muốn.

Tin khớp từ khóa Nhóm 1 không bao giờ đi qua đây: lời kêu cứu luôn được nhận.
"""

from uuid import UUID

from redis.exceptions import RedisError

from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger
from app.core.ratelimit import RateLimiter

log = get_logger(__name__)

PER_MINUTE = 20
PER_DAY = 300


class AiQuota:
    def __init__(self, limiter: RateLimiter) -> None:
        self._limiter = limiter

    async def charge(self, employee_id: UUID) -> None:
        """Tính một lượt; vượt giới hạn thì `ERR-COMMON-429` kèm `Retry-After`."""
        subject = str(employee_id)
        try:
            for name, limit, window in (("ai:min", PER_MINUTE, 60), ("ai:day", PER_DAY, 86400)):
                wait = await self._limiter.hit(name, subject, limit=limit, window=window)
                if wait is not None:
                    raise AppError(ErrorCode.COMMON_429, headers={"Retry-After": str(wait)})
        except RedisError:
            # Bộ đếm hỏng không được chặn người đang cần hỗ trợ.
            log.warning("ai_quota_unavailable")
