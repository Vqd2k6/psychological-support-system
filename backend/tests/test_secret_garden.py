"""Khu vườn bí mật (FR-GAME-04): ẩn danh, bộ lọc, hạn mức, báo cáo, khóa báo cáo (D21, D24, D48)."""

import asyncio
import json
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest

from app.modules.games.public import wipe_user
from app.modules.safety.public import seed_keywords
from tests.support import Api, User, World, detail_codes, error_code

GARDEN = "/games/secret-garden"


class Person:
    def __init__(self, user: User, api: Api) -> None:
        self.user, self.api = user, api

    async def plant(self, text: str = "Hôm nay mình đã làm xong một việc khó.") -> httpx.Response:
        return await self.api.create(
            f"{GARDEN}/flowers", json={"flowerType": "TULIP", "content": text}
        )

    async def planted(self, text: str = "Một ngày bình yên.") -> str:
        response = await self.plant(text)
        assert response.status_code == 201, response.text
        flower_id: str = response.json()["data"]["id"]
        return flower_id

    async def pick(self, after: str | None = None) -> dict[str, Any]:
        params = {"after": after} if after else None
        response = await self.api.get(f"{GARDEN}/flowers/random", params=params)
        assert response.status_code == 200, response.text
        flower: dict[str, Any] = response.json()["data"]
        return flower

    async def reply(self, flower_id: str, text: str = "Cảm ơn bạn đã chia sẻ.") -> httpx.Response:
        url = f"{GARDEN}/flowers/{flower_id}/replies"
        return await self.api.create(url, json={"content": text})

    async def report(self, target_id: str, target_type: str = "FLOWER") -> httpx.Response:
        body = {"targetType": target_type, "targetId": target_id, "reason": "SPAM"}
        return await self.api.create(f"{GARDEN}/reports", json=body)

    async def stats(self) -> dict[str, Any]:
        stats: dict[str, Any] = (await self.api.get(f"{GARDEN}/stats")).json()["data"]
        return stats

    async def inbox(self, box: str) -> dict[str, Any]:
        response = await self.api.get(f"{GARDEN}/my-inbox", params={"box": box})
        assert response.status_code == 200, response.text
        found: dict[str, Any] = response.json()
        return found


@pytest.fixture
async def people(world: World) -> list[Person]:
    async with world.container.session_factory() as db:
        await seed_keywords(db)
    found = []
    for _ in range(5):
        user = await world.employee()
        found.append(Person(user, await world.login_as(user)))
    return found


async def _rows(world: World, table: str) -> int:
    value: int = await world.database.value(f"SELECT count(*) FROM {table}")
    return value


async def _set_config(world: World, key: str, value: int) -> None:
    await world.database.run(
        "INSERT INTO system_configs (config_key, config_value) VALUES ($1, $2::jsonb) "
        "ON CONFLICT (config_key) DO UPDATE SET config_value = EXCLUDED.config_value",
        key,
        json.dumps(value),
    )


# ---- trồng hoa ----


async def test_planting_shows_in_my_history_and_the_counter(people: list[Person]) -> None:
    alice = people[0]

    created = await alice.plant()
    assert created.status_code == 201
    flower = created.json()["data"]
    assert flower["status"] == "VISIBLE"
    assert flower["replyCount"] == 0

    history = (await alice.api.get(f"{GARDEN}/my-flowers")).json()
    assert history["meta"]["total"] == 1
    assert history["data"][0]["id"] == flower["id"]
    stats = await alice.stats()
    assert stats == {
        "bloomingCount": 1,
        "flowersLeftToday": 2,
        "repliesLeftToday": 10,
        "canReport": True,
    }


@pytest.mark.parametrize(
    ("text", "code"),
    [
        ("Mình muốn tự tử cho xong.", "ERR-GAME-007"),
        ("Sếp đúng là đồ ngu ngốc.", "ERR-GAME-006"),
        ("Ai cần thì gọi mình 0901 234 567 nhé.", "ERR-GAME-006"),
        ("Viết cho mình ở ban.an@gmail.com", "ERR-GAME-006"),
    ],
)
async def test_the_filter_blocks_without_storing_or_spending(
    world: World, people: list[Person], text: str, code: str
) -> None:
    alice, bob = people[0], people[1]
    flower_id = await bob.planted()

    assert error_code(await alice.plant(text)) == code
    assert error_code(await alice.reply(flower_id, text)) == code

    assert await _rows(world, "secret_garden_flowers") == 1
    assert await _rows(world, "secret_garden_replies") == 0
    assert (
        await world.database.value(
            "SELECT count(*) FROM idempotency_keys WHERE user_id = $1", alice.user.id
        )
        == 0
    )
    # Nhóm 1 ở khu vườn không mở ca SOS và không báo Tâm lý viên.
    assert await _rows(world, "sos_escalations") == 0
    assert await _rows(world, "notifications") == 0
    stats = await alice.stats()
    assert (stats["flowersLeftToday"], stats["repliesLeftToday"]) == (3, 10)


