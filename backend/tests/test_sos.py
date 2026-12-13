"""Vòng đời ca SOS: mở, chốt, leo thang theo giờ làm việc, tiếp nhận, kết luận, chuyển giao."""

import asyncio
from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Role
from app.core.db import unit_of_work
from app.modules.ai.public import RiskClassification, RiskLevel
from app.modules.safety.public import (
    Resolution,
    SosContent,
    SosMessage,
    SosOpenAnswer,
    SosRef,
    SosSource,
)
from tests.support import Api, World, error_code

VN = ZoneInfo("Asia/Ho_Chi_Minh")
HIGH = RiskClassification(RiskLevel.HIGH_RISK, "EXPLICIT_INTENT")
LOW = RiskClassification(RiskLevel.LOW_RISK, "FIGURE_OF_SPEECH")
UNSURE = RiskClassification(RiskLevel.UNCERTAIN, "AMBIGUOUS")


def at(day: str, clock: str) -> datetime:
    """Giờ Việt Nam. 2026-12-14 là thứ Hai."""
    return datetime.fromisoformat(f"{day}T{clock}").replace(tzinfo=VN)


class FakeSubject:
    """Nguồn giả: ghi lại những gì `safety` bảo nó làm."""

    def __init__(self) -> None:
        self.escalated: list[SosRef] = []
        self.dismissed: list[SosRef] = []
        self.created = datetime(2026, 12, 14, 1, 0, tzinfo=UTC)
        # Ca nào nằm trong tập này thì nguồn ném lỗi khi được báo leo thang.
        self.broken: set[UUID] = set()

    async def content_for_psychologist(self, db: AsyncSession, ref: SosRef) -> SosContent:
        message = SosMessage(uuid4(), "EMPLOYEE", "Nội dung thử", True, self.created)
        return SosContent([message], [SosOpenAnswer(1, "Câu mở thử", False)], "Tóm tắt thử")

    async def mark_escalated(self, db: AsyncSession, ref: SosRef) -> None:
        if ref.escalation_id in self.broken:
            raise RuntimeError("nguồn hỏng")
        self.escalated.append(ref)

    async def mark_dismissed(self, db: AsyncSession, ref: SosRef) -> None:
        self.dismissed.append(ref)


@dataclass
class Scene:
    world: World
    subject: FakeSubject
    employee: object
    primary: object
    backup: object
    admin: object

    async def session(self) -> UUID:
        session_id = uuid4()
        await self.world.database.run(
            "INSERT INTO ai_chat_sessions (id, employee_id, title) VALUES ($1, $2, 'Phiên thử')",
            session_id,
            self.employee.id,  # type: ignore[attr-defined]
        )
        return session_id

    async def open(self, session_id: UUID | None = None) -> UUID:
        async with self.world.container.session_factory() as db:
            opened = await self.world.container.sos.open(
                db,
                source=SosSource.CHAT,
                subject_id=session_id or await self.session(),
                employee_id=self.employee.id,  # type: ignore[attr-defined]
            )
        return opened.escalation_id

    async def resolve(
        self, escalation_id: UUID, verdict: RiskClassification | None = HIGH
    ) -> Resolution:
        async with self.world.container.session_factory() as db:
            return await self.world.container.sos.resolve(db, escalation_id, verdict)

    async def escalate(self, verdict: RiskClassification | None = HIGH) -> UUID:
        escalation_id = await self.open()
        assert await self.resolve(escalation_id, verdict) is Resolution.ESCALATED
        return escalation_id

    async def tick(self) -> tuple[int, int]:
        async with self.world.container.session_factory() as db:
            result = await self.world.container.sos.tick(db)
        return result.resolved, result.advanced

    async def state(self, escalation_id: UUID) -> str:
        found = await self.world.database.run(
            "SELECT state FROM sos_escalations WHERE id = $1", escalation_id
        )
        return found[0]["state"] if found else "(không còn)"

    async def emails(self) -> list[tuple[str, str, str]]:
        before = len(self.world.mailbox.sent)
        await self.world.deliver()
        return self.world.mailbox.sent[before:]

    async def as_(self, user: object) -> Api:
        return await self.world.login_as(user)  # type: ignore[arg-type]


