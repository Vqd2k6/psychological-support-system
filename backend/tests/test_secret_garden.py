"""Khu vườn bí mật: ẩn danh, bộ lọc, hạn mức, rạn, hái, báo cáo (FR-GAME-04, D21, D24, D48, D51)."""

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

    async def plant(
        self,
        text: str = "Hôm nay mình đã làm xong một việc khó.",
        *,
        kind: str = "TULIP",
        x: float = 0.5,
        y: float = 0.5,
    ) -> httpx.Response:
        body = {"flowerType": kind, "content": text, "x": x, "y": y}
        return await self.api.create(f"{GARDEN}/flowers", json=body)

    async def planted(self, text: str = "Một ngày bình yên.") -> str:
        response = await self.plant(text)
        assert response.status_code == 201, response.text
        flower_id: str = response.json()["data"]["id"]
        return flower_id

    async def reef(self) -> list[dict[str, Any]]:
        response = await self.api.get(f"{GARDEN}/reef")
        assert response.status_code == 200, response.text
        flowers: list[dict[str, Any]] = response.json()["data"]["flowers"]
        return flowers

    async def pick(self, flower_id: str) -> httpx.Response:
        return await self.api.post(f"{GARDEN}/flowers/{flower_id}/pick")

    async def picked(self, flower_id: str) -> dict[str, Any]:
        response = await self.pick(flower_id)
        assert response.status_code == 200, response.text
        flower: dict[str, Any] = response.json()["data"]
        return flower

    async def basket(self) -> dict[str, Any]:
        response = await self.api.get(f"{GARDEN}/my-picks")
        assert response.status_code == 200, response.text
        found: dict[str, Any] = response.json()
        return found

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


async def test_planting_shows_on_the_reef_in_my_history_and_the_counter(
    people: list[Person],
) -> None:
    alice = people[0]

    created = await alice.plant(kind="SEA_LILY", x=0.25, y=0.75)
    assert created.status_code == 201
    flower = created.json()["data"]
    assert (flower["status"], flower["replyCount"], flower["picked"]) == ("VISIBLE", 0, False)
    assert flower["flowerType"] == "SEA_LILY"

    history = (await alice.api.get(f"{GARDEN}/my-flowers")).json()
    assert history["meta"]["total"] == 1
    assert history["data"][0]["id"] == flower["id"]
    mine = [item for item in await alice.reef() if not item["isSeed"]]
    assert mine == [
        {
            "id": flower["id"],
            "flowerType": "SEA_LILY",
            "x": 0.25,
            "y": 0.75,
            "mine": True,
            "isSeed": False,
        }
    ]
    stats = await alice.stats()
    assert stats == {
        "bloomingCount": 1,
        "flowersLeftToday": 2,
        "picksLeftToday": 3,
        "repliesLeftToday": 10,
        "canReport": True,
    }


@pytest.mark.parametrize(
    "body",
    [
        {"x": 1.2, "y": 0.5},
        {"x": 0.5, "y": -0.1},
        {"y": 0.5},
        {"x": 0.5, "y": 0.5, "flowerType": "ROSE"},
    ],
)
async def test_a_flower_needs_a_known_kind_and_a_place_on_the_reef(
    people: list[Person], body: dict[str, Any]
) -> None:
    sent = {"flowerType": "KELP", "content": "Một bông hoa.", **body}
    response = await people[0].api.create(f"{GARDEN}/flowers", json=sent)
    assert error_code(response) == "ERR-COMMON-422"


@pytest.mark.parametrize(
    ("text", "code"),
    [
        ("Mình muốn tự tử cho xong.", "ERR-GAME-007"),
        ("Sếp đúng là đồ ngu ngốc.", "ERR-GAME-006"),
        ("cc", "ERR-GAME-006"),
        ("đmm", "ERR-GAME-006"),
        ("dit me mày", "ERR-GAME-006"),
        ("Ai cần thì gọi mình 0901 234 567 nhé.", "ERR-GAME-006"),
        ("Viết cho mình ở ban.an@gmail.com", "ERR-GAME-006"),
    ],
)
async def test_the_filter_blocks_without_storing_or_spending(
    world: World, people: list[Person], text: str, code: str
) -> None:
    alice, bob = people[0], people[1]
    flower_id = await bob.planted()
    await alice.picked(flower_id)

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


# ---- rạn và hái hoa ----