async def test_daily_limit_resets_at_vietnam_midnight(world: World, people: list[Person]) -> None:
    alice = people[0]
    # 16:30 UTC là 23:30 giờ Việt Nam.
    world.clock.freeze(datetime(2026, 3, 1, 16, 30, tzinfo=UTC))
    first = await alice.planted()
    await alice.planted()
    await alice.planted()
    # Xóa hoa không trả lại lượt.
    assert (await alice.api.delete(f"{GARDEN}/flowers/{first}")).status_code == 204

    blocked = await alice.plant()
    assert error_code(blocked) == "ERR-GAME-004"
    assert detail_codes(blocked) == {"DAILY_LIMIT"}
    assert (await alice.stats())["flowersLeftToday"] == 0

    world.clock.advance(hours=1)
    assert (await alice.plant()).status_code == 201


async def test_racing_requests_cannot_pass_the_limit(people: list[Person]) -> None:
    alice = people[0]
    await alice.planted()
    await alice.planted()

    responses = await asyncio.gather(*(alice.plant() for _ in range(4)))

    assert sorted(r.status_code for r in responses) == [201, 429, 429, 429]


# ---- hái hoa ----


async def test_picking_only_returns_other_peoples_visible_flowers(
    world: World, people: list[Person]
) -> None:
    alice, bob, carol = people[0], people[1], people[2]
    alices = await alice.planted()
    bobs = await bob.planted()

    for _ in range(5):
        assert (await alice.pick())["id"] == bobs
    picked = await carol.pick()
    assert picked["isSeed"] is False
    assert picked["sampleReply"] is None

    # Đã báo cáo thì không gặp lại; còn mỗi hoa mầm.
    assert (await alice.report(bobs)).status_code == 201
    assert (await alice.pick())["isSeed"] is True

    # Người đã nghỉ việc: hoa không được hái và không được đếm.
    await world.database.run("UPDATE users SET status = 'DEACTIVATED' WHERE id = $1", bob.user.id)
    for _ in range(5):
        assert (await carol.pick())["id"] == alices
    assert (await carol.stats())["bloomingCount"] == 1


async def test_picking_avoids_the_flower_just_seen(people: list[Person]) -> None:
    alice, bob, carol = people[0], people[1], people[2]
    first, second = await bob.planted("Một"), await carol.planted("Hai")

    for _ in range(5):
        assert (await alice.pick(after=first))["id"] == second
    # Chỉ còn đúng bông vừa xem thì vẫn trả nó, không trả hoa mầm.
    await alice.report(second)
    assert (await alice.pick(after=first))["id"] == first


async def test_seed_flowers_fill_an_empty_garden_but_cannot_be_touched(
    people: list[Person],
) -> None:
    alice = people[0]
    seed = await alice.pick()
    assert seed["isSeed"] is True
    assert seed["sampleReply"]
    assert (await alice.pick(after=seed["id"]))["id"] != seed["id"]

    url = f"{GARDEN}/flowers/{seed['id']}"
    assert (await alice.api.put(f"{url}/heart")).status_code == 404
    assert (await alice.reply(seed["id"])).status_code == 404
    assert (await alice.report(seed["id"])).status_code == 404


# ---- tim, lời đáp, hộp thư ----


async def test_hearts_toggle_once_per_person(people: list[Person]) -> None:
    alice, bob, carol = people[0], people[1], people[2]
    flower_id = await alice.planted()
    url = f"{GARDEN}/flowers/{flower_id}/heart"

    responses = await asyncio.gather(bob.api.put(url), bob.api.put(url), carol.api.put(url))
    assert {r.status_code for r in responses} == {200}
    assert (await carol.api.put(url)).json()["data"] == {"heartCount": 2, "likedByMe": True}
    picked = await bob.pick()
    assert (picked["heartCount"], picked["likedByMe"]) == (2, True)

    assert (await bob.api.delete(url)).json()["data"] == {"heartCount": 1, "likedByMe": False}
    assert (await bob.api.delete(url)).json()["data"] == {"heartCount": 1, "likedByMe": False}
    # Không tự thả tim cho hoa của mình.
    assert (await alice.api.put(url)).status_code == 404


