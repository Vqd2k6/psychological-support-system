"""Cổng Tâm lý viên: quyền, đọc bài, trạng thái hồ sơ, ghi mã hóa, lưu trữ."""

import json
from datetime import timedelta
from uuid import UUID, uuid4

import pytest

from app.core.auth import Role
from app.modules.identity.types import UserStatus
from tests.care_scene import CALM, QUIZ, SOS_TEXT, CareScene, build_scene
from tests.support import World, detail_codes, error_code


@pytest.fixture
async def scene(world: World) -> CareScene:
    return await build_scene(world)


async def test_reading_a_submission_locks_retraction(scene: CareScene) -> None:
    case_id, session_id = await scene.submit_chat()
    [summary] = (await scene.doctor.get("/psychologist/cases")).json()["data"]
    assert (summary["id"], summary["pendingSubmissions"], summary["status"]) == (
        case_id,
        1,
        "PENDING_REVIEW",
    )
    assert summary["employee"]["fullName"] == "Trần Thị Bình"

    url = f"/psychologist/cases/{case_id}/submissions/{session_id}"
    content = (await scene.doctor.get(url)).json()["data"]
    assert next(m["content"] for m in content["messages"]) == CALM
    assert content["reviewedAt"] is None  # xem chưa phải là đã đọc

    first = (await scene.doctor.post(f"{url}/read")).json()["data"]
    assert first["caseStatus"] == "REVIEWED"
    scene.world.clock.advance(hours=1)
    again = (await scene.doctor.post(f"{url}/read")).json()["data"]
    assert again["reviewedAt"] == first["reviewedAt"]
    assert len(await scene.world.audit("SUBMISSION_READ")) == 1

    retracted = await scene.worker.post(f"/chat/sessions/{session_id}/retract")
    assert (retracted.status_code, error_code(retracted)) == (409, "ERR-CHAT-004")


async def test_retracted_session_disappears_from_the_case(scene: CareScene) -> None:
    case_id, session_id = await scene.submit_chat()
    assert (await scene.worker.post(f"/chat/sessions/{session_id}/retract")).status_code == 200
    assert (await scene.detail(case_id))["submissions"] == []
    url = f"/psychologist/cases/{case_id}/submissions/{session_id}"
    assert (await scene.doctor.get(url)).status_code == 403


async def test_only_the_primary_psychologist_gets_in(scene: CareScene) -> None:
    """Người khác, kể cả dự phòng, nhận đúng câu trả lời như khi hồ sơ không tồn tại."""
    case_id, session_id = await scene.submit_chat()
    outsider = await scene.world.login_as(await scene.world.psychologist())
    backup = await scene.world.login_as(scene.backup)
    missing = (await outsider.get(f"/psychologist/cases/{uuid4()}")).json()
    for client in (outsider, backup):
        base = f"/psychologist/cases/{case_id}"
        response = await client.get(base)
        assert (response.status_code, response.json()) == (403, missing)
        assert (await client.get(f"{base}/submissions/{session_id}")).status_code == 403
        assert (await client.post(f"{base}/submissions/{session_id}/read")).status_code == 403
        assert (await client.put(f"{base}/notes", json={"content": "x"})).status_code == 403
        assert (await client.post(f"{base}/archive")).status_code == 403
        assert (await client.get("/psychologist/cases")).json()["meta"]["total"] == 0


async def test_steps_require_the_previous_one(scene: CareScene) -> None:
    case_id = str(await scene.world.case(scene.employee, scene.primary))
    base = f"/psychologist/cases/{case_id}"
    future = (scene.world.clock.now() + timedelta(days=1)).isoformat()
    body = {"scheduledAt": future, "details": "Phòng 302"}
    nothing_sent = await scene.doctor.put(f"{base}/appointment", json=body)
    assert (error_code(nothing_sent), detail_codes(nothing_sent)) == (
        "ERR-CASE-003",
        {"NO_SUBMISSION"},
    )
    plan = {
        "goal": "a",
        "employeeActions": "b",
        "specialistSupport": "c",
        "reviewDate": "2030-01-01",
    }
    no_appointment = await scene.doctor.put(f"{base}/plan", json=plan)
    assert detail_codes(no_appointment) == {"NO_APPOINTMENT"}
    past = body | {"scheduledAt": (scene.world.clock.now() - timedelta(minutes=1)).isoformat()}
    assert detail_codes(await scene.doctor.put(f"{base}/appointment", json=past)) == {"IN_THE_PAST"}
    early = await scene.doctor.post(f"{base}/archive")
    assert (early.status_code, error_code(early)) == (422, "ERR-CASE-001")


