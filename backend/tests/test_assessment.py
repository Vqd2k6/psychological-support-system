"""Tự đánh giá cấu trúc: kiểm tra câu mở (D40), SOS từ câu mở, nộp bài."""

import asyncio
import json
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest

from app.modules.ai.public import RiskLevel
from app.modules.assessment.models import AssessmentSubmission
from app.modules.assessment.public import AnswerBook
from app.modules.safety.public import seed_keywords
from tests.support import Api, User, World

SOS_TEXT = "dạo này mình muốn tự tử"
CALM = "Mình hơi quá tải vì dự án mới."
CHOICES = [3, 4, 2, 6, 0, 1, 2, 3, 4, 5, 6, 3]


class Scene:
    def __init__(self, world: World, employee: User, primary: User, api: Api) -> None:
        self.world, self.employee, self.primary, self.api = world, employee, primary, api

    async def check(self, position: int, answer: str) -> httpx.Response:
        return await self.api.put(f"/assessments/open-answers/{position}", json={"answer": answer})

    async def submit(
        self, answers: list[str | None] | None = None, choices: list[int] | None = None
    ) -> httpx.Response:
        body = {
            "questionSet": 2,
            "openAnswers": answers or [CALM, None, None],
            "quizChoices": choices or CHOICES,
        }
        return await self.api.create("/assessments", json=body)

    async def count(self, table: str, where: str = "TRUE") -> int:
        return int(await self.world.database.value(f"SELECT count(*) FROM {table} WHERE {where}"))

    async def settle(self) -> None:
        await self.world.container.assessment.idle()

    async def rows(self) -> list[dict[str, Any]]:
        found = await self.world.database.run("SELECT * FROM assessment_submissions")
        return [dict(row) for row in found]

    async def read(self, submission_id: UUID) -> tuple[list[str | None], dict[int, str]]:
        """Câu mở và các câu đã kích hoạt SOS, đã giải mã."""
        book = AnswerBook(self.world.container.cipher)
        async with self.world.container.session_factory() as db:
            submission = await db.get(AssessmentSubmission, submission_id)
            assert submission is not None
            return book.answers(submission), book.triggers(submission)

    async def event_types(self) -> list[str]:
        rows = await self.world.database.run(
            "SELECT event_type FROM anonymized_stat_events ORDER BY seq"
        )
        return [row["event_type"] for row in rows]


@pytest.fixture
async def scene(world: World) -> Scene:
    async with world.container.session_factory() as db:
        await seed_keywords(db)
    primary, backup = await world.psychologist(), await world.psychologist()
    employee = await world.employee(primary, backup)
    return Scene(world, employee, primary, await world.login_as(employee))


# ---- kiểm tra câu mở ----


async def test_a_harmless_answer_leaves_nothing_behind(scene: Scene) -> None:
    response = await scene.check(1, CALM)
    assert response.status_code == 200
    assert response.json() == {"data": {"sosTriggered": False}}
    for table in ("assessment_submissions", "sos_escalations", "anonymized_stat_events"):
        assert await scene.count(table) == 0, table


async def test_a_group_one_answer_saves_a_draft_and_shows_the_sos_block(scene: Scene) -> None:
    response = await scene.check(2, SOS_TEXT)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["sosTriggered"] is True
    assert data["sos"]["state"] == "SOS_PENDING_CONFIRM"
    assert data["sos"]["hotlines"]
    assert data["sos"]["responseNotice"]
    await scene.settle()
    [draft] = await scene.rows()
    assert (draft["status"], draft["triggered_sos"]) == ("DRAFT", True)
    assert draft["case_id"] is not None  # ca đã gửi nên đã có hồ sơ
    assert SOS_TEXT not in draft["open_answers_encrypted"]
    assert draft["sos_answer_encrypted"] is not None
    [escalation] = await scene.world.database.run("SELECT * FROM sos_escalations")
    assert escalation["assessment_id"] == draft["id"]
    assert (escalation["state"], escalation["ai_risk_level"]) == ("SENT_PRIMARY", "HIGH_RISK")
    await scene.world.deliver()
    assert [to for to, _, _ in scene.world.mailbox.sent] == [scene.primary.email]


