"""Quản trị từ cấm và câu hỏi mẫu (docs/07 mục 4, docs/08 mục 4.3)."""

from uuid import uuid4

from app.modules.safety.public import Channel, scan, seed_keywords
from tests.support import Api, World, error_code


async def _seeded_admin(world: World) -> Api:
    async with world.container.session_factory() as db:
        await seed_keywords(db)
    return await world.login_as(await world.admin())


async def _first(admin: Api, **query: object) -> dict[str, object]:
    found = await admin.get("/admin/banned-keywords", params={"limit": 100, **query})
    assert found.status_code == 200
    data: dict[str, object] = found.json()["data"][0]
    return data


async def test_seed_adds_missing_keywords_and_never_overwrites(world: World) -> None:
    admin = await _seeded_admin(world)
    total = await world.database.value("SELECT count(*) FROM banned_keywords")
    assert total > 100
    assert await world.database.value(
        "SELECT count(*) FROM banned_keywords WHERE group_number = 1 "
        "AND channels = ARRAY['AI_CHAT','ASSESSMENT','SECRET_GARDEN']"
    ) == await world.database.value("SELECT count(*) FROM banned_keywords WHERE group_number = 1")
    assert (
        await world.database.value(
            "SELECT count(*) FROM banned_keywords WHERE group_number > 1 "
            "AND channels <> ARRAY['SECRET_GARDEN']"
        )
        == 0
    )
    off = await _first(admin, groupNumber=2, q="ngu ngốc")
    await admin.patch(f"/admin/banned-keywords/{off['id']}", json={"isActive": False})
    async with world.container.session_factory() as db:
        await seed_keywords(db)
    assert await world.database.value("SELECT count(*) FROM banned_keywords") == total
    assert not (await _first(admin, groupNumber=2, q="ngu ngốc"))["isActive"]


async def test_list_filters(world: World) -> None:
    admin = await _seeded_admin(world)
    only = await admin.get("/admin/banned-keywords?groupNumber=1&limit=100&sort=-term")
    terms = [row["term"] for row in only.json()["data"]]
    assert terms == sorted(terms, reverse=True)
    assert "tự tử" in terms
    assert {row["groupNumber"] for row in only.json()["data"]} == {1}
    assert (await admin.get("/admin/banned-keywords?groupNumber=6")).status_code == 422
    assert (await admin.get("/admin/banned-keywords?q=zalo")).json()["meta"]["total"] == 1
    assert (await admin.get("/admin/banned-keywords?isActive=false")).json()["meta"]["total"] == 0


async def test_create_keyword_is_effective_at_once(world: World) -> None:
    admin = await _seeded_admin(world)
    key = uuid4()
    body = {"groupNumber": 1, "term": "  Hết  CÁCH rồi "}
    created = await admin.create("/admin/banned-keywords", key=key, json=body)
    assert created.status_code == 201
    data = created.json()["data"]
    assert data["term"] == "hết cách rồi"
    assert data["channels"] == ["AI_CHAT", "ASSESSMENT", "SECRET_GARDEN"]
    assert data["isActive"]
    assert (await admin.create("/admin/banned-keywords", key=key, json=body)).json() == (
        created.json()
    )
    async with world.container.session_factory() as db:
        assert (await scan(db, "tôi hết cách rồi", Channel.AI_CHAT)).group_number == 1
    taken = await admin.create("/admin/banned-keywords", json={**body, "term": "hết cách rồi"})
    assert (taken.status_code, error_code(taken)) == (409, "ERR-COMMON-409")
    for bad in (
        {"groupNumber": 2, "term": "xấu", "channels": ["AI_CHAT"]},
        {"groupNumber": 0, "term": "xấu"},
        {"groupNumber": 2, "term": ""},
        {"groupNumber": 2, "term": "x" * 151},
        {"groupNumber": 2, "term": "xấu", "channels": []},
        {"groupNumber": 2, "term": "xấu", "extra": 1},
    ):
        assert (await admin.create("/admin/banned-keywords", json=bad)).status_code == 422, bad
    garden = await admin.create("/admin/banned-keywords", json={"groupNumber": 2, "term": "tệ hại"})
    assert garden.json()["data"]["channels"] == ["SECRET_GARDEN"]
    assert garden.json()["data"]["matchUndiacritized"] is True