async def test_full_case_flow_then_archive(scene: CareScene) -> None:
    case_id, session_id = await scene.submit_chat()
    base = f"/psychologist/cases/{case_id}"
    await scene.doctor.post(f"{base}/submissions/{session_id}/read")
    advice = await scene.doctor.create(f"{base}/advice", json={"content": "Nghỉ sớm nhé."})
    assert advice.status_code == 201
    await scene.schedule(case_id)
    assert (await scene.detail(case_id))["case"]["status"] == "SCHEDULED"
    plan = await scene.save_plan(case_id)
    assert plan["reviewState"] == "ON_TRACK"
    # Đặt lại lịch không kéo trạng thái lùi về SCHEDULED.
    await scene.schedule(case_id, days=3)
    await scene.doctor.put(f"{base}/notes", json={"content": "Cần theo dõi giấc ngủ."})
    await scene.evaluate(case_id, sources=["CHAT"])

    detail = await scene.detail(case_id)
    assert detail["case"]["status"] == "PLAN_ACTIVE"
    assert detail["privateNotes"] == "Cần theo dõi giấc ngủ."
    assert detail["advice"][0]["content"] == "Nghỉ sớm nhé."
    assert detail["appointment"]["details"] == "Phòng 302\nMang theo sổ."
    assert detail["plan"]["goal"] == "Ngủ đủ giấc"
    assert detail["evaluations"][0]["severityLevel"] == "L2_MILD"
    assert {e["action"] for e in detail["timeline"]} >= {"ADVICE_SENT", "PLAN_SAVED"}
    assert detail["employee"]["email"] == scene.employee.email

    stored = await scene.world.database.value(
        "SELECT private_notes_encrypted || a.content_encrypted || p.goal_encrypted "
        "FROM psychology_cases c JOIN psychologist_advice a ON a.case_id = c.id "
        "JOIN support_plans p ON p.case_id = c.id"
    )
    assert "giấc" not in stored
    assert "Nghỉ sớm" not in stored
    for row in await scene.world.audit("PRIVATE_NOTES_UPDATED"):
        assert row["metadata"] == "{}"

    archived = await scene.doctor.post(f"{base}/archive")
    assert archived.json()["data"]["status"] == "ARCHIVED"
    repeat = await scene.doctor.post(f"{base}/archive")
    assert repeat.json() == archived.json()
    for method, path, body in (
        ("PUT", "notes", {"content": "x"}),
        ("POST", "advice", {"content": "x"}),
    ):
        refused = await scene.doctor.request(method, f"{base}/{path}", json=body, key=uuid4())
        assert (refused.status_code, error_code(refused)) == (409, "ERR-CASE-002")
    assert (await scene.detail(case_id))["case"]["readOnly"] is True

    # Bài gửi mới mở đợt mới; đợt cũ nằm ở tiền sử.
    await scene.submit_assessment()
    new_case = await scene.case_id()
    assert new_case != case_id
    [previous] = (await scene.detail(new_case))["previousCases"]
    assert previous["id"] == case_id
    tabs = {
        tab: (await scene.doctor.get(f"/psychologist/cases?tab={tab}")).json()["data"]
        for tab in ("ACTIVE", "ARCHIVED", "PLANS", "FROZEN")
    }
    assert [c["id"] for c in tabs["ACTIVE"]] == [new_case]
    assert [c["id"] for c in tabs["ARCHIVED"]] == [case_id]
    assert tabs["PLANS"] == tabs["FROZEN"] == []