async def test_the_psychologist_reads_the_answer_even_though_nothing_was_submitted(
    scene: Scene,
) -> None:
    await scene.check(1, SOS_TEXT)
    await scene.settle()
    primary = await scene.world.login_as(scene.primary)
    [case] = (await primary.get("/psychologist/sos-escalations")).json()["data"]
    detail = (await primary.get(f"/psychologist/sos-escalations/{case['id']}")).json()["data"]
    assert detail["source"] == "ASSESSMENT"
    assert [(a["position"], a["answer"], a["triggeredSos"]) for a in detail["openAnswers"]] == [
        (1, SOS_TEXT, True)
    ]
    assert detail["messages"] == []


async def test_the_closing_answer_runs_sos_before_anything_is_submitted(scene: Scene) -> None:
    response = await scene.check(3, SOS_TEXT)
    assert response.json()["data"]["sosTriggered"] is True
    await scene.settle()
    [draft] = await scene.rows()
    assert (draft["status"], draft["question_set"]) == ("DRAFT", 2)
    assert await scene.read(draft["id"]) == ([None, None, SOS_TEXT], {3: SOS_TEXT})
    primary = await scene.world.login_as(scene.primary)
    [case] = (await primary.get("/psychologist/sos-escalations")).json()["data"]
    detail = (await primary.get(f"/psychologist/sos-escalations/{case['id']}")).json()["data"]
    assert detail["questionSet"] == 2
    assert [(a["position"], a["answer"]) for a in detail["openAnswers"]] == [(3, SOS_TEXT)]


async def test_a_figure_of_speech_deletes_the_draft_and_every_trace(scene: Scene) -> None:
    scene.world.ai.rules = {"tự tử": RiskLevel.LOW_RISK}
    response = await scene.check(1, "Cái báo cáo này làm mình muốn tự tử")
    assert response.json()["data"]["sosTriggered"] is True  # khối SOS vẫn hiện ngay
    await scene.settle()
    for table in ("assessment_submissions", "sos_escalations", "psychology_cases", "email_outbox"):
        assert await scene.count(table) == 0, table
    assert await scene.count("audit_logs", "category = 'CLINICAL'") == 0
    assert await scene.event_types() == ["SOS_KEYWORD_DISMISSED"]


@pytest.mark.parametrize("failure", ["unavailable", "blocked"])
async def test_when_the_ai_cannot_confirm_the_answer_is_sent_anyway(
    scene: Scene, failure: str
) -> None:
    scene.world.ai.fail() if failure == "unavailable" else scene.world.ai.block()
    await scene.check(1, SOS_TEXT)
    await scene.settle()
    level = await scene.world.database.value("SELECT ai_risk_level FROM sos_escalations")
    assert level == "TIMEOUT_FALLBACK"


async def test_only_role_and_content_reach_the_model(scene: Scene) -> None:
    await scene.check(1, SOS_TEXT)
    await scene.settle()
    [(name, history)] = scene.world.ai.calls
    assert name == "classify_risk"
    assert [(m.role, m.content) for m in history] == [("user", SOS_TEXT)]
    assert scene.employee.full_name not in repr(scene.world.ai.calls)


async def test_checking_again_keeps_one_draft_and_one_alert(scene: Scene) -> None:
    await scene.check(1, SOS_TEXT)
    await scene.settle()
    again = await scene.check(2, "mình thật sự muốn tự sát")
    assert again.json()["data"]["sosTriggered"] is True
    await scene.settle()
    assert await scene.count("assessment_submissions") == 1
    assert await scene.count("sos_escalations") == 1
    assert await scene.count("email_outbox") == 1
    [draft] = await scene.rows()
    answers, triggers = await scene.read(draft["id"])
    assert triggers == {1: SOS_TEXT, 2: "mình thật sự muốn tự sát"}
    assert answers == [SOS_TEXT, "mình thật sự muốn tự sát", None]


