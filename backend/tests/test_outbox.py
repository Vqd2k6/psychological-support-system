"""Hàng đợi email: không mất thư, không giữ nội dung sau khi gửi."""

import asyncio

import pytest

from app.core.auth import Role
from app.modules.notifications.public import dispatch_outbox
from tests.support import Mailbox, World


async def _queue_invite(world: World) -> str:
    admin = await world.login_as(await world.admin())
    user = await world.user(Role.ADMIN, "PENDING")
    assert (await admin.create(f"/admin/users/{user.id}/invitations")).status_code == 201
    return user.email


async def _state(world: World) -> tuple[str, int, bool]:
    [row] = await world.database.run(
        "SELECT status, attempts, payload_encrypted IS NULL AS cleared FROM email_outbox"
    )
    return row["status"], row["attempts"], row["cleared"]


async def test_content_is_encrypted_while_waiting_and_erased_after_sending(world: World) -> None:
    email = await _queue_invite(world)
    stored = await world.database.value("SELECT payload_encrypted FROM email_outbox")
    assert email not in stored
    assert "WW-" not in stored
    assert await world.deliver() == 1
    assert await _state(world) == ("SENT", 1, True)
    assert await world.deliver() == 0


async def test_failed_sends_back_off_then_succeed(world: World) -> None:
    email = await _queue_invite(world)
    world.mailbox.broken = True
    assert await world.deliver() == 0
    assert await world.deliver() == 0  # chưa tới lượt thử lại
    assert await _state(world) == ("PENDING", 1, False)
    world.clock.advance(minutes=1, seconds=1)
    world.mailbox.broken = False
    assert await world.deliver() == 1
    assert world.mailbox.sent[0][0] == email


async def test_gives_up_after_ten_attempts(world: World, caplog: pytest.LogCaptureFixture) -> None:
    await _queue_invite(world)
    world.mailbox.broken = True
    for _ in range(12):
        await world.deliver()
        world.clock.advance(hours=1, seconds=1)
    assert await _state(world) == ("FAILED", 10, True)
    assert "email_failed" in caplog.text


async def test_expired_mail_is_not_sent(world: World) -> None:
    await _queue_invite(world)
    world.clock.advance(hours=73)
    assert await world.deliver() == 0
    assert await _state(world) == ("CANCELLED", 0, True)


async def test_two_workers_send_each_mail_once(world: World) -> None:
    for _ in range(6):
        await _queue_invite(world)

    class SlowMailbox(Mailbox):
        async def send(self, *, to: str, subject: str, text: str) -> None:
            await asyncio.sleep(0.02)
            await super().send(to=to, subject=subject, text=text)

    box = SlowMailbox()

    async def work() -> int:
        async with world.container.session_factory() as db:
            return await dispatch_outbox(db, world.container.cipher, box, world.clock)

    assert sum(await asyncio.gather(work(), work(), work())) == 6
    assert len({to for to, _, _ in box.sent}) == 6


async def test_deactivation_cancels_waiting_mail(world: World) -> None:
    admin = await world.login_as(await world.admin())
    user = await world.user(Role.PSYCHOLOGIST, "PENDING")
    await admin.create(f"/admin/users/{user.id}/invitations")
    await admin.post(f"/admin/users/{user.id}/deactivate")
    assert await _state(world) == ("CANCELLED", 0, True)
