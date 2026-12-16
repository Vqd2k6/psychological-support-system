"""Xóa dữ liệu của người nghỉ việc: tác vụ 02:00 và yêu cầu xóa sớm (D13, D25)."""

from datetime import datetime
from io import BytesIO
from typing import Any
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from PIL import Image

from app.core.auth import Role
from tests.care_scene import SOS_TEXT, CareScene, build_scene
from tests.support import Api, User, World, detail_codes, error_code

ADMIN_URL = "/admin/erasure-requests"
PSY_URL = "/psychologist/erasure-requests"
# Mọi bảng giữ nội dung tâm lý của nhân viên.
CONTENT = (
    "ai_chat_sessions",
    "ai_chat_messages",
    "assessment_submissions",
    "psychologist_advice",
    "psychologist_evaluations",
    "appointments",
    "support_plans",
    "progress_checkins",
)


@pytest.fixture
async def scene(world: World) -> CareScene:
    return await build_scene(world)


def _png() -> bytes:
    buffer = BytesIO()
    Image.new("RGB", (8, 8)).save(buffer, "PNG")
    return buffer.getvalue()


_PNG = _png()


async def fill_case(scene: CareScene) -> str:
    """Một hồ sơ có đủ mọi loại dữ liệu, thêm một phiên chat riêng tư."""
    case_id, _ = await scene.submit_chat()
    await scene.submit_assessment()
    await scene.send_chat()
    await scene.evaluate(case_id)
    await scene.schedule(case_id)
    plan = await scene.save_plan(case_id)
    checkin = await scene.worker.create(
        f"/employee/plans/{plan['id']}/checkins", json={"progressNote": "Đã đi bộ."}
    )
    assert checkin.status_code == 201, checkin.text
    base = f"/psychologist/cases/{case_id}"
    assert (await scene.doctor.put(f"{base}/notes", json={"content": "Ghi chú"})).status_code == 200
    advice = await scene.doctor.create(f"{base}/advice", json={"content": "Nghỉ ngơi nhé."})
    assert advice.status_code == 201, advice.text
    return case_id


async def admin_client(world: World) -> Api:
    return await world.login_as(await world.user(Role.ADMIN))


async def deactivate(admin: Api, employee: User) -> None:
    response = await admin.post(f"/admin/users/{employee.id}/deactivate")
    assert response.status_code == 200, response.text


async def counts(world: World) -> dict[str, int]:
    return {table: await world.database.value(f"SELECT count(*) FROM {table}") for table in CONTENT}


async def case_row(world: World, case_id: str) -> dict[str, Any]:
    [row] = await world.database.run("SELECT * FROM psychology_cases WHERE id = $1", case_id)
    return dict(row)


async def purge(world: World) -> int:
    return await world.container.wiper.purge_offboarded(world.container.session_factory)


async def close_sos(world: World) -> None:
    await world.database.run("UPDATE sos_escalations SET state = 'ACKNOWLEDGED'")


async def test_purge_after_the_retention_period(scene: CareScene) -> None:
    world = scene.world
    case_id = await fill_case(scene)
    await deactivate(await admin_client(world), scene.employee)
    stats = await world.database.value("SELECT count(*) FROM anonymized_stat_events")

    assert await purge(world) == 0
    assert all((await counts(world)).values())

    world.clock.advance(days=400)
    assert await purge(world) == 1

    assert not any((await counts(world)).values())
    row = await case_row(world, case_id)
    assert (row["status"], row["employee_id"]) == ("PURGED", None)
    assert row["private_notes_encrypted"] is row["reason_for_contact_encrypted"] is None
    left = await world.database.value(
        "SELECT count(*) FROM notifications WHERE recipient_id = $1", scene.employee.id
    )
    assert left == 0
    assert await world.database.value("SELECT count(*) FROM anonymized_stat_events") == stats
    assert len(await world.audit("CASE_PURGED")) == 1
    assert await purge(world) == 0


