"""Thông báo tức thời qua SSE (FR-NOTIF-01) và email gom đầu ca (FR-NOTIF-02)."""

import asyncio
import json
from collections.abc import AsyncIterator, MutableMapping
from datetime import datetime, timedelta
from functools import partial
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo

from app.core.auth import SESSION_COOKIE, Role
from app.core.db import unit_of_work
from app.modules.care.digest import latest_slot
from app.modules.notifications import stream
from app.modules.notifications.public import add_notification
from tests.care_scene import build_scene
from tests.support import HOST, Api, World

VN = ZoneInfo("Asia/Ho_Chi_Minh")


async def notify(world: World, recipient: UUID, title: str) -> None:
    async with world.container.session_factory() as db, unit_of_work(db):
        add_notification(db, recipient_id=recipient, neutral_title=title)


def feed(world: World, client: Api, user_id: UUID) -> AsyncIterator[str]:
    session_id = client.cookies[SESSION_COOKIE]
    return stream.events(
        world.container.session_factory,
        world.container.notification_bus,
        user_id,
        partial(world.container.auth.is_active, session_id),
        heartbeat=0.3,
    )


async def following(events: AsyncIterator[str]) -> tuple[str, Any]:
    """Sự kiện kế tiếp, bỏ qua nhịp giữ kết nối."""
    async with asyncio.timeout(5):
        while (chunk := await anext(events)).startswith(":"):
            pass
    name, data = chunk.strip().split("\n")
    return name.removeprefix("event: "), json.loads(data.removeprefix("data: "))


async def test_stream_pushes_only_own_new_notifications(world: World) -> None:
    me, other = await world.user(Role.ADMIN), await world.user(Role.ADMIN)
    client = await world.login_as(me)
    await notify(world, me.id, "cũ")
    events = feed(world, client, me.id)
    assert await following(events) == ("unread_count", {"unreadCount": 1})

    await notify(world, other.id, "của người khác")
    await notify(world, me.id, "mới")
    name, data = await following(events)
    assert name == "notification"
    assert data["notification"]["neutralTitle"] == "mới"
    assert data["unreadCount"] == 2
    assert await following(events) == ("unread_count", {"unreadCount": 2})
    # Không còn gì mới: chỉ còn nhịp giữ kết nối.
    async with asyncio.timeout(5):
        assert await anext(events) == ": ping\n\n"

    response = await client.patch("/notifications/batch", json={"isRead": True})
    assert response.status_code == 200
    assert await following(events) == ("unread_count", {"unreadCount": 0})

    await client.post("/auth/logout")
    async with asyncio.timeout(5):
        assert [chunk async for chunk in events] == []


async def test_stream_endpoint(world: World) -> None:
    """ASGITransport đợi hết phản hồi, nên luồng vô hạn phải gọi thẳng ứng dụng ASGI."""
    assert (await world.anonymous().get("/notifications/stream")).status_code == 401
    client = await world.login_as(await world.user(Role.ADMIN))
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": "/api/v1/notifications/stream",
        "raw_path": b"/api/v1/notifications/stream",
        "query_string": b"",
        "root_path": "",
        "headers": [
            (b"host", HOST.encode()),
            (b"cookie", f"{SESSION_COOKIE}={client.cookies[SESSION_COOKIE]}".encode()),
        ],
        "client": ("10.0.0.1", 1234),
        "server": (HOST, 80),
    }
    sent: list[MutableMapping[str, Any]] = []
    first_chunk = asyncio.Event()
    requested = False

    async def receive() -> dict[str, Any]:
        nonlocal requested
        if not requested:
            requested = True
            return {"type": "http.request", "body": b"", "more_body": False}
        await first_chunk.wait()
        return {"type": "http.disconnect"}

    async def send(message: MutableMapping[str, Any]) -> None:
        sent.append(message)
        if message["type"] == "http.response.body" and message["body"]:
            first_chunk.set()

    async with asyncio.timeout(5):
        await world.app(scope, receive, send)

    start, body = sent[0], sent[1]
    headers = dict(start["headers"])
    assert start["status"] == 200
    assert headers[b"content-type"].startswith(b"text/event-stream")
    assert headers[b"cache-control"] == b"no-store"
    assert headers[b"x-accel-buffering"] == b"no"
    assert body["body"] == b'event: unread_count\ndata: {"unreadCount": 0}\n\n'