async def test_assessment_content_and_search(scene: CareScene) -> None:
    submission_id = await scene.submit_assessment(["Việc nhiều quá.", None, "Mình muốn nói thêm."])
    case_id = await scene.case_id()
    url = f"/psychologist/cases/{case_id}/submissions/{submission_id}"
    content = (await scene.doctor.get(url)).json()["data"]
    assert content["kind"] == "ASSESSMENT"
    assert content["quizChoices"] == QUIZ
    assert content["notReadyCount"] == 2
    assert content["openAnswers"] == [
        {"position": 1, "answer": "Việc nhiều quá.", "triggeredSos": False},
        {"position": 3, "answer": "Mình muốn nói thêm.", "triggeredSos": False},
    ]
    assert content["questionSet"] == 2
    # Bài nộp trước khi đổi bộ câu hỏi (migration 0008) vẫn được đọc theo bộ cũ.
    await scene.world.database.run("UPDATE assessment_submissions SET question_set = 1")
    assert (await scene.doctor.get(url)).json()["data"]["questionSet"] == 1
    for query, expected in (("bình", 1), (scene.employee.email[:12], 1), ("khong-ai", 0)):
        found = await scene.doctor.get("/psychologist/cases", params={"q": query})
        assert found.json()["meta"]["total"] == expected, query


async def test_sos_case_is_flagged_on_list_and_dashboard(scene: CareScene) -> None:
    await scene.send_chat(SOS_TEXT)
    case_id = await scene.case_id()
    [summary] = (await scene.doctor.get("/psychologist/cases")).json()["data"]
    assert (summary["hasOpenSos"], summary["pendingSubmissions"]) == (True, 1)
    dashboard = (await scene.doctor.get("/psychologist/dashboard")).json()["data"]
    assert dashboard["kpis"] == {
        "pendingSubmissions": 1,
        "pendingSos": 1,
        "activePlans": 0,
        "plansDue": 0,
        "archivedCases": 0,
    }
    [banner] = dashboard["sosBanner"]
    assert dashboard["routedSos"] == []
    [submission] = (await scene.detail(case_id))["submissions"]
    assert submission["sos"] == {
        "escalationId": banner["id"],
        "state": "SENT_PRIMARY",
        "outcome": None,
    }


async def test_plan_review_states_and_ordering(scene: CareScene) -> None:
    case_id, _ = await scene.submit_chat()
    await scene.schedule(case_id)
    await scene.save_plan(case_id, review_in=0)
    [listed] = (await scene.doctor.get("/psychologist/cases?tab=PLANS")).json()["data"]
    assert listed["plan"]["reviewState"] == "DUE_TODAY"
    scene.world.clock.advance(days=2)
    # Phiên đăng nhập tính theo giờ thật của Redis nên vẫn còn.
    assert (await scene.detail(case_id))["plan"]["reviewState"] == "OVERDUE"
    kpis = (await scene.doctor.get("/psychologist/dashboard")).json()["data"]["kpis"]
    assert (kpis["activePlans"], kpis["plansDue"]) == (1, 1)


async def test_assessment_invitation(scene: CareScene) -> None:
    url = f"/psychologist/employees/{scene.employee.id}/assessment-invitations"
    sent = await scene.doctor.create(url, json={"reasonForContact": "Hỏi thăm sau dự án"})
    assert sent.status_code == 201
    case_id = sent.json()["data"]["caseId"]
    assert (await scene.detail(case_id))["case"]["reasonForContact"] == "Hỏi thăm sau dự án"
    [notice] = (await scene.worker.get("/notifications")).json()["data"]["items"]
    assert notice["targetRoute"] == "/employee/assessment"
    assert "Hỏi thăm" not in str(notice)

    pending = await scene.world.employee(scene.primary, status=UserStatus.PENDING)
    stranger = await scene.world.employee()
    admin = await scene.world.user(Role.ADMIN)
    for target, status in ((pending.id, 409), (stranger.id, 403), (admin.id, 403), (uuid4(), 403)):
        refused = await scene.doctor.create(
            f"/psychologist/employees/{target}/assessment-invitations", json={}
        )
        assert refused.status_code == status, refused.text


