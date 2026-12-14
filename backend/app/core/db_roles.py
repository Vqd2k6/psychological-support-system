"""Tạo ba role tách quyền trên PostgreSQL dịch vụ (Render), nơi không có superuser.

Làm đúng việc của infra/postgres/01-roles.sh, nhưng chạy lại nhiều lần được. Người chạy là
chủ cơ sở dữ liệu, có quyền CREATEROLE.
"""

from dataclasses import dataclass

from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncConnection, create_async_engine
from sqlalchemy.pool import NullPool

APP_TIMEOUTS = {
    "lock_timeout": "10s",
    "statement_timeout": "30s",
    "idle_in_transaction_session_timeout": "60s",
}


@dataclass(frozen=True)
class RolePasswords:
    migrator: str
    app: str
    retention: str

    def by_role(self) -> dict[str, str]:
        return {"ww_migrator": self.migrator, "ww_app": self.app, "ww_retention": self.retention}


async def bootstrap_roles(admin_url: str, passwords: RolePasswords) -> None:
    url = make_url(admin_url).set(drivername="postgresql+asyncpg")
    engine = create_async_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        async with engine.begin() as connection:
            await _bootstrap(connection, passwords)
    finally:
        await engine.dispose()


async def _bootstrap(connection: AsyncConnection, passwords: RolePasswords) -> None:
    async def value(sql: str, **params: str) -> object:
        return (await connection.execute(text(sql), params)).scalar()

    async def execute(sql: str) -> None:
        await connection.exec_driver_sql(sql)

    async def run(template: str, *values: str) -> None:
        # DDL không nhận tham số, nên để PostgreSQL tự đặt dấu nháy bằng format().
        names = {f"v{index}": item for index, item in enumerate(values)}
        args = ", ".join(f"CAST(:{name} AS text)" for name in names)
        await execute(str(await value(f"SELECT format('{template}', {args})", **names)))

    for role, password in passwords.by_role().items():
        exists = await value("SELECT 1 FROM pg_roles WHERE rolname = :role", role=role)
        verb = "ALTER" if exists else "CREATE"
        await run(f"{verb} ROLE %I LOGIN PASSWORD %L", role, password)

    # Người tạo role đã có ADMIN OPTION; cần thêm SET và INHERIT để trao quyền sở hữu
    # cho ww_migrator và vẫn quản lý được cơ sở dữ liệu sau khi đã trao.
    await execute("GRANT ww_migrator TO CURRENT_USER WITH INHERIT TRUE, SET TRUE")

    database = str(await value("SELECT current_database()"))
    can_create_db = await value(
        "SELECT rolcreatedb OR rolsuper FROM pg_roles WHERE rolname = current_user"
    )
    if can_create_db:
        await run("ALTER DATABASE %I OWNER TO ww_migrator", database)
    else:
        # Đổi chủ cơ sở dữ liệu cần CREATEDB; ww_migrator chỉ cần sở hữu schema public.
        await run("GRANT CONNECT, CREATE, TEMPORARY ON DATABASE %I TO ww_migrator", database)
    await execute("ALTER SCHEMA public OWNER TO ww_migrator")
    await run("REVOKE ALL ON DATABASE %I FROM PUBLIC", database)
    await execute("REVOKE ALL ON SCHEMA public FROM PUBLIC")
    await run("GRANT CONNECT ON DATABASE %I TO ww_app, ww_retention", database)
    await execute("GRANT USAGE ON SCHEMA public TO ww_app, ww_retention")
    for name, setting in APP_TIMEOUTS.items():
        await execute(f"ALTER ROLE ww_app SET {name} = '{setting}'")