@pytest.fixture
async def scene(world: World) -> AsyncIterator[Scene]:
    subject = FakeSubject()
    subjects = world.container.subjects
    previous = subjects.get(SosSource.CHAT)
    subjects.register(SosSource.CHAT, subject)
    primary, backup = await world.psychologist(), await world.psychologist()
    employee = await world.employee(primary, backup)
    admin = await world.admin()
    world.clock.freeze(at("2026-12-14", "09:00"))
    yield Scene(world, subject, employee, primary, backup, admin)
    subjects.unregister(SosSource.CHAT)
    if previous is not None:
        subjects.register(SosSource.CHAT, previous)


# ---- mở và chốt ----


async def test_high_risk_sends_everything_in_one_go(scene: Scene) -> None:
    world = scene.world
    escalation_id = await scene.escalate()
    [row] = await world.database.run("SELECT * FROM sos_escalations")
    assert row["state"] == "SENT_PRIMARY"
    assert row["ai_risk_level"] == "HIGH_RISK"
    assert row["sent_at"] == row["level_started_at"] == row["ai_confirmed_at"]
    assert row["employee_id"] == scene.employee.id  # type: ignore[attr-defined]
    [case] = await world.database.run("SELECT * FROM psychology_cases")
    assert (case["employee_id"], case["psychologist_id"], case["status"]) == (
        scene.employee.id,  # type: ignore[attr-defined]
        scene.primary.id,  # type: ignore[attr-defined]
        "PENDING_REVIEW",
    )
    assert row["case_id"] == case["id"]
    assert [ref.escalation_id for ref in scene.subject.escalated] == [escalation_id]
    [note] = await world.database.run("SELECT * FROM notifications")
    assert note["recipient_id"] == scene.primary.id  # type: ignore[attr-defined]
    assert (note["priority"], note["is_read"]) == ("HIGH_SOS", False)
    assert note["target_route"] == f"/psychologist/sos-escalations/{escalation_id}"
    [outbox] = await world.database.run("SELECT template_code, priority FROM email_outbox")
    assert (outbox["template_code"], outbox["priority"]) == ("SOS_ALERT", 10)
    [audit] = await world.audit("SOS_ESCALATED")
    assert audit["category"] == "CLINICAL"
    assert audit["case_id"] == case["id"]
    assert "HIGH_RISK" in audit["metadata"]


async def test_the_email_names_nobody(scene: Scene) -> None:
    await scene.escalate()
    [(to, subject, text)] = await scene.emails()
    assert to == scene.primary.email  # type: ignore[attr-defined]
    everything = f"{subject}\n{text}"
    for secret in (scene.employee.full_name, scene.employee.email, "Nội dung thử"):  # type: ignore[attr-defined]
        assert secret not in everything
    assert "/login" in text


@pytest.mark.parametrize(
    ("verdict", "level"),
    [(HIGH, "HIGH_RISK"), (UNSURE, "UNCERTAIN"), (None, "TIMEOUT_FALLBACK")],
)
async def test_anything_but_low_risk_is_sent(
    scene: Scene, verdict: RiskClassification | None, level: str
) -> None:
    escalation_id = await scene.escalate(verdict)
    found = await scene.world.database.value(
        "SELECT ai_risk_level FROM sos_escalations WHERE id = $1", escalation_id
    )
    assert found == level


async def test_low_risk_leaves_no_trace_of_the_employee(scene: Scene) -> None:
    world = scene.world
    escalation_id = await scene.open()
    assert await scene.resolve(escalation_id, LOW) is Resolution.DISMISSED
    assert await scene.state(escalation_id) == "(không còn)"
    assert [ref.escalation_id for ref in scene.subject.dismissed] == [escalation_id]
    assert scene.subject.escalated == []
    for table in ("psychology_cases", "notifications", "email_outbox"):
        assert await world.database.value(f"SELECT count(*) FROM {table}") == 0, table
    assert (
        await world.database.value("SELECT count(*) FROM audit_logs WHERE category = 'CLINICAL'")
        == 0
    )
    [stat] = await world.database.run("SELECT * FROM anonymized_stat_events")
    assert stat["event_type"] == "SOS_KEYWORD_DISMISSED"
    assert (stat["employee_anon_hash"], stat["department_id"], stat["group_id"]) == (
        None,
        None,
        None,
    )
    # Chốt lại lần nữa vẫn là báo động giả, không lỗi.
    assert await scene.resolve(escalation_id, HIGH) is Resolution.DISMISSED


