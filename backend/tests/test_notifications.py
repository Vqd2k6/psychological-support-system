"""Thông báo trong ứng dụng: đọc, đánh dấu đã đọc, và không đọc được của người khác."""

from uuid import UUID, uuid4

from app.core.auth import Role
from app.modules.notifications.public import NotificationPriority, add_notification
from tests.support import World, error_code


async def _notify(
    world: World,
    user_id: UUID,
    title: str = "Có thông báo",
    priority: NotificationPriority = NotificationPriority.NORMAL,
) -> str:
    async with world.container.session_factory() as db, db.begin():
        notification_id = add_notification(
            db, recipient_id=user_id, neutral_title=title, priority=priority
        )
    world.clock.advance(seconds=1)
    return str(notification_id)


async def test_list_shows_only_my_notifications_newest_first(world: World) -> None:
    me, other = await world.psychologist(), await world.psychologist()
    first = await _notify(world, me.id, "Một")
    second = await _notify(world, me.id, "Hai", priority=NotificationPriority.HIGH_SOS)
    await _notify(world, other.id, "Của người khác")
    api = await world.login_as(me)
    body = (await api.get("/notifications")).json()
    assert [item["id"] for item in body["data"]["items"]] == [second, first]
    assert body["data"]["unreadCount"] == 2
    assert body["meta"]["total"] == 2
    assert body["data"]["items"][0]["priority"] == "HIGH_SOS"
    assert body["data"]["items"][0]["targetRoute"] is None
    paged = (await api.get("/notifications?limit=1&page=2")).json()
    assert [item["id"] for item in paged["data"]["items"]] == [first]
    assert paged["data"]["unreadCount"] == 2
    assert (await api.get("/notifications?limit=101")).status_code == 422
    assert (await world.anonymous().get("/notifications")).status_code == 401


async def test_every_role_has_a_bell(world: World) -> None:
    for role in (Role.ADMIN, Role.PSYCHOLOGIST, Role.MANAGER):
        user = await world.user(role)
        assert (await (await world.login_as(user)).get("/notifications")).status_code == 200
    employee = await world.employee()
    assert (await (await world.login_as(employee)).get("/notifications")).status_code == 200


async def test_mark_one_read_and_unread(world: World) -> None:
    me = await world.psychologist()
    notification_id = await _notify(world, me.id)
    api = await world.login_as(me)
    read = await api.patch(f"/notifications/{notification_id}", json={"isRead": True})
    assert read.json()["data"]["isRead"] is True
    assert (await api.get("/notifications")).json()["data"]["unreadCount"] == 0
    again = await api.patch(f"/notifications/{notification_id}", json={"isRead": False})
    assert again.json()["data"]["isRead"] is False
    for bad in ({}, {"isRead": "x"}, {"isRead": True, "extra": 1}):
        assert (await api.patch(f"/notifications/{notification_id}", json=bad)).status_code == 422


async def test_others_and_missing_notifications_look_the_same(world: World) -> None:
    me, other = await world.psychologist(), await world.psychologist()
    theirs = await _notify(world, other.id)
    api = await world.login_as(me)
    responses = [
        await api.patch(f"/notifications/{theirs}", json={"isRead": True}),
        await api.patch(f"/notifications/{uuid4()}", json={"isRead": True}),
    ]
    assert [r.status_code for r in responses] == [403, 403]
    assert responses[0].json() == responses[1].json()
    assert error_code(responses[0]) == "ERR-COMMON-403"
    assert await world.database.value("SELECT is_read FROM notifications") is False


async def test_batch_is_all_or_nothing(world: World) -> None:
    me, other = await world.psychologist(), await world.psychologist()
    mine = [await _notify(world, me.id) for _ in range(3)]
    theirs = await _notify(world, other.id)
    api = await world.login_as(me)
    refused = await api.patch(
        "/notifications/batch", json={"isRead": True, "ids": [mine[0], theirs]}
    )
    assert refused.status_code == 403
    assert (await api.get("/notifications")).json()["data"]["unreadCount"] == 3
    some = await api.patch(
        "/notifications/batch", json={"isRead": True, "ids": mine[:2] + mine[:1]}
    )
    assert some.json()["data"] == {"updatedCount": 2}
    again = await api.patch("/notifications/batch", json={"isRead": True, "ids": mine[:2]})
    assert again.json()["data"] == {"updatedCount": 0}
    everything = await api.patch("/notifications/batch", json={"isRead": True})
    assert everything.json()["data"] == {"updatedCount": 1}
    assert (
        await world.database.value(
            "SELECT is_read FROM notifications WHERE id = $1", __import__("uuid").UUID(theirs)
        )
        is False
    )
    for bad in ({"isRead": False}, {"isRead": True, "ids": []}, {"isRead": True, "ids": ["x"]}):
        assert (await api.patch("/notifications/batch", json=bad)).status_code == 422
    too_many = {"isRead": True, "ids": [str(uuid4()) for _ in range(501)]}
    assert (await api.patch("/notifications/batch", json=too_many)).status_code == 422