async def test_purge_also_removes_relax_garden_and_image_quota_data(scene: CareScene) -> None:
    world = scene.world
    created = await scene.worker.create("/relax/certificates", json={"activityType": "BREATH"})
    assert created.status_code == 201, created.text
    consented = await scene.worker.put("/games/dear-little-me/consent", json={"version": "v1"})
    assert consented.status_code == 200, consented.text
    generated = await scene.worker.create(
        "/games/dear-little-me/images", files={"image": ("a.png", _PNG, "image/png")}
    )
    assert generated.status_code == 201, generated.text
    other = await world.employee()
    colleague = await world.login_as(other)
    flower = await colleague.create(
        "/games/secret-garden/flowers",
        json={"flowerType": "DAISY", "content": "Chào cả nhà.", "x": 0.2, "y": 0.4},
    )
    flower_id = flower.json()["data"]["id"]
    planted = await scene.worker.create(
        "/games/secret-garden/flowers",
        json={"flowerType": "TULIP", "content": "Mình ổn.", "x": 0.6, "y": 0.3},
    )
    assert planted.status_code == 201, planted.text
    picked = await scene.worker.post(f"/games/secret-garden/flowers/{flower_id}/pick")
    assert picked.status_code == 200, picked.text
    await scene.worker.put(f"/games/secret-garden/flowers/{flower_id}/heart")
    await deactivate(await admin_client(world), scene.employee)

    world.clock.advance(days=400)
    await purge(world)

    assert await world.database.value("SELECT count(*) FROM relax_certificates") == 0
    rows = await world.database.run(
        "SELECT author_id, heart_count, picked_by FROM secret_garden_flowers"
    )
    # Chỉ còn hoa của đồng nghiệp; tim và dấu người hái của người đã xóa không còn.
    assert [(r["author_id"], r["heart_count"], r["picked_by"]) for r in rows] == [
        (other.id, 0, None)
    ]
    assert await world.database.value("SELECT count(*) FROM secret_garden_hearts") == 0
    assert await world.database.value("SELECT count(*) FROM ai_generation_quotas") == 0


async def test_purge_waits_for_open_sos_and_keeps_its_record(scene: CareScene) -> None:
    world = scene.world
    await scene.send_chat(SOS_TEXT)
    case_id = await scene.case_id()
    await deactivate(await admin_client(world), scene.employee)
    world.clock.advance(days=400)

    assert await purge(world) == 0
    assert (await case_row(world, case_id))["status"] == "FROZEN_OFFBOARDED"

    await close_sos(world)
    assert await purge(world) == 1
    assert not any((await counts(world)).values())
    [record] = await world.database.run("SELECT * FROM sos_escalations")
    assert record["session_id"] is None
    assert record["employee_id"] == scene.employee.id
    assert record["legal_retain_until"] > world.clock.now()

    world.clock.advance(days=800)
    await purge(world)
    assert await world.database.value("SELECT count(*) FROM sos_escalations") == 0


async def test_purge_spares_new_data_of_a_rehired_employee(scene: CareScene) -> None:
    world = scene.world
    case_id, _ = await scene.submit_chat()
    await deactivate(await admin_client(world), scene.employee)
    await world.database.run(
        "UPDATE users SET status = 'ACTIVE', deactivated_at = NULL WHERE id = $1",
        scene.employee.id,
    )
    await world.database.run(
        "INSERT INTO ai_chat_sessions (id, employee_id, title) VALUES ($1, $2, 'Đợt mới')",
        uuid4(),
        scene.employee.id,
    )
    world.clock.advance(days=400)

    assert await purge(world) == 1

    assert (await case_row(world, case_id))["status"] == "PURGED"
    titles = await world.database.run("SELECT title FROM ai_chat_sessions")
    assert [row["title"] for row in titles] == ["Đợt mới"]


async def test_admin_cannot_tell_who_has_a_case(scene: CareScene) -> None:
    world = scene.world
    await fill_case(scene)
    admin = await admin_client(world)
    without_case = await world.employee(scene.primary, scene.backup)

    def body(user: User, psychologist: User = scene.primary) -> dict[str, str]:
        return {"userId": str(user.id), "assignedPsychologistId": str(psychologist.id)}

    early = await admin.create(ADMIN_URL, json=body(scene.employee))
    assert (early.status_code, error_code(early)) == (409, "ERR-ERA-002")
    unknown = {**body(scene.employee), "userId": str(uuid4())}
    assert (await admin.create(ADMIN_URL, json=unknown)).status_code == 422
    await deactivate(admin, scene.employee)
    await deactivate(admin, without_case)
    wrong = await admin.create(ADMIN_URL, json=body(scene.employee, without_case))
    assert (wrong.status_code, error_code(wrong)) == (422, "ERR-AUTH-005")
    assert detail_codes(wrong) == {"NOT_ACTIVE"}

    first = await admin.create(ADMIN_URL, json=body(scene.employee))
    second = await admin.create(ADMIN_URL, json=body(without_case))
    assert first.status_code == second.status_code == 201, first.text
    assert first.headers["location"].endswith(first.json()["data"]["id"])
    assert first.json()["data"].keys() == second.json()["data"].keys()
    assert "hasSosRecords" not in first.json()["data"]
    again = await admin.create(ADMIN_URL, json=body(scene.employee))
    assert (again.status_code, error_code(again)) == (409, "ERR-ERA-002")
    assert (await admin.get(ADMIN_URL)).json()["meta"]["total"] == 2