async def test_resolving_twice_sends_once(scene: Scene) -> None:
    escalation_id = await scene.open()
    results = await asyncio.gather(
        scene.resolve(escalation_id),
        scene.resolve(escalation_id, UNSURE),
        scene.resolve(escalation_id, None),
    )
    assert results == [Resolution.ESCALATED] * 3
    assert await scene.world.database.value("SELECT count(*) FROM email_outbox") == 1
    assert len(await scene.world.audit("SOS_ESCALATED")) == 1


async def test_one_unfinished_case_per_source_but_a_new_one_after_it_ends(scene: Scene) -> None:
    session_id = await scene.session()
    first = await scene.open(session_id)
    again = await scene.open(session_id)
    assert again == first
    assert await scene.resolve(first) is Resolution.ESCALATED
    assert await scene.open(session_id) == first  # chưa kết luận thì không mở ca thứ hai
    primary = await scene.as_(scene.primary)
    done = await primary.put(
        f"/psychologist/sos-escalations/{first}/outcome", json={"outcome": "FALSE_POSITIVE"}
    )
    assert done.status_code == 200
    second = await scene.open(session_id)
    assert second != first
    assert await scene.world.database.value("SELECT count(*) FROM sos_escalations") == 2


async def test_unanswered_ai_is_settled_by_the_clock_after_thirty_seconds(scene: Scene) -> None:
    escalation_id = await scene.open()
    scene.world.clock.advance(seconds=29)
    assert await scene.tick() == (0, 0)
    assert await scene.state(escalation_id) == "PENDING_AI_CONFIRM"
    scene.world.clock.advance(seconds=2)
    assert await scene.tick() == (1, 0)
    assert await scene.state(escalation_id) == "SENT_PRIMARY"
    level = await scene.world.database.value("SELECT ai_risk_level FROM sos_escalations")
    assert level == "TIMEOUT_FALLBACK"
    assert await scene.tick() == (0, 0)
    assert await scene.world.database.value("SELECT count(*) FROM email_outbox") == 1


async def test_tick_and_resolve_at_the_same_moment_send_once(scene: Scene) -> None:
    escalation_id = await scene.open()
    scene.world.clock.advance(minutes=1)
    await asyncio.gather(scene.resolve(escalation_id), scene.tick(), scene.tick())
    assert await scene.world.database.value("SELECT count(*) FROM email_outbox") == 1
    assert await scene.state(escalation_id) == "SENT_PRIMARY"


# ---- đồng hồ leo thang ----


async def test_each_level_has_its_own_clock(scene: Scene) -> None:
    escalation_id = await scene.escalate()  # thứ Hai 09:00
    scene.world.clock.advance(minutes=29)
    assert await scene.tick() == (0, 0)
    scene.world.clock.advance(minutes=1)
    assert await scene.tick() == (0, 1)
    assert await scene.state(escalation_id) == "PRIMARY_ESCALATED"
    [(to, _, _)] = [m for m in await scene.emails() if m[0] == scene.backup.email]  # type: ignore[attr-defined]
    assert to == scene.backup.email  # type: ignore[attr-defined]
    # Đồng hồ cấp hai chạy từ 09:30, không cộng dồn với 30 phút trước.
    scene.world.clock.advance(minutes=29)
    assert await scene.tick() == (0, 0)
    scene.world.clock.advance(minutes=1)
    assert await scene.tick() == (0, 1)
    assert await scene.state(escalation_id) == "ADMIN_NOTIFIED"
    assert len(await scene.world.audit("SOS_ESCALATED_TO_BACKUP")) == 1
    assert len(await scene.world.audit("SOS_ADMIN_NOTIFIED")) == 1
    [note] = await scene.world.database.run(
        "SELECT * FROM notifications WHERE recipient_id = $1",
        scene.admin.id,  # type: ignore[attr-defined]
    )
    assert (note["priority"], note["target_route"]) == (
        "ADMIN_NO_CONTENT",
        "/admin/sos-escalations",
    )
    [(to, subject, text)] = [m for m in await scene.emails() if m[0] == scene.admin.email]  # type: ignore[attr-defined]
    assert str(escalation_id) not in text + subject


