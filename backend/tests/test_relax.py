"""Thư giãn, chứng chỉ và lượt chơi (FR-RLX-01, 02; BR-GAME-03)."""

import asyncio
from datetime import UTC, datetime
from uuid import uuid4

from app.core.auth import Role
from tests.support import World, error_code

URL = "/relax/certificates"


async def _events(world: World, event: str) -> list[str]:
    rows = await world.database.run(
        "SELECT metadata_codes::text AS codes FROM anonymized_stat_events "
        "WHERE event_type = $1 ORDER BY seq",
        event,
    )
    return [row["codes"] for row in rows]


async def test_one_certificate_per_activity_per_vietnam_day(world: World) -> None:
    client = await world.login_as(await world.employee())
    # 23:30 UTC ngày 1 là 06:30 ngày 2 theo giờ Việt Nam.
    world.clock.freeze(datetime(2026, 3, 1, 23, 30, tzinfo=UTC))

    first = await client.create(URL, json={"activityType": "WATER"})
    again = await client.create(URL, json={"activityType": "WATER"})
    breath = await client.create(URL, json={"activityType": "BREATH"})
    move = await client.create(URL, json={"activityType": "MOVE"})
    # Chứng chỉ cũ vẫn được hỗ trợ tương thích ngược trên API.
    legacy = await client.create(URL, json={"activityType": "SENSES"})

    assert (
        first.status_code,
        again.status_code,
        breath.status_code,
        move.status_code,
        legacy.status_code,
    ) == (201, 200, 201, 201, 201)
    assert first.json()["data"]["completedDate"] == "2026-03-02"
    assert again.json()["data"] == first.json()["data"]
    listed = (await client.get(URL)).json()
    assert listed["meta"]["total"] == 4
    assert [item["activityType"] for item in listed["data"]] == [
        "SENSES",
        "MOVE",
        "BREATH",
        "WATER",
    ]
    assert await _events(world, "RELAX_DONE") == [
        '{"activityType": "WATER"}',
        '{"activityType": "BREATH"}',
        '{"activityType": "MOVE"}',
        '{"activityType": "SENSES"}',
    ]


async def test_same_key_replays_the_first_answer(world: World) -> None:
    client = await world.login_as(await world.employee())
    key = uuid4()

    first = await client.create(URL, key=key, json={"activityType": "WRITING"})
    replay = await client.create(URL, key=key, json={"activityType": "WRITING"})
    reused = await client.create(URL, key=key, json={"activityType": "BREATH"})

    assert (first.status_code, replay.status_code) == (201, 201)
    assert replay.json() == first.json()
    assert error_code(reused) == "ERR-COMMON-409"


async def test_delete_removes_only_my_history_and_does_not_count_twice(world: World) -> None:
    mine = await world.login_as(await world.employee())
    theirs = await world.login_as(await world.employee())
    for client in (mine, theirs):
        await client.create(URL, json={"activityType": "BREATH"})

    assert (await mine.delete(URL)).status_code == 204
    assert (await mine.get(URL)).json()["meta"]["total"] == 0
    assert (await theirs.get(URL)).json()["meta"]["total"] == 1
    # Làm lại sau khi xóa thì có chứng chỉ mới nhưng thống kê không đếm thêm.
    assert (await mine.create(URL, json={"activityType": "BREATH"})).status_code == 201
    assert len(await _events(world, "RELAX_DONE")) == 2


async def test_a_game_counts_once_a_day_even_when_requests_race(world: World) -> None:
    client = await world.login_as(await world.employee())
    world.clock.freeze(datetime(2026, 3, 2, 3, 0, tzinfo=UTC))

    responses = await asyncio.gather(
        *(client.post("/games/plays", json={"game": "FORTUNE"}) for _ in range(4))
    )
    await client.post("/games/plays", json={"game": "MINI_GARDEN"})
    assert {r.status_code for r in responses} == {204}
    assert len(await _events(world, "GAME_PLAYED")) == 2

    world.clock.advance(days=1)
    await client.post("/games/plays", json={"game": "FORTUNE"})
    assert len(await _events(world, "GAME_PLAYED")) == 3


async def test_plays_reject_unknown_games_and_other_roles(world: World) -> None:
    employee = await world.login_as(await world.employee())
    manager = await world.login_as(await world.user(Role.MANAGER))

    unknown = await employee.post("/games/plays", json={"game": "CHESS"})
    assert error_code(unknown) == "ERR-COMMON-422"
    assert (await manager.get(URL)).status_code == 403
