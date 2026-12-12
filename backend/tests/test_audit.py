"""Nhật ký kiểm toán: đúng tên sự kiện, không sửa được, không lộ phần lâm sàng."""

import ast
import json
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import asyncpg
import pytest

from app.modules.audit.actions import AuditAction
from app.modules.audit.public import maintain_partitions, record
from tests.support import World


def test_every_declared_action_is_distinct() -> None:
    source = Path(__file__).parents[1] / "app/modules/audit/actions.py"
    [cls] = [
        n
        for n in ast.parse(source.read_text()).body
        if isinstance(n, ast.ClassDef) and n.name == "AuditAction"
    ]
    declared = [n.targets[0].id for n in cls.body if isinstance(n, ast.Assign)]  # type: ignore[attr-defined]
    assert [action.name for action in AuditAction] == declared


def test_metadata_is_limited_to_declared_keys() -> None:
    with pytest.raises(ValueError, match="email"):
        record(None, AuditAction.USER_CREATED, actor_id=None, metadata={"email": "a@b.vn"})  # type: ignore[arg-type]


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE audit_logs SET actor_id = NULL",
        "DELETE FROM audit_logs",
        "TRUNCATE audit_logs",
    ],
)
async def test_logs_cannot_be_changed(world: World, sql: str) -> None:
    admin = await world.login_as(await world.admin())
    await admin.create("/admin/departments", json={"code": "IT", "name": "CNTT"})
    with pytest.raises(asyncpg.InsufficientPrivilegeError):
        await world.database.run(sql, user="ww_app", password="app")
    with pytest.raises(asyncpg.RaiseError, match="append-only"):
        await world.database.run(sql, user="ww_migrator", password="migrator")
    partition = f"audit_logs_{datetime.now(UTC):%Y%m}"
    for attempt in (sql.replace("audit_logs", partition), f"SELECT * FROM {partition}"):
        with pytest.raises(asyncpg.InsufficientPrivilegeError):
            await world.database.run(attempt, user="ww_app", password="app")


async def test_admin_never_sees_clinical_entries(world: World) -> None:
    psychologist = await world.psychologist()
    employee = await world.employee(primary=psychologist)
    case_id = await world.case(employee, psychologist)
    admin = await world.login_as(await world.admin())
    await admin.post(f"/admin/users/{employee.id}/deactivate")
    assert [row["case_id"] for row in await world.audit("CASE_FROZEN")] == [case_id]

    listed = (await admin.get("/admin/audit-logs?limit=100")).json()
    total = await world.database.value("SELECT count(*) FROM audit_logs")
    assert listed["meta"]["total"] == len(listed["data"]) == total - 1
    assert str(case_id) not in json.dumps(listed)
    assert "CASE_FROZEN" not in json.dumps(listed)
    hidden = await admin.get("/admin/audit-logs?actionCode=CASE_FROZEN")
    assert hidden.json()["meta"]["total"] == 0
    assert (await admin.get("/admin/audit-logs?category=CLINICAL")).status_code == 422


async def test_filters_and_time_range(world: World) -> None:
    user = await world.admin(full_name="Trần Quản Trị")
    admin = await world.login_as(user)
    for code in ("A1", "A2"):
        await admin.create("/admin/departments", json={"code": code, "name": code})
    found = (
        await admin.get(
            "/admin/audit-logs",
            params={"actionCode": "DEPARTMENT_CREATED", "actorId": str(user.id), "limit": 1},
        )
    ).json()
    assert found["meta"] == {"page": 1, "limit": 1, "total": 2}
    assert found["data"][0]["metadata"]["code"] == "A2"
    assert found["data"][0]["actor"]["fullName"] == "Trần Quản Trị"
    later = (datetime.now(UTC) + timedelta(minutes=1)).isoformat()
    future = await admin.get("/admin/audit-logs", params={"from": later})
    assert future.json()["meta"]["total"] == 0


async def test_employee_logins_are_not_recorded(world: World) -> None:
    """Giờ đăng nhập của nhân viên cho thấy ai đang dùng công cụ hỗ trợ tâm lý."""
    for user in (await world.employee(), await world.admin()):
        body = {"email": user.email, "password": "mat-khau-rat-dai-2026", "portalRole": user.role}
        assert (await world.anonymous().post("/auth/login", json=body)).status_code == 200
    assert [json.loads(r["metadata"]) for r in await world.audit("STAFF_LOGIN")] == [
        {"role": "ADMIN"}
    ]


async def test_partitions_are_created_ahead_and_dropped_after_24_months(world: World) -> None:
    run = world.database.run
    this_month = datetime.now(UTC).date().replace(day=1)

    def months_ago(count: int) -> date:
        index = this_month.year * 12 + this_month.month - 1 - count
        return date(index // 12, index % 12 + 1, 1)

    old, kept = months_ago(25), months_ago(24)
    for month in (old, kept):
        await run(
            "SELECT audit_create_partition($1)", month, user="ww_retention", password="retention"
        )

    names = "SELECT relname FROM pg_class WHERE relname ~ '^audit_logs_[0-9]{6}$' AND relkind = 'r'"
    with pytest.raises(asyncpg.InsufficientPrivilegeError):
        await run("SELECT audit_drop_expired_partitions()", user="ww_app", password="app")
    settings = world.container.settings
    from app.core.db import create_engine, create_session_factory

    assert settings.database_retention_url is not None
    url = settings.database_retention_url.get_secret_value()
    engine = create_engine(settings, pooled=False, url=url)
    async with create_session_factory(engine)() as db:
        assert await maintain_partitions(db, this_month) == 1
    await engine.dispose()
    remaining = {row["relname"] for row in await run(names)}
    assert f"audit_logs_{old:%Y%m}" not in remaining
    assert f"audit_logs_{kept:%Y%m}" in remaining
    assert f"audit_logs_{this_month.year + 1}{this_month.month:02d}" in remaining