async def test_one_reply_per_flower_reaches_the_authors_inbox(people: list[Person]) -> None:
    alice, bob = people[0], people[1]
    flower_id = await alice.planted("Hôm nay mình hơi mệt nhưng vẫn ổn.")

    sent = await bob.reply(flower_id)
    assert sent.status_code == 201
    again = await bob.reply(flower_id, "Thêm một lời nữa.")
    assert error_code(again) == "ERR-GAME-004"
    assert detail_codes(again) == {"ALREADY_REPLIED"}
    assert (await alice.reply(flower_id)).status_code == 404

    received = await alice.inbox("RECEIVED")
    assert received["meta"]["total"] == 1
    [item] = received["data"]
    assert item["content"] == "Cảm ơn bạn đã chia sẻ."
    assert item["flowerExcerpt"] == "Hôm nay mình hơi mệt nhưng vẫn ổn."
    assert (await bob.inbox("SENT"))["data"][0]["id"] == item["id"]
    assert (await bob.inbox("RECEIVED"))["meta"]["total"] == 0
    assert (await bob.pick())["repliedByMe"] is True
    history = (await alice.api.get(f"{GARDEN}/my-flowers")).json()["data"]
    assert history[0]["replyCount"] == 1


async def test_reply_limit_holds_under_racing_requests(world: World, people: list[Person]) -> None:
    await _set_config(world, "secret_garden_daily_reply_limit", 2)
    alice = people[0]
    flowers = [await person.planted() for person in people[1:]]

    responses = await asyncio.gather(*(alice.reply(flower_id) for flower_id in flowers))

    assert sorted(r.status_code for r in responses) == [201, 201, 429, 429]
    assert (await alice.stats())["repliesLeftToday"] == 0


async def test_only_the_author_deletes_a_flower(people: list[Person]) -> None:
    alice, bob = people[0], people[1]
    flower_id = await alice.planted()
    url = f"{GARDEN}/flowers/{flower_id}"

    assert error_code(await bob.api.delete(url)) == "ERR-COMMON-404"
    assert (await alice.api.delete(url)).status_code == 204
    assert (await alice.api.delete(url)).status_code == 204
    assert (await alice.api.get(f"{GARDEN}/my-flowers")).json()["meta"]["total"] == 0
    assert (await bob.pick())["isSeed"] is True
    assert (await bob.stats())["bloomingCount"] == 0


# ---- báo cáo ----


async def test_three_people_hide_a_flower_and_one_report_hides_a_reply(
    people: list[Person],
) -> None:
    alice, bob, carol, dan, erin = people
    flower_id = await alice.planted()

    first = await bob.report(flower_id)
    assert first.status_code == 201
    assert set(first.json()["data"]) == {"targetType", "targetId", "reportedAt"}
    repeat = await bob.report(flower_id)
    assert repeat.status_code == 200
    assert repeat.json() == first.json()
    await carol.report(flower_id)
    assert (await dan.pick())["id"] == flower_id
    await dan.report(flower_id)

    assert (await erin.pick())["isSeed"] is True
    [mine] = (await alice.api.get(f"{GARDEN}/my-flowers")).json()["data"]
    assert mine["status"] == "AUTO_HIDDEN"

    # Lời đáp: chỉ người nhận báo cáo được, và một báo cáo là ẩn (D48).
    erins = await erin.planted()
    reply = (await bob.reply(erins)).json()["data"]
    assert (await carol.report(reply["id"], "REPLY")).status_code == 404
    assert (await bob.report(reply["id"], "REPLY")).status_code == 404
    assert (await erin.report(reply["id"], "REPLY")).status_code == 201
    assert (await erin.inbox("RECEIVED"))["meta"]["total"] == 0
    assert (await bob.inbox("SENT"))["data"][0]["status"] == "AUTO_HIDDEN"


async def test_own_content_and_unknown_ids_cannot_be_reported(people: list[Person]) -> None:
    alice = people[0]
    flower_id = await alice.planted()

    assert error_code(await alice.report(flower_id)) == "ERR-COMMON-404"
    assert error_code(await alice.report(str(uuid4()), "REPLY")) == "ERR-COMMON-404"


