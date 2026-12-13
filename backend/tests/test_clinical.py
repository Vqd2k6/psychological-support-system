"""Hồ sơ lâm sàng mở cho ca SOS, thống kê ẩn danh và nhật ký nhóm CLINICAL."""

import asyncio
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

import pytest

from app.modules.analytics.public import AnonHasher, StatEventType
from app.modules.audit.public import AuditAction, record
from app.modules.cases.clinical import open_or_find_case
from tests.support import World


async def _open(world: World, employee: UUID, psychologist: UUID) -> UUID:
    async with world.container.session_factory() as db, db.begin():
        return await open_or_find_case(
            db, employee_id=employee, psychologist_id=psychologist, year=2026
        )


async def test_one_open_case_per_employee_even_when_asked_at_once(world: World) -> None:
    employee = await world.employee()
    primary = employee.primary_psychologist_id
    assert primary is not None
    ids = await asyncio.gather(*(_open(world, employee.id, primary) for _ in range(5)))
    assert len(set(ids)) == 1
    assert await world.database.value("SELECT count(*) FROM psychology_cases") == 1
    [row] = await world.database.run(
        "SELECT case_code, status, psychologist_id FROM psychology_cases"
    )
    assert row["case_code"].startswith("WW-CASE-2026-")
    assert (row["status"], row["psychologist_id"]) == ("PENDING_REVIEW", primary)


async def test_case_codes_keep_counting_and_closed_cases_do_not_block(world: World) -> None:
    first, second = await world.employee(), await world.employee()
    one = await _open(world, first.id, first.primary_psychologist_id)  # type: ignore[arg-type]
    other = await _open(world, second.id, second.primary_psychologist_id)  # type: ignore[arg-type]
    assert one != other
    rows = await world.database.run("SELECT case_code FROM psychology_cases ORDER BY case_code")
    numbers = [int(r["case_code"].rsplit("-", 1)[1]) for r in rows]
    # Số tăng liên tục (sequence không quay lại khi xóa dữ liệu thử).
    assert numbers == [numbers[0], numbers[0] + 1]
    await world.database.run("UPDATE psychology_cases SET status = 'ARCHIVED' WHERE id = $1", one)
    again = await _open(world, first.id, first.primary_psychologist_id)  # type: ignore[arg-type]
    assert again != one
    assert await world.database.value("SELECT count(*) FROM psychology_cases") == 3


async def test_existing_open_case_keeps_its_psychologist(world: World) -> None:
    employee = await world.employee()
    keeper = await world.psychologist()
    case_id = await world.case(employee, keeper)
    assert await _open(world, employee.id, employee.primary_psychologist_id) == case_id  # type: ignore[arg-type]


async def test_clinical_audit_entries_must_name_a_case(world: World) -> None:
    async with world.container.session_factory() as db, db.begin():
        with pytest.raises(ValueError, match="CLINICAL"):
            record(db, AuditAction.SOS_ACCEPTED, actor_id=None)
        record(db, AuditAction.SOS_ACCEPTED, actor_id=None, case_id=uuid4())
        with pytest.raises(ValueError, match="khóa metadata"):
            record(
                db,
                AuditAction.SOS_ACCEPTED,
                actor_id=None,
                case_id=uuid4(),
                metadata={"content": "x"},
            )


async def test_hashes_are_stable_one_way_and_keyed() -> None:
    user = uuid4()
    one, other = AnonHasher("a" * 32), AnonHasher("b" * 32)
    assert one.employee(user) == one.employee(user)
    assert len(one.employee(user)) == 64
    assert one.employee(user) != other.employee(user)
    assert one.employee(user) != one.case(uuid4())
    assert str(user) not in one.employee(user)


async def test_events_keep_only_the_date_and_hashes(world: World) -> None:
    analytics = world.container.analytics
    employee = await world.employee()
    hashed = analytics.hasher.employee(employee.id)
    # 18:00 UTC đã sang ngày hôm sau theo giờ Việt Nam.
    world.clock.advance(hours=(18 - world.clock.now().hour) % 24)
    async with world.container.session_factory() as db, db.begin():
        analytics.record_event(
            db,
            StatEventType.CHAT_SUBMITTED,
            employee_hash=hashed,
            department_id=employee.department_id,
            group_id=None,
            codes={"topic": "WORKLOAD"},
        )
    [row] = await world.database.run("SELECT * FROM anonymized_stat_events")
    assert row["employee_anon_hash"] == hashed
    assert str(employee.id) not in str(dict(row))
    local_day = world.clock.now().astimezone(ZoneInfo("Asia/Ho_Chi_Minh")).date()
    assert row["event_date"] == local_day
    assert local_day != world.clock.now().date()
    assert "created_at" not in row


async def test_dismissed_keywords_are_only_counted(world: World) -> None:
    analytics = world.container.analytics
    async with world.container.session_factory() as db, db.begin():
        analytics.record_dismissed(db)
    [row] = await world.database.run("SELECT * FROM anonymized_stat_events")
    assert row["event_type"] == "SOS_KEYWORD_DISMISSED"
    assert (row["employee_anon_hash"], row["case_anon_hash"]) == (None, None)
    assert (row["department_id"], row["group_id"]) == (None, None)
    with pytest.raises(ValueError, match="record_dismissed"):
        async with world.container.session_factory() as db, db.begin():
            analytics.record_event(
                db,
                StatEventType.SOS_KEYWORD_DISMISSED,
                employee_hash="x" * 64,
                department_id=None,
                group_id=None,
            )


async def test_retracting_removes_only_the_latest_submission_of_that_person(world: World) -> None:
    analytics = world.container.analytics
    mine, theirs = analytics.hasher.employee(uuid4()), analytics.hasher.employee(uuid4())
    async with world.container.session_factory() as db, db.begin():
        for who in (mine, theirs, mine):
            analytics.record_event(
                db,
                StatEventType.CHAT_SUBMITTED,
                employee_hash=who,
                department_id=None,
                group_id=None,
            )
        analytics.record_event(
            db, StatEventType.AI_SESSION, employee_hash=mine, department_id=None, group_id=None
        )
    async with world.container.session_factory() as db, db.begin():
        await analytics.retract_submitted(db, mine)
    rows = await world.database.run(
        "SELECT employee_anon_hash AS who, event_type FROM anonymized_stat_events ORDER BY seq"
    )
    assert [(r["who"], r["event_type"]) for r in rows] == [
        (mine, "CHAT_SUBMITTED"),
        (theirs, "CHAT_SUBMITTED"),
        (mine, "AI_SESSION"),
    ]
    async with world.container.session_factory() as db, db.begin():
        await analytics.retract_submitted(db, mine)
        await analytics.retract_submitted(db, mine)  # không còn gì để xóa cũng không sao
    assert await world.database.value("SELECT count(*) FROM anonymized_stat_events") == 2