async def test_statistics_are_anonymous_and_counted_once(scene: CareScene) -> None:
    case_id, _ = await scene.submit_chat()
    await scene.schedule(case_id)
    await scene.save_plan(case_id)
    await scene.save_plan(case_id, review_in=14)
    await scene.evaluate(case_id, issueCategoryCodes=["WORKLOAD", "MOTIVATION"])
    rows = await scene.world.database.run(
        "SELECT event_type, metadata_codes::text AS codes, case_anon_hash, employee_anon_hash, "
        "row_to_json(e)::text AS everything FROM anonymized_stat_events e "
        "WHERE event_type IN ('PLAN_ACTIVE', 'EVALUATION_SAVED') ORDER BY seq"
    )
    assert [row["event_type"] for row in rows] == ["PLAN_ACTIVE", "EVALUATION_SAVED"]
    evaluation = json.loads(rows[1]["codes"])
    assert evaluation == {
        "severity_level": "L2_MILD",
        "progress_status": "NEW",
        "issue_category_codes": ["WORKLOAD", "MOTIVATION"],
    }
    hasher = scene.world.container.analytics.hasher
    assert rows[1]["case_anon_hash"] == hasher.case(UUID(case_id))
    assert rows[1]["employee_anon_hash"] == hasher.employee(scene.employee.id)
    # Không có mã thật và không có giờ phút.
    assert case_id not in rows[1]["everything"]
    assert str(scene.employee.id) not in rows[1]["everything"]
    assert "created_at" not in rows[1]["everything"]


async def test_employee_sees_progress_without_private_parts(scene: CareScene) -> None:
    empty = (await scene.worker.get("/employee/progress")).json()["data"]
    assert empty == {"current": None, "previous": []}

    case_id, session_id = await scene.submit_chat()
    base = f"/psychologist/cases/{case_id}"
    await scene.schedule(case_id)
    plan = await scene.save_plan(case_id)
    await scene.doctor.put(f"{base}/notes", json={"content": "Bí mật chuyên môn"})
    await scene.evaluate(case_id, severityLevel="L4_HIGH")
    await scene.doctor.post(f"{base}/submissions/{session_id}/read")

    response = await scene.worker.get("/employee/progress")
    current = response.json()["data"]["current"]
    assert current["canCheckin"] is True
    assert current["psychologistName"] == scene.primary.full_name
    assert current["submissions"][0]["reviewed"] is True
    assert current["plan"]["id"] == plan["id"]
    for secret in ("Bí mật", "L4_HIGH", "privateNotes", "evaluations", '"sos"', "reviewState"):
        assert secret not in response.text, secret

    url = f"/employee/plans/{plan['id']}/checkins"
    sent = await scene.worker.create(url, json={"progressNote": "Ngủ tốt hơn", "barriersNote": " "})
    assert sent.status_code == 201
    assert sent.json()["data"]["barriersNote"] is None
    [seen] = (await scene.detail(case_id))["checkins"]
    assert seen["progressNote"] == "Ngủ tốt hơn"
    [listed] = (await scene.doctor.get("/psychologist/cases?tab=PLANS")).json()["data"]
    assert listed["plan"]["checkinCount"] == 1
    notices = (await scene.doctor.get("/notifications")).json()["data"]["items"]
    assert f"/psychologist/cases/{case_id}" in [n["targetRoute"] for n in notices]

    other = await scene.world.login_as(await scene.world.employee())
    assert (await other.get("/employee/progress", params={"caseId": case_id})).status_code == 403
    assert (await other.create(url, json={"progressNote": "x"})).status_code == 403
    assert (await other.get("/employee/progress")).json()["data"]["current"] is None