async def test_the_answer_must_not_be_blank_and_the_position_must_exist(scene: Scene) -> None:
    assert (await scene.check(1, "   ")).status_code == 422
    assert (await scene.check(1, "x" * 2001)).status_code == 422
    assert (await scene.check(4, CALM)).status_code == 422
    assert (await scene.api.put("/assessments/open-answers/1", json={})).status_code == 422


# ---- nộp bài ----


async def test_submitting_files_the_assessment_under_the_open_case(scene: Scene) -> None:
    response = await scene.submit([CALM, "Mình muốn nghỉ phép dài.", None])
    assert response.status_code == 201
    data = response.json()["data"]
    assert data["sosTriggered"] is False
    [row] = await scene.rows()
    assert (row["status"], row["not_ready_count"], json.loads(row["quiz_choices"])) == (
        "SUBMITTED",
        2,
        CHOICES,
    )
    assert row["case_id"] is not None
    assert str(row["case_id"]) == data["caseId"]
    assert CALM not in row["open_answers_encrypted"]
    assert row["question_set"] == 2
    [case] = await scene.world.database.run("SELECT * FROM psychology_cases")
    assert (case["employee_id"], case["psychologist_id"]) == (scene.employee.id, scene.primary.id)
    [note] = await scene.world.database.run("SELECT * FROM notifications")
    assert (note["recipient_id"], note["priority"]) == (scene.primary.id, "NORMAL")
    assert note["target_route"] == f"/psychologist/cases/{case['id']}/submissions/{data['id']}"
    assert scene.employee.full_name not in note["neutral_title"]
    [audit] = await scene.world.audit("ASSESSMENT_SUBMITTED")
    assert (audit["category"], audit["case_id"]) == ("CLINICAL", case["id"])
    assert await scene.event_types() == ["ASSESSMENT_SUBMITTED"]
    assert await scene.count("sos_escalations") == 0


async def test_the_open_answers_are_optional(scene: Scene) -> None:
    response = await scene.submit([None, "", "  "])
    assert response.status_code == 201
    [row] = await scene.rows()
    assert await scene.read(row["id"]) == ([None, None, None], {})


async def test_submitting_with_the_same_key_files_it_once(scene: Scene) -> None:
    key = uuid4()
    body = {"questionSet": 2, "openAnswers": [CALM, None, None], "quizChoices": CHOICES}
    first = await scene.api.create("/assessments", key=key, json=body)
    again = await scene.api.create("/assessments", key=key, json=body)
    assert first.json() == again.json()
    assert await scene.count("assessment_submissions") == 1
    assert await scene.count("notifications") == 1


async def test_each_round_is_a_new_submission_in_the_same_case(scene: Scene) -> None:
    await scene.submit()
    await scene.submit()
    assert await scene.count("assessment_submissions") == 2
    assert await scene.count("psychology_cases") == 1


@pytest.mark.parametrize(
    "body",
    [
        {"questionSet": 2, "openAnswers": [CALM, None], "quizChoices": CHOICES},
        {"questionSet": 2, "openAnswers": [CALM, None, None], "quizChoices": CHOICES[:11]},
        {"questionSet": 2, "openAnswers": [CALM, None, None], "quizChoices": [*CHOICES[:11], 7]},
        {"questionSet": 2, "openAnswers": [CALM, None, None], "quizChoices": [*CHOICES[:11], -1]},
        {"questionSet": 2, "openAnswers": [CALM, None, "x" * 2001], "quizChoices": CHOICES},
        {"questionSet": 2, "openAnswers": [CALM, None, None]},
        {"questionSet": 2, "openAnswers": [CALM, None, None], "quizChoices": CHOICES, "extra": 1},
        # Trang mở từ bản cũ: không có `questionSet`, hoặc còn bộ câu 1.
        {"openAnswers": [CALM, None, None], "quizChoices": CHOICES},
        {"questionSet": 1, "openAnswers": [CALM, None, None], "quizChoices": CHOICES},
    ],
)
async def test_invalid_bodies_are_refused(scene: Scene, body: dict[str, Any]) -> None:
    response = await scene.api.create("/assessments", json=body)
    assert response.status_code == 422
    assert await scene.count("assessment_submissions") == 0


