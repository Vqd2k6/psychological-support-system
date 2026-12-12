"""Chuyển giao nhân viên giữa các Tâm lý viên (D5)."""

import asyncio
from typing import Any
from uuid import UUID

from app.modules.identity.models import User
from tests.support import Api, World, detail_codes, error_code


async def _pair(world: World, employee: User) -> tuple[UUID, UUID]:
    [row] = await world.database.run(
        "SELECT primary_psychologist_id AS p, backup_psychologist_id AS b FROM users WHERE id=$1",
        employee.id,
    )
    return row["p"], row["b"]


def _body(source: User, target: User, assignment: str = "BOTH", **extra: Any) -> dict[str, Any]:
    return {
        "fromPsychologistId": str(source.id),
        "toPsychologistId": str(target.id),
        "assignment": assignment,
    } | extra


async def _setup(world: World) -> tuple[Api, list[User]]:
    admin = await world.login_as(await world.admin())
    return admin, [await world.psychologist() for _ in range(4)]


async def test_moves_both_roles_and_cases(world: World) -> None:
    admin, [a, b, c, _] = await _setup(world)
    primary = await world.employee(primary=a, backup=b)
    backup = await world.employee(primary=b, backup=a)
    left = await world.employee(primary=a, backup=b, status="DEACTIVATED")
    moved, orphan = await world.case(primary, a), await world.case(None, a)
    kept = await world.case(backup, b)

    response = await admin.create("/admin/handovers", json=_body(a, c))
    assert response.status_code == 201, response.text
    assert response.json()["data"] == {"employeeCount": 3, "primaryCount": 2, "backupCount": 1}
    assert await _pair(world, primary) == (c.id, b.id)
    assert await _pair(world, backup) == (b.id, c.id)
    assert await _pair(world, left) == (c.id, b.id)
    rows = await world.database.run("SELECT id, psychologist_id FROM psychology_cases")
    assert {r["id"]: r["psychologist_id"] for r in rows} == {
        moved: c.id,
        orphan: c.id,
        kept: b.id,
    }
    assert {r["case_id"] for r in await world.audit("CASE_HANDED_OVER")} == {moved, orphan}
    # Không còn phần việc nào nên khóa được.
    assert (await admin.post(f"/admin/users/{a.id}/deactivate")).status_code == 200


async def test_partial_handover_keeps_the_rest(world: World) -> None:
    admin, [a, b, c, _] = await _setup(world)
    one, two = await world.employee(primary=a, backup=b), await world.employee(primary=a, backup=b)
    orphan = await world.case(None, a)
    body = _body(a, c, "PRIMARY", employeeIds=[str(one.id)])
    assert (await admin.create("/admin/handovers", json=body)).status_code == 201
    assert await _pair(world, one) == (c.id, b.id)
    assert await _pair(world, two) == (a.id, b.id)
    owner = "SELECT psychologist_id FROM psychology_cases WHERE id=$1"
    assert await world.database.value(owner, orphan) == a.id


async def test_receiver_holding_the_other_role_needs_a_fallback(world: World) -> None:
    admin, [a, b, c, d] = await _setup(world)
    employees = [
        await world.employee(primary=a, backup=b),
        await world.employee(primary=b, backup=a),
        await world.employee(primary=a, backup=c),
    ]
    response = await admin.create("/admin/handovers", json=_body(a, b))
    assert (response.status_code, error_code(response)) == (409, "ERR-ADM-006")
    blocked = {item["id"] for item in response.json()["error"]["details"]}
    assert blocked == {str(e.id) for e in employees[:2]}
    assert await _pair(world, employees[2]) == (a.id, c.id)  # được hết hoặc không gì cả

    body = _body(a, b, fallbackPsychologistId=str(d.id))
    assert (await admin.create("/admin/handovers", json=body)).status_code == 201
    pairs = [await _pair(world, e) for e in employees]
    assert pairs == [(b.id, d.id), (b.id, d.id), (b.id, c.id)]


async def test_invalid_people_and_employees(world: World) -> None:
    admin, [a, b, c, _] = await _setup(world)
    stranger = await world.employee(primary=b, backup=c)
    closed = await world.psychologist(status="DEACTIVATED")
    for body, codes in (
        (_body(a, a), {"SAME_PERSON"}),
        (_body(a, closed), {"NOT_ACTIVE"}),
        (_body(stranger, b), {"NOT_PSYCHOLOGIST"}),
        (_body(a, b, employeeIds=[str(stranger.id)]), {"NOT_ASSIGNED"}),
        (_body(a, b, employeeIds=[]), {"TOO_SHORT"}),
        (_body(a, b, employeeIds=None), {"LIST_TYPE"}),
    ):
        response = await admin.create("/admin/handovers", json=body)
        assert (response.status_code, detail_codes(response)) == (422, codes), body


async def test_nobody_is_assigned_to_a_psychologist_being_deactivated(world: World) -> None:
    """Khóa Tâm lý viên đúng lúc có người giao việc cho họ: không được cả hai cùng thành công."""
    admin, [a, b, *_] = await _setup(world)
    for _ in range(5):
        await world.employee(primary=a, backup=b)
        target = await world.psychologist()
        handover, deactivate = await asyncio.gather(
            admin.create("/admin/handovers", json=_body(a, target)),
            admin.post(f"/admin/users/{target.id}/deactivate"),
        )
        assert (handover.status_code, deactivate.status_code) in {(201, 409), (422, 200)}
        if handover.status_code == 201:
            a = target
