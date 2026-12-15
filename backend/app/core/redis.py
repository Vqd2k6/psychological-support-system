"""Kết nối Redis. Tách theo DB logic như docs/08 mục 1.2."""

from redis.asyncio import Redis

from app.core.config import Settings

SESSION_DB = 0
LIMITER_DB = 1
# Ảnh kết quả của Dear Little Me, đã mã hóa, có hạn (D29). Lưu dạng byte.
DLM_DB = 2
CELERY_DB = 3


def create_redis(settings: Settings, db: int, *, text: bool = True) -> Redis:
    return Redis.from_url(
        settings.redis_db(db),
        decode_responses=text,
        socket_timeout=3,
        socket_connect_timeout=3,
    )