def test_latest_slot() -> None:
    times = ["13:30", "08:00"]

    def at(day: int, hour: int, minute: int = 0) -> datetime:
        return datetime(2026, 3, day, hour, minute, tzinfo=VN)

    assert latest_slot(at(2, 7, 59), times) == at(1, 13, 30)
    assert latest_slot(at(2, 8), times) == at(2, 8)
    assert latest_slot(at(2, 13, 29), times) == at(2, 8)
    assert latest_slot(at(2, 23), times) == at(2, 13, 30)


async def test_digest_groups_updates_once_per_slot(world: World) -> None:
    scene = await build_scene(world)
    await scene.submit_chat()
    await scene.submit_assessment()
    today = datetime.now(VN).replace(second=0, microsecond=0)

    async def run(hour: int, minute: int, day: int = 1) -> list[str]:
        world.clock.freeze(today.replace(hour=hour, minute=minute) + timedelta(days=day))
        world.mailbox.sent.clear()
        async with world.container.session_factory() as db:
            await world.container.digest.run(db)
        await world.deliver()
        return [f"{to}|{subject}" for to, subject, _ in world.mailbox.sent]

    subject = "Seahorses: bạn có 2 cập nhật mới đang chờ xem"
    assert await run(8, 1) == [f"{scene.primary.email}|{subject}"]
    assert await run(8, 2) == []

    # Dòng tạo sau mốc 13:30 của ngày mai phải đợi mốc kế tiếp.
    await notify_digest(world, scene.primary.id, today.replace(hour=14, minute=0))
    assert await run(13, 45, day=0) == []
    assert len(await run(8, 0, day=1)) == 1


async def notify_digest(world: World, recipient: UUID, created_at: datetime) -> None:
    await world.database.run(
        "INSERT INTO notifications (id, recipient_id, channel, neutral_title, created_at) "
        "VALUES (gen_random_uuid(), $1, 'EMAIL_DIGEST', 'x', $2)",
        recipient,
        created_at,
    )


async def test_reminders_are_sent_once(world: World) -> None:
    scene = await build_scene(world)
    case_id, _ = await scene.submit_chat()
    morning = datetime.now(VN).replace(hour=8, minute=0, second=0, microsecond=0)
    morning += timedelta(days=2)
    world.clock.freeze(morning - timedelta(days=2))
    scene.doctor = await world.login_as(scene.primary)
    response = await scene.doctor.put(
        f"/psychologist/cases/{case_id}/appointment",
        json={"scheduledAt": morning.replace(hour=15).isoformat(), "details": "Phòng 302"},
    )
    assert response.status_code == 200, response.text
    await scene.save_plan(case_id, review_in=1)

    async def run(at: datetime) -> list[tuple[str, str]]:
        world.clock.freeze(at)
        world.mailbox.sent.clear()
        async with world.container.session_factory() as db:
            await world.container.digest.run(db)
        await world.deliver()
        return [(to, subject) for to, subject, _ in world.mailbox.sent]

    sent = await run(morning)
    reminder = "Seahorses: bạn có một lịch trao đổi trong hôm nay"
    assert (scene.employee.email, reminder) in sent
    assert (scene.primary.email, reminder) in sent
    assert await run(morning + timedelta(minutes=1)) == []
    titles = [
        row["neutral_title"]
        for row in await world.database.run(
            "SELECT neutral_title FROM notifications WHERE recipient_id = $1", scene.primary.id
        )
    ]
    assert titles.count("Bạn có một lịch trao đổi trong hôm nay") == 1
    assert titles.count("Có kế hoạch hỗ trợ đến hạn rà soát") == 1