# ---- nộp bài kết hợp SOS ----


async def test_submitting_completes_the_sos_draft_instead_of_creating_a_duplicate(
    scene: Scene,
) -> None:
    await scene.check(1, SOS_TEXT)
    await scene.settle()
    [draft] = await scene.rows()
    response = await scene.submit(["Mình đã viết lại câu trả lời cho nhẹ nhàng hơn.", None, None])
    assert response.status_code == 201
    data = response.json()["data"]
    assert data["id"] == str(draft["id"])
    assert data["sosTriggered"] is True
    [row] = await scene.rows()
    assert (row["status"], row["triggered_sos"]) == ("SUBMITTED", True)
    assert row["case_id"] is not None
    assert await scene.count("sos_escalations") == 1
    assert await scene.count("email_outbox") == 1
    assert await scene.count("psychology_cases") == 1
    # Câu đã kích hoạt SOS vẫn được giữ nguyên văn dù nhân viên đã sửa lại.
    primary = await scene.world.login_as(scene.primary)
    [case] = (await primary.get("/psychologist/sos-escalations")).json()["data"]
    detail = (await primary.get(f"/psychologist/sos-escalations/{case['id']}")).json()["data"]
    assert [(a["position"], a["answer"]) for a in detail["openAnswers"]] == [(1, SOS_TEXT)]


async def age_drafts(scene: Scene) -> None:
    await scene.world.database.run(
        "UPDATE assessment_submissions SET created_at = now() - interval '25 hours'"
    )


async def test_a_stale_draft_is_not_reused(scene: Scene) -> None:
    await scene.check(1, SOS_TEXT)
    await scene.settle()
    await age_drafts(scene)
    response = await scene.submit()
    [expired, submitted] = sorted(await scene.rows(), key=lambda r: r["status"])
    assert (expired["status"], submitted["status"]) == ("EXPIRED", "SUBMITTED")
    assert response.json()["data"]["id"] == str(submitted["id"])
    assert response.json()["data"]["sosTriggered"] is False


async def test_a_new_cry_for_help_after_a_day_opens_a_new_draft_and_keeps_the_old_one(
    scene: Scene,
) -> None:
    await scene.check(1, SOS_TEXT)
    await scene.settle()
    await age_drafts(scene)
    later = "Hôm nay mình lại muốn tự tử"
    response = await scene.check(2, later)
    assert response.json()["data"]["sosTriggered"] is True
    await scene.settle()
    [draft, expired] = sorted(await scene.rows(), key=lambda r: r["status"])
    assert (draft["status"], expired["status"]) == ("DRAFT", "EXPIRED")
    assert (await scene.read(draft["id"]))[1] == {2: later}
    assert (await scene.read(expired["id"]))[1] == {1: SOS_TEXT}
    # Mỗi nháp một ca; Tâm lý viên vẫn đọc được câu trong nháp đã hết hạn.
    primary = await scene.world.login_as(scene.primary)
    cases = (await primary.get("/psychologist/sos-escalations")).json()["data"]
    answers = set()
    for case in cases:
        detail = (await primary.get(f"/psychologist/sos-escalations/{case['id']}")).json()
        answers |= {a["answer"] for a in detail["data"]["openAnswers"]}
    assert answers == {SOS_TEXT, later}
    # Nộp bài hoàn tất nháp mới, không đụng nháp cũ.
    response = await scene.submit()
    assert response.json()["data"]["id"] == str(draft["id"])
    statuses = {row["id"]: row["status"] for row in await scene.rows()}
    assert statuses == {draft["id"]: "SUBMITTED", expired["id"]: "EXPIRED"}