async def test_lunch_break_does_not_count(scene: Scene) -> None:
    scene.world.clock.freeze(at("2026-12-14", "11:45"))
    escalation_id = await scene.escalate()
    scene.world.clock.freeze(at("2026-12-14", "13:44"))  # 15 phút trước nghỉ + 14 phút sau
    assert await scene.tick() == (0, 0)
    scene.world.clock.freeze(at("2026-12-14", "13:45"))
    assert await scene.tick() == (0, 1)
    assert await scene.state(escalation_id) == "PRIMARY_ESCALATED"


async def test_a_night_case_alerts_at_once_but_the_clock_starts_at_eight(scene: Scene) -> None:
    scene.world.clock.freeze(at("2026-12-14", "22:10"))
    escalation_id = await scene.escalate()
    assert len(await scene.emails()) == 1  # email đi ngay, không chờ giờ làm việc
    scene.world.clock.freeze(at("2026-12-15", "08:29"))
    assert await scene.tick() == (0, 0)
    scene.world.clock.freeze(at("2026-12-15", "08:30"))
    assert await scene.tick() == (0, 1)
    assert await scene.state(escalation_id) == "PRIMARY_ESCALATED"


async def test_weekend_and_holiday_do_not_count(scene: Scene) -> None:
    scene.world.clock.freeze(at("2026-12-31", "17:15"))  # thứ Năm; mai 01/01/2027 là ngày lễ
    escalation_id = await scene.escalate()
    for day, clock in (("2026-12-31", "17:30"), ("2027-01-01", "12:00"), ("2027-01-03", "23:59")):
        scene.world.clock.freeze(at(day, clock))
        assert await scene.tick() == (0, 0), (day, clock)
    scene.world.clock.freeze(at("2027-01-04", "08:14"))
    assert await scene.tick() == (0, 0)
    scene.world.clock.freeze(at("2027-01-04", "08:15"))
    assert await scene.tick() == (0, 1)
    assert await scene.state(escalation_id) == "PRIMARY_ESCALATED"


