"""Kết nối Redis. Tách theo DB logic như docs/08 mục 1.2."""

from redis.asyncio import Redis

from app.core.config import Settings

SESSION_DB = 0
LIMITER_DB = 1
CELERY_DB = 3


def create_redis(settings: Settings, db: int) -> Redis:
    return Redis.from_url(
        settings.redis_db(db),
        decode_responses=True,
        socket_timeout=3,
        socket_connect_timeout=3,
    )