async def test_the_nightly_cleanup_closes_stale_drafts_only(scene: Scene) -> None:
    await scene.check(1, SOS_TEXT)
    await scene.settle()
    async with scene.world.container.session_factory() as db:
        assert await scene.world.container.assessment.expire_drafts(db) == 0
    await age_drafts(scene)
    async with scene.world.container.session_factory() as db:
        assert await scene.world.container.assessment.expire_drafts(db) == 1
    [row] = await scene.rows()
    assert row["status"] == "EXPIRED"


async def test_a_group_one_answer_at_submit_time_runs_sos_too(scene: Scene) -> None:
    response = await scene.submit([None, None, SOS_TEXT])
    assert response.status_code == 201
    assert response.json()["data"]["sosTriggered"] is True
    await scene.settle()
    [escalation] = await scene.world.database.run("SELECT * FROM sos_escalations")
    assert escalation["state"] == "SENT_PRIMARY"
    [row] = await scene.rows()
    assert escalation["assessment_id"] == row["id"]
    assert escalation["case_id"] == row["case_id"]
    assert await scene.count("psychology_cases") == 1


async def test_a_figure_of_speech_at_submit_time_keeps_the_submission(scene: Scene) -> None:
    scene.world.ai.rules = {"tự tử": RiskLevel.LOW_RISK}
    response = await scene.submit(["Deadline này làm mình muốn tự tử", None, None])
    assert response.status_code == 201
    await scene.settle()
    [row] = await scene.rows()
    assert (row["status"], row["triggered_sos"], row["sos_answer_encrypted"]) == (
        "SUBMITTED",
        False,
        None,
    )
    assert await scene.count("sos_escalations") == 0
    assert await scene.count("email_outbox") == 0
    assert (
        await scene.count("audit_logs", "category = 'CLINICAL' AND action_code = 'SOS_ESCALATED'")
        == 0
    )


async def test_a_case_the_ai_never_answered_is_settled_by_the_clock(scene: Scene) -> None:
    ai = scene.world.ai
    ai.gate = asyncio.Event()
    await scene.check(1, SOS_TEXT)
    await asyncio.wait_for(ai.called.wait(), 5)
    scene.world.clock.advance(seconds=31)
    async with scene.world.container.session_factory() as db:
        result = await scene.world.container.sos.tick(db)
    assert result.resolved == 1
    ai.gate.set()
    await scene.settle()
    assert await scene.count("email_outbox") == 1


async def test_the_draft_is_only_removed_for_its_owner(scene: Scene) -> None:
    other_primary = await scene.world.psychologist()
    other = await scene.world.employee(other_primary)
    other_api = await scene.world.login_as(other)
    await scene.check(1, SOS_TEXT)
    response = await other_api.put("/assessments/open-answers/1", json={"answer": CALM})
    assert response.json() == {"data": {"sosTriggered": False}}
    await scene.settle()
    assert await scene.count("assessment_submissions", f"employee_id = '{scene.employee.id}'") == 1


async def test_only_employees_can_use_assessments(scene: Scene) -> None:
    for user in (scene.primary, await scene.world.admin()):
        client = await scene.world.login_as(user)
        assert (
            await client.put("/assessments/open-answers/1", json={"answer": CALM})
        ).status_code == 403
        body = {"questionSet": 2, "openAnswers": [None, None, None], "quizChoices": CHOICES}
        assert (await client.create("/assessments", json=body)).status_code == 403


async def test_checking_answers_counts_towards_the_ai_limit_but_sos_never_does(
    scene: Scene,
) -> None:
    for index in range(20):
        assert (await scene.check(1, f"{CALM} {index}")).status_code == 200
    refused = await scene.check(1, CALM)
    assert refused.status_code == 429
    assert refused.headers["retry-after"]
    sos = await scene.check(1, SOS_TEXT)
    assert sos.status_code == 200
    assert sos.json()["data"]["sosTriggered"] is True