async def test_the_reef_shows_where_flowers_grow_but_not_their_words(
    world: World, people: list[Person]
) -> None:
    alice, bob, carol = people[0], people[1], people[2]
    alices = await alice.planted("Lời của Alice")
    bobs = (await bob.plant("Lời của Bob", kind="PEARL", x=0.9, y=0.1)).json()["data"]["id"]

    reef = await carol.reef()
    assert {item["id"]: item["mine"] for item in reef} == {alices: False, bobs: False}
    assert {k for item in reef for k in item} == {"id", "flowerType", "x", "y", "mine", "isSeed"}
    assert next(item for item in reef if item["id"] == bobs)["flowerType"] == "PEARL"
    assert {item["id"]: item["mine"] for item in await alice.reef()} == {alices: True, bobs: False}

    # Người đã nghỉ việc: hoa không còn trên rạn và không được đếm.
    await world.database.run("UPDATE users SET status = 'DEACTIVATED' WHERE id = $1", bob.user.id)
    assert [item["id"] for item in await carol.reef()] == [alices]
    assert (await carol.stats())["bloomingCount"] == 1
    assert (await carol.pick(bobs)).status_code == 404


async def test_a_picked_flower_leaves_the_reef_for_everyone(people: list[Person]) -> None:
    alice, bob, carol = people[0], people[1], people[2]
    flower_id = await alice.planted("Hôm nay mình hơi mệt nhưng vẫn ổn.")

    # Hoa của chính mình không hái được.
    assert error_code(await alice.pick(flower_id)) == "ERR-COMMON-404"
    picked = await bob.picked(flower_id)
    assert picked["content"] == "Hôm nay mình hơi mệt nhưng vẫn ổn."
    assert (picked["isSeed"], picked["sampleReply"]) == (False, None)

    assert flower_id not in {item["id"] for item in await carol.reef()}
    assert flower_id not in {item["id"] for item in await bob.reef()}
    assert flower_id not in {item["id"] for item in await alice.reef()}
    assert error_code(await carol.pick(flower_id)) == "ERR-COMMON-404"
    # Hái lại bông mình đã hái: vẫn đọc được, không tốn thêm lượt.
    assert (await bob.picked(flower_id))["content"] == picked["content"]
    assert (await bob.stats())["picksLeftToday"] == 2
    assert (await carol.stats())["bloomingCount"] == 0

    [mine] = (await alice.api.get(f"{GARDEN}/my-flowers")).json()["data"]
    assert (mine["picked"], mine["status"]) == (True, "VISIBLE")
    basket = await bob.basket()
    assert basket["meta"]["total"] == 1
    assert basket["data"][0]["id"] == flower_id
    assert basket["data"][0]["content"] == picked["content"]
    assert (await carol.basket())["meta"]["total"] == 0


async def test_racing_pickers_share_nothing(people: list[Person]) -> None:
    alice = people[0]
    flower_id = await alice.planted()

    responses = await asyncio.gather(*(person.pick(flower_id) for person in people[1:]))

    assert sorted(r.status_code for r in responses) == [200, 404, 404, 404]


async def test_three_picks_a_day(world: World, people: list[Person]) -> None:
    alice = people[0]
    # 16:30 UTC là 23:30 giờ Việt Nam.
    world.clock.freeze(datetime(2026, 3, 1, 16, 30, tzinfo=UTC))
    flowers = [await person.planted() for person in people[1:]]
    for flower_id in flowers[:3]:
        await alice.picked(flower_id)

    blocked = await alice.pick(flowers[3])
    assert error_code(blocked) == "ERR-GAME-004"
    assert detail_codes(blocked) == {"DAILY_PICK_LIMIT"}
    assert (await alice.stats())["picksLeftToday"] == 0
    # Đã hết lượt vẫn đọc lại được bông đã hái.
    assert (await alice.pick(flowers[0])).status_code == 200

    world.clock.advance(hours=1)
    assert (await alice.pick(flowers[3])).status_code == 200


async def test_seed_flowers_fill_an_empty_reef_but_cannot_be_touched(
    people: list[Person],
) -> None:
    alice = people[0]
    seeds = await alice.reef()
    assert len(seeds) == 3
    assert all(item["isSeed"] and not item["mine"] for item in seeds)

    seed = await alice.picked(seeds[0]["id"])
    assert seed["isSeed"] is True
    assert seed["sampleReply"]
    assert (await alice.stats())["picksLeftToday"] == 3
    assert len(await alice.reef()) == 3

    url = f"{GARDEN}/flowers/{seed['id']}"
    assert (await alice.api.put(f"{url}/heart")).status_code == 404
    assert (await alice.reply(seed["id"])).status_code == 404
    assert (await alice.report(seed["id"])).status_code == 404

    # Có hoa thật để hái thì hoa mầm nhường chỗ.
    await people[1].planted()
    assert [item["isSeed"] for item in await alice.reef()] == [False]