async def test_reporting_one_author_three_times_locks_reporting_for_seven_days(
    world: World, people: list[Person]
) -> None:
    alice, bob, carol = people[0], people[1], people[2]
    flowers = [await alice.planted(f"Hoa số {n}") for n in range(3)]
    other = await carol.planted()

    for flower_id in flowers:
        assert (await bob.report(flower_id)).status_code == 201
    # Báo cáo thứ ba vẫn được tính; từ lượt sau mới bị khóa, và không ai được báo.
    assert (await bob.stats())["canReport"] is False
    assert error_code(await bob.report(other)) == "ERR-GAME-005"
    assert await _rows(world, "notifications") == 0

    world.clock.advance(days=7, minutes=1)
    assert (await bob.stats())["canReport"] is True
    assert (await bob.report(other)).status_code == 201


async def test_five_reports_in_an_hour_lock_reporting(world: World) -> None:
    async with world.container.session_factory() as db:
        await seed_keywords(db)
    reporter_user = await world.employee()
    reporter = Person(reporter_user, await world.login_as(reporter_user))
    authors = []
    for _ in range(6):
        user = await world.employee()
        authors.append(Person(user, await world.login_as(user)))
    flowers = [await author.planted() for author in authors]

    for flower_id in flowers[:5]:
        assert (await reporter.report(flower_id)).status_code == 201
    assert error_code(await reporter.report(flowers[5])) == "ERR-GAME-005"


# ---- ẩn danh và xóa dữ liệu ----


def _keys(node: Any) -> set[str]:
    if isinstance(node, dict):
        return set(node) | {k for value in node.values() for k in _keys(value)}
    if isinstance(node, list):
        return {k for value in node for k in _keys(value)}
    return set()


async def test_no_response_reveals_who_wrote_or_reported(
    world: World, people: list[Person]
) -> None:
    alice, bob, carol = people[0], people[1], people[2]
    flower_id = await alice.planted()
    reply = await bob.reply(flower_id)
    report = await carol.report(flower_id)
    responses = [
        await alice.plant("Thêm một bông."),
        reply,
        report,
        await bob.api.get(f"{GARDEN}/stats"),
        await bob.api.get(f"{GARDEN}/flowers/random"),
        await bob.api.put(f"{GARDEN}/flowers/{flower_id}/heart"),
        await alice.api.get(f"{GARDEN}/my-flowers"),
        await alice.api.get(f"{GARDEN}/my-inbox"),
        await bob.api.get(f"{GARDEN}/my-inbox", params={"box": "SENT"}),
        await carol.report(flower_id),
    ]
    people_ids = {str(p.user.id) for p in people}
    for response in responses:
        assert response.status_code < 300, response.text
        keys = {k.lower() for k in _keys(response.json())}
        assert not any("author" in k or "reporter" in k or "user" in k for k in keys), keys
        assert not any(person in response.text for person in people_ids)


async def test_wipe_removes_every_trace_and_fixes_heart_counts(
    world: World, people: list[Person]
) -> None:
    alice, bob = people[0], people[1]
    alices = await alice.planted()
    bobs = await bob.planted()
    await bob.reply(alices)
    await alice.reply(bobs)
    await alice.api.put(f"{GARDEN}/flowers/{bobs}/heart")
    await bob.api.put(f"{GARDEN}/flowers/{alices}/heart")
    await bob.report(alices)
    for flower_id in [await alice.planted(f"Hoa {n}") for n in range(2)]:
        await bob.report(flower_id)
    assert await _rows(world, "report_restrictions") == 1

    async with world.container.session_factory() as db, db.begin():
        await wipe_user(db, alice.user.id)

    for table, column in (
        ("secret_garden_flowers", "author_id"),
        ("secret_garden_replies", "author_id"),
        ("secret_garden_hearts", "user_id"),
        ("secret_garden_reports", "reporter_id"),
        ("secret_garden_reports", "target_author_id"),
    ):
        count = await world.database.value(
            f"SELECT count(*) FROM {table} WHERE {column} = $1",
            alice.user.id,
        )
        assert count == 0, table
    # Báo cáo nhắm vào bài của người bị xóa cũng mất; khóa của Bob thì vẫn giữ.
    assert await _rows(world, "secret_garden_reports") == 0
    assert await _rows(world, "report_restrictions") == 1
    hearts = await world.database.value(
        "SELECT heart_count FROM secret_garden_flowers WHERE id = $1", UUID(bobs)
    )
    assert hearts == 0
