"""Chạy migration bằng role `ww_migrator`, role duy nhất sở hữu bảng."""

import asyncio
import os

from sqlalchemy import Connection
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from alembic import context
from app.models import metadata


def _run(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=metadata)
    with context.begin_transaction():
        context.run_migrations()


async def _main() -> None:
    # Chỉ đọc đúng một biến, để container migration không cần khóa mã hóa hay mật khẩu SMTP.
    url = context.config.get_main_option("sqlalchemy.url") or os.environ["DATABASE_MIGRATOR_URL"]
    engine = create_async_engine(url, poolclass=NullPool, hide_parameters=True)
    async with engine.connect() as connection:
        await connection.run_sync(_run)
    await engine.dispose()


if context.is_offline_mode():
    raise SystemExit("Chỉ hỗ trợ chạy migration trực tiếp vào cơ sở dữ liệu.")
asyncio.run(_main())