# ---- tim, lời đáp, hộp thư ----


async def test_only_the_picker_hearts_once(people: list[Person]) -> None:
    alice, bob, carol = people[0], people[1], people[2]
    flower_id = await alice.planted()
    url = f"{GARDEN}/flowers/{flower_id}/heart"
    # Chưa ai hái thì chưa ai thả tim được.
    assert (await bob.api.put(url)).status_code == 404
    await bob.picked(flower_id)

    responses = await asyncio.gather(bob.api.put(url), bob.api.put(url))
    assert {r.status_code for r in responses} == {200}
    assert (await bob.api.put(url)).json()["data"] == {"heartCount": 1, "likedByMe": True}
    picked = await bob.picked(flower_id)
    assert (picked["heartCount"], picked["likedByMe"]) == (1, True)
    assert (await bob.basket())["data"][0]["likedByMe"] is True

    assert (await bob.api.delete(url)).json()["data"] == {"heartCount": 0, "likedByMe": False}
    assert (await bob.api.delete(url)).json()["data"] == {"heartCount": 0, "likedByMe": False}
    assert (await carol.api.put(url)).status_code == 404
    assert (await alice.api.put(url)).status_code == 404


async def test_one_reply_from_the_picker_reaches_the_authors_inbox(people: list[Person]) -> None:
    alice, bob, carol = people[0], people[1], people[2]
    flower_id = await alice.planted("Hôm nay mình hơi mệt nhưng vẫn ổn.")
    await bob.picked(flower_id)

    sent = await bob.reply(flower_id)
    assert sent.status_code == 201
    again = await bob.reply(flower_id, "Thêm một lời nữa.")
    assert error_code(again) == "ERR-GAME-004"
    assert detail_codes(again) == {"ALREADY_REPLIED"}
    assert (await carol.reply(flower_id)).status_code == 404
    assert (await alice.reply(flower_id)).status_code == 404

    received = await alice.inbox("RECEIVED")
    assert received["meta"]["total"] == 1
    [item] = received["data"]
    assert item["content"] == "Cảm ơn bạn đã chia sẻ."
    assert item["flowerExcerpt"] == "Hôm nay mình hơi mệt nhưng vẫn ổn."
    assert (await bob.inbox("SENT"))["data"][0]["id"] == item["id"]
    assert (await bob.inbox("RECEIVED"))["meta"]["total"] == 0
    assert (await bob.picked(flower_id))["repliedByMe"] is True
    assert (await bob.basket())["data"][0]["repliedByMe"] is True
    history = (await alice.api.get(f"{GARDEN}/my-flowers")).json()["data"]
    assert history[0]["replyCount"] == 1


async def test_reply_limit_holds_under_racing_requests(world: World, people: list[Person]) -> None:
    await _set_config(world, "secret_garden_daily_reply_limit", 2)
    await _set_config(world, "secret_garden_daily_pick_limit", 4)
    alice = people[0]
    flowers = [await person.planted() for person in people[1:]]
    for flower_id in flowers:
        await alice.picked(flower_id)

    responses = await asyncio.gather(*(alice.reply(flower_id) for flower_id in flowers))

    assert sorted(r.status_code for r in responses) == [201, 201, 429, 429]
    assert (await alice.stats())["repliesLeftToday"] == 0


async def test_only_the_author_deletes_a_flower(people: list[Person]) -> None:
    alice, bob, carol = people[0], people[1], people[2]
    flower_id = await alice.planted()
    picked_id = await alice.planted("Bông đã có người hái")
    await carol.picked(picked_id)
    url = f"{GARDEN}/flowers/{flower_id}"

    assert error_code(await bob.api.delete(url)) == "ERR-COMMON-404"
    assert (await alice.api.delete(url)).status_code == 204
    assert (await alice.api.delete(url)).status_code == 204
    assert (await alice.api.delete(f"{GARDEN}/flowers/{picked_id}")).status_code == 204
    assert (await alice.api.get(f"{GARDEN}/my-flowers")).json()["meta"]["total"] == 0
    assert all(item["isSeed"] for item in await bob.reef())
    assert (await bob.stats())["bloomingCount"] == 0
    # Bông đã hái cũng rời giỏ của người hái.
    assert (await carol.basket())["meta"]["total"] == 0


# ---- báo cáo ----


