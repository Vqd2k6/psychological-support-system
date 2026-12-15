"""Ngân hàng câu luận quẻ (FR-GAME-03, FR-ADM-05)."""

import asyncio
from typing import Any

import pytest

from app.core.auth import Role
from app.modules.games.public import seed_fortune_quotes
from tests.support import Api, World, error_code

ADMIN = "/admin/fortune-quotes"


@pytest.fixture
async def admin(world: World) -> Api:
    async with world.container.session_factory() as db:
        await seed_fortune_quotes(db)
    return await world.login_as(await world.user(Role.ADMIN))


async def _group(admin: Api, number: int) -> list[dict[str, Any]]:
    response = await admin.get(ADMIN, params={"groupNumber": number, "limit": 100})
    assert response.status_code == 200, response.text
    return list(response.json()["data"])


async def test_employees_see_only_active_quotes(world: World, admin: Api) -> None:
    employee = await world.login_as(await world.employee())
    everything = (await employee.get("/games/fortune/quotes")).json()["data"]
    assert len(everything) == 46
    assert {quote["groupNumber"] for quote in everything} == {1, 2, 3, 4}

    target = (await _group(admin, 3))[0]
    assert (await admin.patch(f"{ADMIN}/{target['id']}", json={"isActive": False})).is_success
    visible = (await employee.get("/games/fortune/quotes")).json()["data"]

    assert len(visible) == 45
    assert target["id"] not in {quote["id"] for quote in visible}
    assert set(visible[0]) == {"id", "groupNumber", "content"}


async def test_admin_adds_edits_and_filters_quotes(world: World, admin: Api) -> None:
    created = await admin.create(ADMIN, json={"groupNumber": 2, "content": "  Câu mới.  "})
    assert created.status_code == 201, created.text
    quote = created.json()["data"]
    assert (quote["content"], quote["isActive"]) == ("Câu mới.", True)

    edited = await admin.patch(f"{ADMIN}/{quote['id']}", json={"content": "Câu đã sửa."})
    assert edited.json()["data"]["content"] == "Câu đã sửa."
    page = (await admin.get(ADMIN, params={"groupNumber": 2, "limit": 5})).json()
    assert page["meta"]["total"] == 15
    assert len(await world.audit("FORTUNE_QUOTE_CREATED")) == 1
    [updated] = await world.audit("FORTUNE_QUOTE_UPDATED")
    assert "content" in str(updated)

    for body in ({"groupNumber": 5, "content": "x"}, {"groupNumber": 1, "content": "x" * 301}):
        assert (await admin.create(ADMIN, json=body)).status_code == 422
    assert (await admin.patch(f"{ADMIN}/{quote['id']}", json={"content": None})).status_code == 422
    missing = await admin.patch(f"{ADMIN}/{quote['id'][:-4]}0000", json={"isActive": False})
    assert error_code(missing) == "ERR-COMMON-404"


async def test_the_last_active_quote_of_a_group_stays(world: World, admin: Api) -> None:
    *rest, first, second = await _group(admin, 4)
    for quote in rest:
        assert (await admin.patch(f"{ADMIN}/{quote['id']}", json={"isActive": False})).is_success

    # Hai Quản trị tắt hai câu cuối cùng cùng một lúc: chỉ một người được.
    responses = await asyncio.gather(
        admin.patch(f"{ADMIN}/{first['id']}", json={"isActive": False}),
        admin.patch(f"{ADMIN}/{second['id']}", json={"isActive": False}),
    )

    assert sorted(response.status_code for response in responses) == [200, 409]
    [refused] = [r for r in responses if r.status_code == 409]
    assert error_code(refused) == "ERR-GAME-010"
    [left] = [quote for quote in await _group(admin, 4) if quote["isActive"]]
    moved = await admin.patch(f"{ADMIN}/{left['id']}", json={"groupNumber": 1})
    assert error_code(moved) == "ERR-GAME-010"
    # Sửa chữ của câu cuối thì vẫn được.
    assert (await admin.patch(f"{ADMIN}/{left['id']}", json={"content": "Mới"})).is_success
