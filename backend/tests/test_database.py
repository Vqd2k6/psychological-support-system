"""Migration, quyền của ba role, và model phải khớp bảng thật."""

import asyncpg
import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import Connection
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.auth import Role
from app.models import metadata
from tests.support import Database, World


async def test_models_match_the_migrated_schema(database: Database) -> None:
    engine = create_async_engine(database.sqlalchemy_url("ww_migrator", "migrator"))

    def compare(connection: Connection) -> list[object]:
        context = MigrationContext.configure(
            connection,
            opts={"include_name": lambda name, kind, _: kind != "table" or name in metadata.tables},
        )
        # Chỉ mục được viết tay trong migration, không khai báo lại ở model.
        found = compare_metadata(context, metadata)
        return [d for d in found if not (isinstance(d, tuple) and "index" in d[0])]

    async with engine.connect() as connection:
        assert await connection.run_sync(compare) == []
    await engine.dispose()


async def test_app_role_cannot_change_the_schema_or_read_secrets(world: World) -> None:
    for sql in (
        "CREATE TABLE la (id int)",
        "DROP TABLE users",
        "ALTER TABLE audit_logs DISABLE TRIGGER ALL",
        "UPDATE alembic_version SET version_num = 'x'",
        "SELECT audit_create_partition('2030-01-01')",
        "SET ROLE ww_migrator",
        "SET session_replication_role = replica",
    ):
        with pytest.raises((asyncpg.InsufficientPrivilegeError, asyncpg.UndefinedTableError)):
            await world.database.run(sql, user="ww_app", password="app")
    for table in (
        "users",
        "audit_logs",
        "psychology_cases",
        "psychologist_advice",
        "erasure_requests",
    ):
        with pytest.raises(asyncpg.InsufficientPrivilegeError):
            await world.database.run(
                f"SELECT * FROM {table}", user="ww_retention", password="retention"
            )


async def test_database_enforces_the_core_rules(world: World) -> None:
    """Luật quan trọng được chặn cả ở DB, phòng khi code sau này có lỗi."""
    employee, manager = await world.employee(), await world.user(Role.MANAGER)
    for sql, target in (
        ("UPDATE users SET primary_psychologist_id = NULL WHERE id = $1", employee),
        ("UPDATE users SET department_id = NULL WHERE id = $1", employee),
        ("UPDATE users SET backup_psychologist_id = primary_psychologist_id WHERE id=$1", employee),
        ("UPDATE users SET password_hash = NULL WHERE id = $1", employee),
        ("UPDATE users SET email = upper(email) WHERE id = $1", employee),
        (
            "INSERT INTO manager_scopes (manager_user_id, scope_type) VALUES ($1, 'COMPANY')",
            manager,
        ),
    ):
        with pytest.raises(asyncpg.IntegrityConstraintViolationError):
            await world.database.run(sql, target.id)


async def test_migration_down_and_up_again(database: Database) -> None:
    await database.run("CREATE DATABASE migration_test OWNER ww_migrator")
    other = Database(database.address.replace("/workwell", "/migration_test"))
    await other.run("ALTER SCHEMA public OWNER TO ww_migrator")
    for target in ("head", "0007", "0005", "0004", "0003", "0002", "0001", "head", "base", "head"):
        down = target in {"base", "0001", "0002", "0003", "0004", "0005", "0007"}
        other.alembic("downgrade" if down else "upgrade", target)
        left = "SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace"
        functions = "SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace"
        if target == "base":
            # Chỉ còn bảng phiên bản của Alembic và khóa chính của nó.
            assert (await other.value(left), await other.value(functions)) == (2, 0)
    assert await other.value("SELECT version_num FROM alembic_version") == "0008"


async def test_old_assessments_keep_the_old_questions(database: Database) -> None:
    """0008: bài có từ trước thuộc bộ câu 1, nháp đang mở không được nộp tiếp thành bài bộ 2."""
    await database.run("CREATE DATABASE question_set_test OWNER ww_migrator")
    other = Database(database.address.replace("/workwell", "/question_set_test"))
    await other.run("ALTER SCHEMA public OWNER TO ww_migrator")
    other.alembic("upgrade", "0007")
    await other.run(
        "INSERT INTO assessment_submissions (status, open_answers_encrypted) VALUES ('DRAFT', 'x')"
    )
    other.alembic("upgrade", "head")
    [row] = await other.run("SELECT status, question_set FROM assessment_submissions")
    assert (row["status"], row["question_set"]) == ("EXPIRED", 1)
