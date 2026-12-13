"""Kết nối PostgreSQL và transaction."""

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any, ClassVar

from sqlalchemy import DateTime, Select
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from app.core.config import Settings
from app.core.logging import get_logger

log = get_logger(__name__)

type AfterCommit = Callable[[], Awaitable[None]]
type SessionFactory = async_sessionmaker[AsyncSession]

_HOOKS = "after_commit_hooks"


class Base(DeclarativeBase):
    type_annotation_map: ClassVar[dict[Any, Any]] = {datetime: DateTime(timezone=True)}
    # Lấy ngay giá trị do DB sinh (updated_at...), vì session bất đồng bộ không tự tải lại được.
    __mapper_args__ = {"eager_defaults": True}  # noqa: RUF012


def create_engine(
    settings: Settings, *, pooled: bool = True, url: str | None = None
) -> AsyncEngine:
    options: dict[str, Any] = {
        # Không chép tham số truy vấn vào thông báo lỗi, vì chúng có thể là dữ liệu cá nhân.
        "hide_parameters": True,
        "connect_args": {"timeout": 5, "command_timeout": 30},
    }
    if pooled:
        options |= {
            "pool_size": settings.db_pool_size,
            "max_overflow": settings.db_max_overflow,
            "pool_timeout": 5,
            "pool_pre_ping": True,
        }
    else:
        options["poolclass"] = NullPool
    return create_async_engine(url or settings.database_url.get_secret_value(), **options)


def create_session_factory(
    engine: AsyncEngine, info: dict[str, Any] | None = None
) -> SessionFactory:
    return async_sessionmaker(engine, expire_on_commit=False, info=info)


@asynccontextmanager
async def unit_of_work(db: AsyncSession) -> AsyncIterator[AsyncSession]:
    """Mở đúng một transaction cho một thao tác.

    Nếu bên ngoài đã mở (ví dụ lớp idempotency) thì dùng chung, và chỉ bên ngoài cùng commit.
    """
    if _HOOKS in db.info:
        yield db
        return
    hooks: list[AfterCommit] = []
    db.info[_HOOKS] = hooks
    try:
        async with db.begin():
            yield db
    finally:
        del db.info[_HOOKS]
    for hook in hooks:
        try:
            await hook()
        except Exception as exc:
            # Dữ liệu đã commit; việc sau commit chỉ để nhanh hơn, hỏng thì tác vụ định kỳ làm bù.
            log.warning("after_commit_failed", extra={"error_type": type(exc).__name__})


def in_unit_of_work(db: AsyncSession) -> bool:
    return _HOOKS in db.info


def after_commit(db: AsyncSession, hook: AfterCommit) -> None:
    """Đăng ký việc làm sau khi commit. Cùng một hàm chỉ chạy một lần dù đăng ký nhiều lần."""
    hooks: list[AfterCommit] = db.info[_HOOKS]
    if hook not in hooks:
        hooks.append(hook)


async def fetch_one[T](db: AsyncSession, query: Select[tuple[T]]) -> T | None:
    """Dòng đầu tiên, hoặc None."""
    row: T | None = await db.scalar(query)
    return row
