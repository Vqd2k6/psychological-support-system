"""Lệnh vận hành và tác vụ worker. Mỗi lần chạy có event loop riêng như khi triển khai."""

import asyncio
from datetime import timedelta
from typing import Any
from uuid import uuid4

import pytest
from pydantic import SecretStr
from typer.testing import CliRunner, Result

from app import cli
from app.core.config import Settings, get_settings
from app.core.db import unit_of_work
from app.modules.chat.models import ChatMessage
from app.modules.safety.public import SosSource
from app.workers import tasks, wake
from tests.support import World


@pytest.fixture
def deployed(world: World, settings: Settings, monkeypatch: pytest.MonkeyPatch) -> World:
    for module in (cli, tasks):
        monkeypatch.setattr(module, "get_settings", lambda: settings)
    return world


async def _cli(*arguments: str) -> Result:
    return await asyncio.to_thread(CliRunner().invoke, cli.cli, list(arguments))


async def test_create_admin_until_activated(deployed: World) -> None:
    command = ("create-admin", "--email", "Sep@CongTy.vn", "--full-name", "Sếp")
    codes = []
    for _ in range(2):  # chạy lại khi lỡ làm mất mã
        result = await _cli(*command)
        assert result.exit_code == 0, result.output
        codes.append(next(w for w in result.output.split() if w.startswith("WW-")))
    activation: dict[str, Any] = {
        "email": "sep@congty.vn",
        "password": "mat-khau-moi-2026",
        "consentAccepted": True,
        "consentVersion": "v1",
    }
    guest = deployed.anonymous()
    old = await guest.post("/auth/activate", json=activation | {"inviteCode": codes[0]})
    new = await guest.post("/auth/activate", json=activation | {"inviteCode": codes[1]})
    assert (old.status_code, new.status_code) == (400, 200)
    assert new.json()["data"]["role"] == "ADMIN"
    assert (await _cli(*command)).exit_code == 1


async def test_create_admin_rejects_bad_input(deployed: World) -> None:
    for email, name in (("sai", "A"), ("a@congty.vn", " ")):
        result = await _cli("create-admin", "--email", email, "--full-name", name)
        assert result.exit_code == 2
    assert await deployed.database.value("SELECT count(*) FROM users") == 0


async def test_seed_command(deployed: World) -> None:
    assert (await _cli("seed")).exit_code == 0


async def test_worker_tasks_run(deployed: World, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(tasks, "SmtpMailer", lambda _: deployed.mailbox)
    await _cli("create-admin", "--email", "a@congty.vn", "--full-name", "A")
    await asyncio.to_thread(tasks.dispatch_email_outbox)
    assert [to for to, _, _ in deployed.mailbox.sent] == ["a@congty.vn"]
    await asyncio.to_thread(tasks.purge_expired_data)
    await asyncio.to_thread(tasks.maintain_audit_partitions)


def test_schedule_names_real_tasks(settings: Settings, monkeypatch: pytest.MonkeyPatch) -> None:
    # File này đọc biến môi trường ngay lúc import, giống khi Celery khởi động nó.
    for name in settings.model_fields_set - {"app_env"}:
        value = getattr(settings, name)
        text = value.get_secret_value() if isinstance(value, SecretStr) else str(value)
        monkeypatch.setenv(name.upper(), text)
    monkeypatch.setenv("APP_ENV", "test")
    get_settings.cache_clear()
    from app.workers.celery_app import celery_app as celery

    get_settings.cache_clear()
    celery.loader.import_default_modules()
    scheduled = {entry["task"] for entry in celery.conf.beat_schedule.values()}
    assert scheduled == {name for name in celery.tasks if not name.startswith("celery.")}
    assert timedelta(seconds=celery.conf.beat_schedule["dispatch-email-outbox"]["schedule"]) <= (
        timedelta(minutes=1)
    )


async def test_request_survives_when_the_worker_cannot_be_woken(
    world: World, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Không báo được worker thì tài khoản vẫn được tạo; lượt quét định kỳ sẽ gửi thư."""

    def broken() -> None:
        raise ConnectionError

    monkeypatch.setattr(wake, "_send", broken)
    monkeypatch.setattr(world.container.accounts._emails, "_wake_worker", wake.wake_outbox)
    admin = await world.login_as(await world.admin())
    body = {"fullName": "X", "email": "x@congty.vn", "role": "ADMIN"}
    assert (await admin.create("/admin/users", json=body)).status_code == 201
    assert "WW-" in await world.last_email("x@congty.vn")


async def test_sos_tick_task_settles_a_case_the_api_left_hanging(
    deployed: World, monkeypatch: pytest.MonkeyPatch
) -> None:
    """API chết trước khi chốt: tác vụ quét gửi ca cho Tâm lý viên và đẩy email đi ngay."""
    monkeypatch.setattr(tasks, "SmtpMailer", lambda _: deployed.mailbox)
    primary = await deployed.psychologist()
    employee = await deployed.employee(primary=primary)
    session_id = uuid4()
    await deployed.database.run(
        "INSERT INTO ai_chat_sessions (id, employee_id, title, visibility) "
        "VALUES ($1, $2, 'Phiên thử', 'SOS_PENDING_CONFIRM')",
        session_id,
        employee.id,
    )
    async with deployed.container.session_factory() as db:
        await deployed.container.sos.open(
            db, source=SosSource.CHAT, subject_id=session_id, employee_id=employee.id
        )
    await asyncio.to_thread(tasks.tick_sos_escalations)
    assert await deployed.database.value("SELECT count(*) FROM sos_escalations") == 1
    assert await deployed.database.value("SELECT state FROM sos_escalations") == (
        "PENDING_AI_CONFIRM"
    )  # chưa quá 30 giây
    await deployed.database.run(
        "UPDATE sos_escalations SET keyword_matched_at = now() - interval '1 minute'"
    )
    await asyncio.to_thread(tasks.tick_sos_escalations)
    assert await deployed.database.value("SELECT state FROM sos_escalations") == "SENT_PRIMARY"
    assert [to for to, _, _ in deployed.mailbox.sent] == [primary.email]
    assert await deployed.database.value("SELECT visibility FROM ai_chat_sessions") == (
        "SOS_ESCALATED"
    )


async def test_summary_task_fills_in_missing_summaries(deployed: World) -> None:
    employee = await deployed.employee()
    session_id = uuid4()
    await deployed.database.run(
        "INSERT INTO ai_chat_sessions (id, employee_id, title, visibility, message_count) "
        "VALUES ($1, $2, 'Phiên thử', 'SUBMITTED', 1)",
        session_id,
        employee.id,
    )
    async with deployed.container.session_factory() as db, unit_of_work(db):
        message = ChatMessage(id=uuid4(), session_id=session_id, sender="EMPLOYEE")
        message.content_encrypted = deployed.container.cipher.encrypt(
            "Mình hơi mệt.",
            table="ai_chat_messages",
            column="content_encrypted",
            record_id=message.id,
        )
        db.add(message)
    await asyncio.to_thread(tasks.generate_signal_summaries)
    summary = await deployed.database.value(
        "SELECT ai_signal_summary_encrypted FROM ai_chat_sessions"
    )
    assert summary is not None