async def test_early_erasure(scene: CareScene) -> None:
    world = scene.world
    case_id = await fill_case(scene)
    admin = await admin_client(world)
    await deactivate(admin, scene.employee)
    body = {"userId": str(scene.employee.id), "assignedPsychologistId": str(scene.backup.id)}
    request_id = (await admin.create(ADMIN_URL, json=body)).json()["data"]["id"]
    execute = f"{PSY_URL}/{request_id}/execute"

    # Chưa được giao thì như không tồn tại.
    assert (await scene.doctor.post(execute)).status_code == 403
    assert (await scene.doctor.get(PSY_URL)).json()["data"] == []
    moved = await admin.patch(
        f"{ADMIN_URL}/{request_id}", json={"assignedPsychologistId": str(scene.primary.id)}
    )
    assert moved.status_code == 200, moved.text
    missing = await admin.patch(
        f"{ADMIN_URL}/{uuid4()}", json={"assignedPsychologistId": str(scene.primary.id)}
    )
    assert missing.status_code == 404

    [listed] = (await scene.doctor.get(PSY_URL)).json()["data"]
    assert (listed["status"], listed["hasSosRecords"], listed["overdue"]) == (
        "IN_PROGRESS",
        False,
        False,
    )
    done = (await scene.doctor.post(execute)).json()["data"]
    assert done["status"] == "COMPLETED"
    assert done["completedAt"] is not None

    assert not any((await counts(world)).values())
    assert (await case_row(world, case_id))["status"] == "PURGED"
    [executed] = await world.audit("ERASURE_EXECUTED")
    assert executed["metadata"] == '{"result": "COMPLETED"}'
    assert "đã hoàn tất" not in str(executed)
    await world.deliver()
    assert any(
        to == scene.employee.email and "đã hoàn tất" in subject
        for to, subject, _ in world.mailbox.sent
    )
    for response in (
        await scene.doctor.post(execute),
        await admin.patch(
            f"{ADMIN_URL}/{request_id}", json={"assignedPsychologistId": str(scene.backup.id)}
        ),
    ):
        assert (response.status_code, error_code(response)) == (409, "ERR-ERA-001")


async def test_early_erasure_with_sos_records(scene: CareScene) -> None:
    world = scene.world
    await scene.send_chat(SOS_TEXT)
    admin = await admin_client(world)
    await deactivate(admin, scene.employee)
    body = {"userId": str(scene.employee.id), "assignedPsychologistId": str(scene.primary.id)}
    request_id = (await admin.create(ADMIN_URL, json=body)).json()["data"]["id"]
    execute = f"{PSY_URL}/{request_id}/execute"

    blocked = await scene.doctor.post(execute)
    assert (blocked.status_code, error_code(blocked)) == (409, "ERR-ERA-003")
    assert (await counts(world))["ai_chat_messages"] > 0

    await close_sos(world)
    done = (await scene.doctor.post(execute)).json()["data"]
    assert (done["status"], done["hasSosRecords"]) == ("PARTIALLY_RETAINED", True)
    assert not any((await counts(world)).values())
    assert await world.database.value("SELECT count(*) FROM sos_escalations") == 1


async def test_due_erasure_is_reminded_once(scene: CareScene) -> None:
    world = scene.world
    admin_user = await world.user(Role.ADMIN)
    admin = await world.login_as(admin_user)
    await deactivate(admin, scene.employee)
    body = {"userId": str(scene.employee.id), "assignedPsychologistId": str(scene.primary.id)}
    assert (await admin.create(ADMIN_URL, json=body)).status_code == 201
    later = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).replace(hour=9, minute=0)
    world.clock.freeze(later)
    world.clock.advance(days=3)

    for _ in range(2):
        async with world.container.session_factory() as db:
            await world.container.digest.run(db)
        world.clock.advance(minutes=1)

    reminded = await world.database.run(
        "SELECT recipient_id FROM notifications WHERE neutral_title = $1",
        "Có yêu cầu xử lý dữ liệu đến hạn",
    )
    assert sorted(row["recipient_id"] for row in reminded) == sorted(
        [admin_user.id, scene.primary.id]
    )