async def test_archived_case_is_read_only_for_the_employee(scene: CareScene) -> None:
    case_id, _ = await scene.submit_chat()
    await scene.schedule(case_id)
    plan = await scene.save_plan(case_id)
    await scene.evaluate(case_id)
    await scene.doctor.post(f"/psychologist/cases/{case_id}/archive")
    current = (await scene.worker.get("/employee/progress")).json()["data"]["current"]
    assert (current["caseId"], current["readOnly"], current["canCheckin"]) == (case_id, True, False)
    refused = await scene.worker.create(
        f"/employee/plans/{plan['id']}/checkins", json={"progressNote": "x"}
    )
    assert (refused.status_code, error_code(refused)) == (409, "ERR-CASE-002")

    await scene.submit_assessment()
    data = (await scene.worker.get("/employee/progress")).json()["data"]
    assert data["current"]["caseId"] != case_id
    assert [c["caseId"] for c in data["previous"]] == [case_id]
    old = await scene.worker.get("/employee/progress", params={"caseId": case_id})
    assert old.json()["data"]["current"]["readOnly"] is True


SUBMISSIONS = "/psychologist/submissions"


async def test_submissions_tab_order_and_filters(scene: CareScene) -> None:
    """Tab Báo cáo & Phiên chat: có SOS chưa đọc, rồi chờ đọc, rồi đã đọc; mới nhất trước."""
    case_id, read_id = await scene.submit_chat()
    await scene.doctor.post(f"/psychologist/cases/{case_id}/submissions/{read_id}/read")
    scene.world.clock.advance(minutes=5)
    _, retracted_id = await scene.submit_chat()
    assert (await scene.worker.post(f"/chat/sessions/{retracted_id}/retract")).status_code == 200
    scene.world.clock.advance(minutes=5)
    assessment_id = await scene.submit_assessment()
    scene.world.clock.advance(minutes=5)
    sos_id = str(await scene.send_chat(SOS_TEXT))
    scene.world.clock.advance(minutes=5)
    _, newest_id = await scene.submit_chat()

    page = (await scene.doctor.get(SUBMISSIONS)).json()
    ids = [item["id"] for item in page["data"]]
    assert ids == [sos_id, newest_id, assessment_id, read_id]
    assert page["meta"]["total"] == 4
    first = page["data"][0]
    assert (first["caseId"], first["kind"], first["reviewedAt"]) == (case_id, "CHAT", None)
    assert first["employee"]["fullName"] == "Trần Thị Bình"
    assert first["sos"]["state"] == "SENT_PRIMARY"
    assert "messages" not in first

    async def listed(**params: object) -> list[str]:
        response = await scene.doctor.get(SUBMISSIONS, params=params)
        assert response.status_code == 200, response.text
        return [item["id"] for item in response.json()["data"]]

    assert await listed(status="PENDING") == ids[:3]
    assert await listed(status="READ") == [read_id]
    assert await listed(page=2, limit=2) == ids[2:]
    assert (await scene.doctor.get(SUBMISSIONS, params={"status": "DONE"})).status_code == 422

    # Tâm lý viên dự phòng và người ngoài không thấy bài nào.
    for user in (scene.backup, await scene.world.psychologist()):
        other = await scene.world.login_as(user)
        assert (await other.get(SUBMISSIONS)).json()["meta"]["total"] == 0


async def test_submissions_tab_keeps_archived_cases(scene: CareScene) -> None:
    case_id, session_id = await scene.submit_chat()
    base = f"/psychologist/cases/{case_id}"
    await scene.doctor.post(f"{base}/submissions/{session_id}/read")
    await scene.evaluate(case_id)
    assert (await scene.doctor.post(f"{base}/archive")).status_code == 200
    scene.world.clock.advance(minutes=5)
    assessment_id = await scene.submit_assessment()
    new_case = await scene.case_id()

    data = (await scene.doctor.get(SUBMISSIONS)).json()["data"]
    assert [(item["id"], item["caseId"]) for item in data] == [
        (assessment_id, new_case),
        (session_id, case_id),
    ]