async def test_a_late_tick_catches_up_one_level_at_a_time(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    scene.world.clock.advance(hours=3)  # worker chết một lúc
    assert await scene.tick() == (0, 1)
    assert await scene.state(escalation_id) == "PRIMARY_ESCALATED"
    scene.world.clock.advance(hours=2)  # 12:00 -> 14:00, trừ nghỉ trưa còn đúng 30 phút
    assert await scene.tick() == (0, 1)
    assert await scene.state(escalation_id) == "ADMIN_NOTIFIED"
    assert await scene.tick() == (0, 0)


async def test_absent_people_are_skipped(scene: Scene) -> None:
    world = scene.world
    await world.database.run("UPDATE users SET is_absent = TRUE WHERE id = $1", scene.primary.id)  # type: ignore[attr-defined]
    escalation_id = await scene.escalate()
    assert await scene.state(escalation_id) == "PRIMARY_ESCALATED"
    sent = await scene.emails()
    assert [to for to, _, _ in sent] == [scene.backup.email]  # type: ignore[attr-defined]

    await world.database.run("UPDATE users SET is_absent = TRUE WHERE id = $1", scene.backup.id)  # type: ignore[attr-defined]
    world.clock.advance(minutes=1)
    assert await scene.tick() == (0, 1)
    assert await scene.state(escalation_id) == "ADMIN_NOTIFIED"


async def test_both_absent_goes_to_admin_even_at_night(scene: Scene) -> None:
    world = scene.world
    for person in (scene.primary, scene.backup):
        await world.database.run("UPDATE users SET is_absent = TRUE WHERE id = $1", person.id)  # type: ignore[attr-defined]
    world.clock.freeze(at("2026-12-14", "23:30"))
    escalation_id = await scene.escalate()
    assert await scene.state(escalation_id) == "ADMIN_NOTIFIED"
    assert [to for to, _, _ in await scene.emails()] == [scene.admin.email]  # type: ignore[attr-defined]
    admin = await scene.as_(scene.admin)
    listed = (await admin.get("/admin/sos-escalations")).json()["data"]
    assert len(listed) == 1


async def test_someone_going_absent_mid_level_moves_the_case_on_next_tick(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    await scene.world.database.run(
        "UPDATE users SET is_absent = TRUE WHERE id = $1", scene.primary.id
    )  # type: ignore[attr-defined]
    scene.world.clock.advance(minutes=1)
    assert await scene.tick() == (0, 1)
    assert await scene.state(escalation_id) == "PRIMARY_ESCALATED"


async def test_a_deactivated_psychologist_is_skipped_like_an_absent_one(scene: Scene) -> None:
    await scene.world.database.run(
        "UPDATE users SET status = 'DEACTIVATED' WHERE id = $1",
        scene.primary.id,  # type: ignore[attr-defined]
    )
    escalation_id = await scene.escalate()
    assert await scene.state(escalation_id) == "PRIMARY_ESCALATED"


# ---- Tâm lý viên: xem, tiếp nhận, kết luận ----


def url(escalation_id: UUID, tail: str = "") -> str:
    return f"/psychologist/sos-escalations/{escalation_id}{tail}"


async def test_primary_sees_the_case_with_contact_and_content(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    primary = await scene.as_(scene.primary)
    detail = (await primary.get(url(escalation_id))).json()["data"]
    assert detail["state"] == "SENT_PRIMARY"
    assert (detail["myRole"], detail["source"], detail["acceptedByMe"]) == (
        "PRIMARY",
        "CHAT",
        False,
    )
    assert detail["employeeName"] == scene.employee.full_name  # type: ignore[attr-defined]
    assert detail["contact"]["email"] == scene.employee.email  # type: ignore[attr-defined]
    assert [m["content"] for m in detail["messages"]] == ["Nội dung thử"]
    assert detail["openAnswers"][0]["answer"] == "Câu mở thử"
    assert detail["aiSignalSummary"] == "Tóm tắt thử"
    assert detail["aiRiskLevel"] == "HIGH_RISK"
    assert detail["caseId"] is not None
    # Chỉ xem thì đồng hồ vẫn chạy và không đổi trạng thái.
    scene.world.clock.advance(minutes=30)
    assert await scene.tick() == (0, 1)
    assert await scene.world.audit("SOS_ACCEPTED") == []


async def test_nobody_else_can_tell_the_case_exists(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    stranger, other = await scene.world.psychologist(), await scene.world.psychologist()
    backup = await scene.as_(scene.backup)
    # TLV dự phòng chưa được leo thang tới thì chưa thấy.
    responses = [
        await backup.get(url(escalation_id)),
        await backup.post(url(escalation_id, "/accept")),
        await (await scene.as_(stranger)).get(url(escalation_id)),
        await (await scene.as_(other)).get(url(uuid4())),
    ]
    assert [r.status_code for r in responses] == [403, 403, 403, 403]
    assert len({r.text for r in responses}) == 1
    assert (await backup.get("/psychologist/sos-escalations")).json()["data"] == []
    for user in (await scene.world.employee(), scene.admin, await scene.world.user(Role.MANAGER)):
        assert (await (await scene.as_(user)).get(url(escalation_id))).status_code == 403


async def test_backup_sees_it_only_from_escalation_until_conclusion(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    scene.world.clock.advance(minutes=30)
    await scene.tick()
    backup = await scene.as_(scene.backup)
    detail = (await backup.get(url(escalation_id))).json()["data"]
    assert detail["myRole"] == "BACKUP"
    assert detail["escalatedAt"] is not None
    primary = await scene.as_(scene.primary)
    done = await primary.put(url(escalation_id, "/outcome"), json={"outcome": "CONFIRMED_RISK"})
    assert done.status_code == 200
    assert (await backup.get(url(escalation_id))).status_code == 403
    assert (await backup.get("/psychologist/sos-escalations?status=ACKNOWLEDGED")).json()[
        "data"
    ] == []
    assert (
        len((await primary.get("/psychologist/sos-escalations?status=ACKNOWLEDGED")).json()["data"])
        == 1
    )


async def test_accepting_stops_the_clock_and_cancels_the_waiting_email(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    primary = await scene.as_(scene.primary)
    scene.world.mailbox.broken = True
    assert await scene.emails() == []  # thư khẩn chưa gửi được
    scene.world.mailbox.broken = False
    accepted = await primary.post(url(escalation_id, "/accept"))
    assert accepted.status_code == 200
    assert accepted.json()["data"]["state"] == "ACCEPTED"
    assert accepted.json()["data"]["acceptedByMe"] is True
    assert await scene.emails() == []  # đã có người nhận nên thư bị hủy
    scene.world.clock.advance(hours=5)
    assert await scene.tick() == (0, 0)
    assert await scene.state(escalation_id) == "ACCEPTED"
    again = await primary.post(url(escalation_id, "/accept"))
    assert again.status_code == 200
    assert len(await scene.world.audit("SOS_ACCEPTED")) == 1


async def test_two_psychologists_accepting_at_once_only_one_wins(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    scene.world.clock.advance(minutes=30)
    await scene.tick()
    primary, backup = await scene.as_(scene.primary), await scene.as_(scene.backup)
    responses = await asyncio.gather(
        primary.post(url(escalation_id, "/accept")), backup.post(url(escalation_id, "/accept"))
    )
    assert sorted(r.status_code for r in responses) == [200, 409]
    loser = next(r for r in responses if r.status_code == 409)
    assert error_code(loser) == "ERR-SOS-001"
    assert len(await scene.world.audit("SOS_ACCEPTED")) == 1


async def test_concluding_includes_accepting(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    primary = await scene.as_(scene.primary)
    body = {"outcome": "CONFIRMED_RISK"}
    done = await primary.put(url(escalation_id, "/outcome"), json=body)
    data = done.json()["data"]
    assert (data["state"], data["reviewOutcome"]) == ("ACKNOWLEDGED", "CONFIRMED_RISK")
    assert data["acceptedAt"] is not None
    assert data["acknowledgedAt"] is not None
    assert (await primary.put(url(escalation_id, "/outcome"), json=body)).status_code == 200
    other = await primary.put(url(escalation_id, "/outcome"), json={"outcome": "FALSE_POSITIVE"})
    assert (other.status_code, error_code(other)) == (409, "ERR-SOS-002")
    assert len(await scene.world.audit("SOS_ACKNOWLEDGED")) == 1
    assert len(await scene.world.audit("SOS_ACCEPTED")) == 1
    [stat] = await scene.world.database.run(
        "SELECT * FROM anonymized_stat_events WHERE event_type <> 'SOS_KEYWORD_DISMISSED'"
    )
    assert stat["event_type"] == "SOS_CONFIRMED"
    assert str(scene.employee.id) not in str(dict(stat))  # type: ignore[attr-defined]
    assert stat["employee_anon_hash"] == scene.world.container.analytics.hasher.employee(
        scene.employee.id  # type: ignore[attr-defined]
    )
    assert (
        await primary.put(url(escalation_id, "/outcome"), json={"outcome": "x"})
    ).status_code == 422
    assert (await primary.put(url(escalation_id, "/outcome"), json={})).status_code == 422


async def test_a_false_positive_is_counted_separately(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    primary = await scene.as_(scene.primary)
    await primary.put(url(escalation_id, "/outcome"), json={"outcome": "FALSE_POSITIVE"})
    types = await scene.world.database.run("SELECT event_type FROM anonymized_stat_events")
    assert [t["event_type"] for t in types] == ["SOS_FALSE_POSITIVE"]


async def test_someone_elses_acceptance_blocks_conclusion(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    scene.world.clock.advance(minutes=30)
    await scene.tick()
    backup, primary = await scene.as_(scene.backup), await scene.as_(scene.primary)
    assert (await backup.post(url(escalation_id, "/accept"))).status_code == 200
    blocked = await primary.put(url(escalation_id, "/outcome"), json={"outcome": "CONFIRMED_RISK"})
    assert (blocked.status_code, error_code(blocked)) == (409, "ERR-SOS-001")
    again = await primary.post(url(escalation_id, "/accept"))
    assert (again.status_code, error_code(again)) == (409, "ERR-SOS-001")


async def test_list_puts_unanswered_cases_first_and_filters_by_status(scene: Scene) -> None:
    first = await scene.escalate()
    scene.world.clock.advance(minutes=1)
    second = await scene.escalate()
    primary = await scene.as_(scene.primary)
    await primary.post(url(second, "/accept"))
    open_cases = (await primary.get("/psychologist/sos-escalations")).json()
    assert [c["id"] for c in open_cases["data"]] == [str(first), str(second)]
    assert open_cases["meta"]["total"] == 2
    await primary.put(url(first, "/outcome"), json={"outcome": "FALSE_POSITIVE"})
    assert [
        c["id"] for c in (await primary.get("/psychologist/sos-escalations")).json()["data"]
    ] == [str(second)]
    done = (await primary.get("/psychologist/sos-escalations?status=ACKNOWLEDGED")).json()
    assert [c["id"] for c in done["data"]] == [str(first)]
    assert (await primary.get("/psychologist/sos-escalations?status=ALL")).status_code == 422
    assert (await primary.get("/psychologist/sos-escalations?limit=1&page=2")).json()["data"] == []


# ---- Quản trị ----


async def test_admin_sees_only_overdue_cases_without_names_or_ids(scene: Scene) -> None:
    escalation_id = await scene.escalate()
    admin = await scene.as_(scene.admin)
    assert (await admin.get("/admin/sos-escalations")).json()["data"] == []
    scene.world.clock.advance(minutes=30)
    await scene.tick()
    assert (await admin.get("/admin/sos-escalations")).json()["data"] == []
    scene.world.clock.advance(minutes=30)
    await scene.tick()
    response = await admin.get("/admin/sos-escalations")
    [item] = response.json()["data"]
    assert set(item) == {
        "state",
        "waitingWorkingMinutes",
        "notifiedAt",
        "primaryPsychologist",
        "backupPsychologist",
    }
    assert item["waitingWorkingMinutes"] == 60
    assert item["primaryPsychologist"]["fullName"] == scene.primary.full_name  # type: ignore[attr-defined]
    text = response.text
    for secret in (str(escalation_id), str(scene.employee.id), scene.employee.full_name):  # type: ignore[attr-defined]
        assert secret not in text
    # Có người tiếp nhận thì rời khỏi danh sách của Quản trị.
    primary = await scene.as_(scene.primary)
    await primary.post(url(escalation_id, "/accept"))
    assert (await admin.get("/admin/sos-escalations")).json()["data"] == []
    for user in (scene.primary, await scene.world.employee()):
        assert (await (await scene.as_(user)).get("/admin/sos-escalations")).status_code == 403


# ---- chuyển giao giữa ca ----


async def test_reroute_moves_a_running_case_to_the_new_people(scene: Scene) -> None:
    world = scene.world
    escalation_id = await scene.escalate()
    await scene.emails()
    new_primary, new_backup = await world.psychologist(), await world.psychologist()
    world.clock.advance(minutes=20)
    await world.database.run(
        "UPDATE users SET primary_psychologist_id = $1, backup_psychologist_id = $2 WHERE id = $3",
        new_primary.id,
        new_backup.id,
        scene.employee.id,  # type: ignore[attr-defined]
    )
    async with world.container.session_factory() as db, unit_of_work(db):
        moved = await world.container.sos.reroute(db, [scene.employee.id])  # type: ignore[attr-defined]
    assert moved == 1
    old, fresh = await scene.as_(scene.primary), await scene.as_(new_primary)
    assert (await old.get(url(escalation_id))).status_code == 403
    assert (await fresh.get(url(escalation_id))).status_code == 200
    assert [to for to, _, _ in await scene.emails()] == [new_primary.email]
    unread = await world.database.run(
        "SELECT recipient_id FROM notifications WHERE is_read = FALSE"
    )
    assert [n["recipient_id"] for n in unread] == [new_primary.id]
    # Đồng hồ tính lại từ lúc chuyển giao: 20 phút trước đó không còn tính.
    world.clock.advance(minutes=29)
    assert await scene.tick() == (0, 0)
    world.clock.advance(minutes=1)
    assert await scene.tick() == (0, 1)
    assert [to for to, _, _ in await scene.emails()] == [new_backup.email]
    [audit] = await world.audit("SOS_REROUTED")
    assert audit["category"] == "CLINICAL"


async def test_reroute_reopens_a_case_accepted_by_someone_who_lost_it(scene: Scene) -> None:
    world = scene.world
    escalation_id = await scene.escalate()
    await (await scene.as_(scene.primary)).post(url(escalation_id, "/accept"))
    new_primary = await world.psychologist()
    await world.database.run(
        "UPDATE users SET primary_psychologist_id = $1 WHERE id = $2",
        new_primary.id,
        scene.employee.id,  # type: ignore[attr-defined]
    )
    async with world.container.session_factory() as db, unit_of_work(db):
        await world.container.sos.reroute(db, [scene.employee.id])  # type: ignore[attr-defined]
    assert await scene.state(escalation_id) == "SENT_PRIMARY"
    assert [to for to, _, _ in await scene.emails()] == [new_primary.email]
    assert (
        await (await scene.as_(new_primary)).post(url(escalation_id, "/accept"))
    ).status_code == 200


async def test_reroute_ignores_finished_and_unchanged_cases(scene: Scene) -> None:
    world = scene.world
    escalation_id = await scene.escalate()
    async with world.container.session_factory() as db, unit_of_work(db):
        assert await world.container.sos.reroute(db, [scene.employee.id]) == 0  # type: ignore[attr-defined]
        assert await world.container.sos.reroute(db, []) == 0
    primary = await scene.as_(scene.primary)
    await primary.put(url(escalation_id, "/outcome"), json={"outcome": "CONFIRMED_RISK"})
    new_primary = await world.psychologist()
    await world.database.run(
        "UPDATE users SET primary_psychologist_id = $1 WHERE id = $2",
        new_primary.id,
        scene.employee.id,  # type: ignore[attr-defined]
    )
    async with world.container.session_factory() as db, unit_of_work(db):
        assert await world.container.sos.reroute(db, [scene.employee.id]) == 0  # type: ignore[attr-defined]


async def test_a_psychologist_with_an_unfinished_case_is_flagged(scene: Scene) -> None:
    sos = scene.world.container.sos
    async with scene.world.container.session_factory() as db:
        assert not await sos.has_unfinished_for(db, scene.primary.id)  # type: ignore[attr-defined]
    escalation_id = await scene.escalate()
    for person in (scene.primary, scene.backup):
        async with scene.world.container.session_factory() as db:
            assert await sos.has_unfinished_for(db, person.id)  # type: ignore[attr-defined]
    await (await scene.as_(scene.primary)).put(
        url(escalation_id, "/outcome"), json={"outcome": "CONFIRMED_RISK"}
    )
    async with scene.world.container.session_factory() as db:
        assert not await sos.has_unfinished_for(db, scene.primary.id)  # type: ignore[attr-defined]


# ---- vòng quét chịu lỗi ----


async def full_tick(scene: Scene) -> tuple[int, int, int]:
    async with scene.world.container.session_factory() as db:
        result = await scene.world.container.sos.tick(db)
    return result.resolved, result.advanced, result.failed


async def test_one_broken_case_does_not_stop_the_others(scene: Scene) -> None:
    broken, healthy = await scene.open(), await scene.open()
    running = await scene.escalate()
    scene.subject.broken.add(broken)
    scene.world.clock.advance(minutes=30)
    assert await full_tick(scene) == (1, 1, 1)
    assert await scene.state(broken) == "PENDING_AI_CONFIRM"
    assert await scene.state(healthy) == "SENT_PRIMARY"
    assert await scene.state(running) == "PRIMARY_ESCALATED"
    # Nguồn hồi phục thì lượt sau chốt nốt.
    scene.subject.broken.clear()
    assert await full_tick(scene) == (1, 0, 0)
    assert await scene.state(broken) == "SENT_PRIMARY"


async def test_a_case_whose_employee_was_deleted_is_removed_not_retried(scene: Scene) -> None:
    orphan, healthy = await scene.open(), await scene.open()
    await scene.world.database.run(
        "UPDATE sos_escalations SET employee_id = NULL WHERE id = $1", orphan
    )
    scene.world.clock.advance(seconds=31)
    assert await full_tick(scene) == (2, 0, 0)
    assert await scene.state(orphan) == "(không còn)"
    assert await scene.state(healthy) == "SENT_PRIMARY"
    assert await full_tick(scene) == (0, 0, 0)


async def test_no_active_admin_is_reported(scene: Scene, caplog: pytest.LogCaptureFixture) -> None:
    await scene.world.database.run("UPDATE users SET status = 'DEACTIVATED' WHERE role = 'ADMIN'")
    escalation_id = await scene.escalate()
    for _ in range(2):  # chính -> dự phòng -> Quản trị
        scene.world.clock.advance(minutes=30)
        await full_tick(scene)
    assert await scene.state(escalation_id) == "ADMIN_NOTIFIED"
    assert "sos_no_admin_to_notify" in caplog.text
