"""Phòng ban, Khối, tham số vận hành, đường dây nóng."""

import asyncio
from typing import Any
from uuid import uuid4

import pytest

from app.modules.configuration.public import seed_defaults
from app.modules.configuration.registry import REGISTRY
from tests.support import Api, World, error_code


async def _admin(world: World) -> Api:
    return await world.login_as(await world.admin())


async def test_departments_and_groups(world: World) -> None:
    admin = await _admin(world)
    group = (
        await admin.create("/admin/department-groups", json={"code": "G", "name": "Khối"})
    ).json()["data"]
    body = {"code": "IT", "name": "CNTT", "groupId": group["id"]}
    department = (await admin.create("/admin/departments", json=body)).json()["data"]
    assert department["group"]["code"] == "G"
    for url, code in (("departments", "G"), ("department-groups", "IT")):
        taken = await admin.create(f"/admin/{url}", json={"code": code, "name": "Khác"})
        assert (taken.status_code, error_code(taken)) == (409, "ERR-ADM-007")
    for code in ("COMPANY", "it", "A B", ""):
        bad = await admin.create("/admin/departments", json={"code": code, "name": "X"})
        assert bad.status_code == 422, code

    group_url, url = (
        f"/admin/department-groups/{group['id']}",
        f"/admin/departments/{department['id']}",
    )
    busy = await admin.patch(group_url, json={"isActive": False})
    assert (busy.status_code, error_code(busy)) == (409, "ERR-ADM-008")
    employee = await world.employee()
    assert (await admin.patch(url, json={"isActive": False})).status_code == 409
    await admin.post(f"/admin/users/{employee.id}/deactivate")
    closed = await admin.patch(url, json={"isActive": False, "groupId": None})
    assert (closed.json()["data"]["isActive"], closed.json()["data"]["group"]) == (False, None)
    assert (await admin.patch(group_url, json={"isActive": False})).status_code == 200
    assert (await admin.patch(url, json={"groupId": group["id"]})).status_code == 422
    assert (
        await admin.patch(f"/admin/departments/{uuid4()}", json={"name": "X"})
    ).status_code == 404
    found = await admin.get("/admin/departments?isActive=false&q=cn")
    assert found.json()["meta"]["total"] == 1


async def test_group_and_department_cannot_take_one_code_together(world: World) -> None:
    admin = await _admin(world)
    responses = await asyncio.gather(
        admin.create("/admin/departments", json={"code": "X", "name": "X"}),
        admin.create("/admin/department-groups", json={"code": "X", "name": "X"}),
    )
    assert sorted(r.status_code for r in responses) == [201, 409]


@pytest.mark.parametrize(
    ("key", "value", "status"),
    [
        ("k_anonymity_threshold", 8, 200),
        ("k_anonymity_threshold", 4, 422),
        ("k_anonymity_threshold", "5", 422),
        ("k_anonymity_threshold", True, 422),
        ("dear_little_me_image_ttl_seconds", 901, 422),
        ("email_digest_times", ["13:30", "08:00"], 422),
        ("email_digest_times", ["07:00"], 200),
        ("working_hours", {"days": [1]}, 422),
        ("sos_ai_confirm_timeout_action", "SEND_TO_PSYCHOLOGIST", 409),
        ("khong_co", 1, 404),
    ],
)
async def test_system_configs(world: World, key: str, value: Any, status: int) -> None:
    admin = await _admin(world)
    url = f"/admin/system-configs/{key}"
    for _ in range(2):
        response = await admin.put(url, json={"value": value})
        assert response.status_code == status, response.text
    assert len(await world.audit("SYSTEM_CONFIG_CHANGED")) == (1 if status == 200 else 0)
    listed = (await admin.get("/admin/system-configs?limit=100")).json()["data"]
    assert {item["key"] for item in listed} == REGISTRY.keys()
    if status == 200:
        assert next(i["value"] for i in listed if i["key"] == key) == value


async def test_hotlines(world: World) -> None:
    admin, guest = await _admin(world), world.anonymous()
    first, second = (await admin.get("/admin/sos-hotlines")).json()["data"]
    assert first["phone"] == "115"
    assert (
        await admin.patch(f"/admin/sos-hotlines/{first['id']}", json={"isActive": False})
    ).is_success
    last = await admin.patch(f"/admin/sos-hotlines/{second['id']}", json={"isActive": False})
    assert (last.status_code, error_code(last)) == (409, "ERR-ADM-010")
    body = {"label": "Mới", "phone": "1800 1234", "sortOrder": 0}
    assert (await admin.create("/admin/sos-hotlines", json=body)).status_code == 201
    shown = (await guest.get("/public/sos-hotlines")).json()["data"]
    assert [h["phone"] for h in shown["hotlines"]] == ["1800 1234", second["phone"]]
    assert "không theo dõi 24/7" in shown["workingHoursNotice"]
    for bad in ({"phone": "javascript:alert(1)"}, {"infoUrl": "javascript:alert(1)"}):
        response = await admin.create("/admin/sos-hotlines", json=body | bad)
        assert response.status_code == 422, bad


async def test_parallel_disabling_keeps_one_hotline(world: World) -> None:
    admin = await _admin(world)
    items = (await admin.get("/admin/sos-hotlines")).json()["data"]
    urls = [f"/admin/sos-hotlines/{item['id']}" for item in items]
    responses = await asyncio.gather(*(admin.patch(u, json={"isActive": False}) for u in urls))
    assert sorted(r.status_code for r in responses) == [200, 409]


async def test_seeding_again_keeps_admin_changes(world: World) -> None:
    admin = await _admin(world)
    await admin.put("/admin/system-configs/k_anonymity_threshold", json={"value": 9})
    count = "SELECT (SELECT count(*) FROM system_configs) + (SELECT count(*) FROM sos_hotlines)"
    before = await world.database.value(count)
    async with world.container.session_factory() as db:
        await seed_defaults(db)
    assert await world.database.value(count) == before
    saved = "SELECT config_value::text FROM system_configs WHERE config_key='k_anonymity_threshold'"
    assert await world.database.value(saved) == "9"