async def test_one_report_from_the_reader_hides_a_flower_or_a_reply(
    people: list[Person],
) -> None:
    alice, bob, carol, erin = people[0], people[1], people[2], people[4]
    flower_id = await alice.planted()

    # Chỉ người đã hái đọc được bông hoa, nên chỉ người đó báo cáo được (D51).
    assert (await carol.report(flower_id)).status_code == 404
    await bob.picked(flower_id)
    assert (await carol.report(flower_id)).status_code == 404
    first = await bob.report(flower_id)
    assert first.status_code == 201
    assert set(first.json()["data"]) == {"targetType", "targetId", "reportedAt"}
    repeat = await bob.report(flower_id)
    assert repeat.status_code == 200
    assert repeat.json() == first.json()

    [mine] = (await alice.api.get(f"{GARDEN}/my-flowers")).json()["data"]
    assert mine["status"] == "AUTO_HIDDEN"
    assert (await bob.basket())["meta"]["total"] == 0
    assert (await bob.pick(flower_id)).status_code == 404

    # Lời đáp: chỉ người nhận báo cáo được, và một báo cáo là ẩn (D48).
    erins = await erin.planted()
    await bob.picked(erins)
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
    await _set_config(world, "secret_garden_daily_pick_limit", 10)
    alice, bob, carol = people[0], people[1], people[2]
    flowers = [await alice.planted(f"Hoa số {n}") for n in range(3)]
    other = await carol.planted()
    for flower_id in [*flowers, other]:
        await bob.picked(flower_id)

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
    await _set_config(world, "secret_garden_daily_pick_limit", 10)
    async with world.container.session_factory() as db:
        await seed_keywords(db)
    reporter_user = await world.employee()
    reporter = Person(reporter_user, await world.login_as(reporter_user))
    authors = []
    for _ in range(6):
        user = await world.employee()
        authors.append(Person(user, await world.login_as(user)))
    flowers = [await author.planted() for author in authors]
    for flower_id in flowers:
        await reporter.picked(flower_id)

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


async def test_no_response_reveals_who_wrote_picked_or_reported(
    world: World, people: list[Person]
) -> None:
    alice, bob = people[0], people[1]
    flower_id = await alice.planted()
    responses = [
        await alice.plant("Thêm một bông."),
        await bob.api.get(f"{GARDEN}/reef"),
        await bob.pick(flower_id),
        await bob.reply(flower_id),
        await bob.api.get(f"{GARDEN}/stats"),
        await bob.api.put(f"{GARDEN}/flowers/{flower_id}/heart"),
        await bob.api.get(f"{GARDEN}/my-picks"),
        await alice.api.get(f"{GARDEN}/reef"),
        await alice.api.get(f"{GARDEN}/my-flowers"),
        await alice.api.get(f"{GARDEN}/my-inbox"),
        await bob.api.get(f"{GARDEN}/my-inbox", params={"box": "SENT"}),
        await bob.report(flower_id),
        await bob.report(flower_id),
    ]
    people_ids = {str(p.user.id) for p in people}
    for response in responses:
        assert response.status_code < 300, response.text
        keys = {k.lower() for k in _keys(response.json())}
        assert not any(
            "author" in k or "reporter" in k or "user" in k or "pickedby" in k for k in keys
        ), keys
        assert not any(person in response.text for person in people_ids)


async def test_wipe_removes_every_trace_and_fixes_heart_counts(
    world: World, people: list[Person]
) -> None:
    alice, bob = people[0], people[1]
    alices = await alice.planted()
    bobs = await bob.planted()
    await bob.picked(alices)
    await alice.picked(bobs)
    await bob.reply(alices)
    await alice.reply(bobs)
    await alice.api.put(f"{GARDEN}/flowers/{bobs}/heart")
    await bob.api.put(f"{GARDEN}/flowers/{alices}/heart")
    await bob.report(alices)
    for flower_id in [await alice.planted(f"Hoa {n}") for n in range(2)]:
        await bob.picked(flower_id)
        await bob.report(flower_id)
    assert await _rows(world, "report_restrictions") == 1

    async with world.container.session_factory() as db, db.begin():
        await wipe_user(db, alice.user.id)

    for table, column in (
        ("secret_garden_flowers", "author_id"),
        ("secret_garden_flowers", "picked_by"),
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
    [row] = await world.database.run(
        "SELECT heart_count, picked_at FROM secret_garden_flowers WHERE id = $1", UUID(bobs)
    )
    # Bông của Bob vẫn là đã hái, chỉ không còn biết ai hái.
    assert row["heart_count"] == 0
    assert row["picked_at"] is not None
    assert all(item["isSeed"] for item in await bob.reef())
