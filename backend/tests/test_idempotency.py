"""Header Idempotency-Key (docs/10 mục 3.1)."""

import asyncio
from uuid import uuid4

from app.core import idempotency
from app.core.auth import Role
from tests.support import World, detail_codes, error_code

URL = "/admin/departments"
BODY = {"code": "IT", "name": "Công nghệ"}


async def test_same_key_returns_the_first_result(world: World) -> None:
    admin, key = await world.login_as(await world.admin()), uuid4()
    first, second = [await admin.create(URL, key, json=BODY) for _ in range(2)]
    assert first.status_code == second.status_code == 201
    assert first.json() == second.json()
    assert first.headers.get("location") == second.headers.get("location")
    assert len(await world.audit("DEPARTMENT_CREATED")) == 1
    stored = await world.database.value("SELECT response_body_encrypted FROM idempotency_keys")
    assert "Công nghệ" not in stored


async def test_same_key_with_other_content_conflicts(world: World) -> None:
    admin, key = await world.login_as(await world.admin()), uuid4()
    await admin.create(URL, key, json=BODY)
    response = await admin.create(URL, key, json=BODY | {"name": "Khác"})
    assert (response.status_code, detail_codes(response)) == (409, {"KEY_REUSED"})


async def test_parallel_requests_create_once(world: World) -> None:
    admin, key = await world.login_as(await world.admin()), uuid4()
    responses = await asyncio.gather(*(admin.create(URL, key, json=BODY) for _ in range(6)))
    assert {r.status_code for r in responses} == {201}
    assert len({r.text for r in responses}) == 1
    assert await world.database.value("SELECT count(*) FROM departments") == 1


async def test_failure_does_not_use_up_the_key(world: World) -> None:
    admin, key = await world.login_as(await world.admin()), uuid4()
    await world.department("IT")
    assert (await admin.create(URL, key, json=BODY)).status_code == 409
    await world.database.run("DELETE FROM departments")
    assert (await admin.create(URL, key, json=BODY)).status_code == 201


async def test_keys_are_separate_per_user_and_path(world: World) -> None:
    key = uuid4()
    for code in ("A", "B"):
        admin = await world.login_as(await world.admin())
        response = await admin.create(URL, key, json={"code": code, "name": code})
        assert response.json()["data"]["code"] == code
    people = [await world.user(Role.ADMIN, "PENDING") for _ in range(2)]
    results = [await admin.create(f"/admin/users/{p.id}/invitations", key) for p in people]
    # Cùng key cho hai người khác nhau là hai nội dung khác nhau.
    assert [r.status_code for r in results] == [201, 409]


async def test_missing_or_malformed_key(world: World) -> None:
    admin = await world.login_as(await world.admin())
    for headers in ({}, {"Idempotency-Key": "khong-phai-uuid"}):
        response = await admin.post(URL, json=BODY, headers=headers)
        assert (response.status_code, error_code(response)) == (400, "ERR-COMMON-400")


async def test_keys_expire_after_24_hours(world: World) -> None:
    admin, key = await world.login_as(await world.admin()), uuid4()
    await admin.create(URL, key, json=BODY)
    age = "UPDATE idempotency_keys SET created_at = now() - interval '25 hours'"
    await world.database.run(age)
    assert (await admin.create(URL, key, json=BODY | {"code": "HR"})).status_code == 201
    await world.database.run(age)
    async with world.container.session_factory() as db:
        assert await idempotency.purge_expired(db) == 1