async def test_changing_a_group_one_keyword_needs_confirmation(world: World) -> None:
    admin = await _seeded_admin(world)
    row = await _first(admin, groupNumber=1, q="tự tử")
    url = f"/admin/banned-keywords/{row['id']}"
    for body in ({"isActive": False}, {"term": "tự tử rồi"}, {"channels": ["AI_CHAT"]}):
        refused = await admin.patch(url, json=body)
        assert (refused.status_code, error_code(refused)) == (409, "ERR-ADM-011"), body
        explicit = await admin.patch(url, json={**body, "confirmed": False})
        assert explicit.status_code == 409
    assert (await _first(admin, groupNumber=1, q="tự tử"))["isActive"] is True
    async with world.container.session_factory() as db:
        assert (await scan(db, "tôi tự tử", Channel.AI_CHAT)).group_number == 1

    off = await admin.patch(url, json={"isActive": False, "confirmed": True})
    assert off.status_code == 200
    assert off.json()["data"]["isActive"] is False
    async with world.container.session_factory() as db:
        assert (await scan(db, "tôi tự tử", Channel.AI_CHAT)).group_number is None
    # Bật lại làm hệ thống an toàn hơn nên không cần xác nhận.
    assert (await admin.patch(url, json={"isActive": True})).status_code == 200
    # Gửi lại đúng giá trị hiện tại không phải là thay đổi.
    assert (await admin.patch(url, json={"isActive": True})).status_code == 200
    audit = await world.audit("BANNED_KEYWORD_UPDATED")
    assert [row["category"] for row in audit] == ["ADMINISTRATION", "ADMINISTRATION"]
    assert "tự tử" not in str(audit)


async def test_other_groups_change_without_confirmation(world: World) -> None:
    admin = await _seeded_admin(world)
    row = await _first(admin, groupNumber=3, q="fuck")
    url = f"/admin/banned-keywords/{row['id']}"
    assert (await admin.patch(url, json={"isActive": False})).status_code == 200
    wrong = await admin.patch(url, json={"channels": ["AI_CHAT"]})
    assert wrong.status_code == 422
    assert (await admin.patch(url, json={})).status_code == 422
    assert (await admin.patch(url, json={"groupNumber": 1})).status_code == 422
    assert (
        await admin.patch(f"/admin/banned-keywords/{uuid4()}", json={"isActive": True})
    ).status_code == 404
    clash = await _first(admin, groupNumber=3, q="shit")
    same = await admin.patch(url, json={"term": "shit"})
    assert (same.status_code, error_code(same)) == (409, "ERR-COMMON-409"), clash


async def test_only_admin_manages_keywords_and_prompts(world: World) -> None:
    await _seeded_admin(world)
    for user in (await world.employee(), await world.psychologist()):
        other = await world.login_as(user)
        assert (await other.get("/admin/banned-keywords")).status_code == 403
        assert (await other.get("/admin/quick-prompts")).status_code == 403
        post = await other.create("/admin/banned-keywords", json={"groupNumber": 2, "term": "x"})
        assert post.status_code == 403
    assert (await world.anonymous().get("/admin/banned-keywords")).status_code == 401


async def test_quick_prompts(world: World) -> None:
    admin = await world.login_as(await world.admin())
    listed = await admin.get("/admin/quick-prompts")
    assert [row["topicCode"] for row in listed.json()["data"]] == [
        "WORKLOAD",
        "FATIGUE_HEALTH",
        "MOTIVATION",
        "ROLE_AUTONOMY",
        "RELATIONSHIP_ENV",
    ]
    created = await admin.create(
        "/admin/quick-prompts",
        json={
            "topicCode": "OTHER",
            "promptText": "Mình muốn kể về một chuyện khác.",
            "sortOrder": 0,
        },
    )
    assert created.status_code == 201
    prompt_id = created.json()["data"]["id"]
    assert created.json()["data"]["isActive"] is True
    off = await admin.patch(
        f"/admin/quick-prompts/{listed.json()['data'][0]['id']}", json={"isActive": False}
    )
    assert off.json()["data"]["isActive"] is False

    employee = await world.login_as(await world.employee())
    visible = await employee.get("/chat/quick-prompts")
    assert visible.json()["data"][0]["promptText"].startswith("Mình muố")
    assert len(visible.json()["data"]) == 5
    assert set(visible.json()["data"][0]) == {"id", "topicCode", "promptText"}
    assert (await admin.get("/chat/quick-prompts")).status_code == 403

    only_off = await admin.get("/admin/quick-prompts?isActive=false")
    assert only_off.json()["meta"]["total"] == 1
    for bad in (
        {"topicCode": "", "promptText": "x"},
        {"topicCode": "T" * 41, "promptText": "x"},
        {"topicCode": "T", "promptText": "x" * 301},
        {"topicCode": "T", "promptText": "x", "sortOrder": -1},
    ):
        assert (await admin.create("/admin/quick-prompts", json=bad)).status_code == 422
    assert (await admin.patch(f"/admin/quick-prompts/{prompt_id}", json={})).status_code == 422
    assert (
        await admin.patch(f"/admin/quick-prompts/{uuid4()}", json={"sortOrder": 1})
    ).status_code == 404
    assert len(await world.audit("QUICK_PROMPT_CREATED")) == 1
    assert len(await world.audit("QUICK_PROMPT_UPDATED")) == 1
