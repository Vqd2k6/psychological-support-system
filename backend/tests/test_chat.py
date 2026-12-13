"""Chat AI: gửi tin, SSE, lọc Nhóm 1, xác nhận SOS, gửi và thu hồi phiên."""

import asyncio
from datetime import timedelta
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest
from redis.exceptions import RedisError

from app.modules.ai import quota
from app.modules.ai.public import RiskLevel
from app.modules.safety.public import seed_keywords
from tests.spec import parse_sse
from tests.support import Api, User, World, error_code

SOS_TEXT = "mình muốn tự tử"
CALM = "Dạo này mình hơi mệt vì deadline."
Events = list[tuple[str, Any]]


class Scene:
    def __init__(self, world: World, employee: User, primary: User, backup: User, api: Api) -> None:
        self.world, self.employee, self.primary, self.backup, self.api = (
            world,
            employee,
            primary,
            backup,
            api,
        )

    async def session(self) -> UUID:
        response = await self.api.create("/chat/sessions")
        assert response.status_code == 201
        return UUID(response.json()["data"]["id"])

    async def send(
        self, session_id: UUID, content: str, key: UUID | None = None
    ) -> tuple[httpx.Response, Events]:
        response = await self.api.create(
            f"/chat/sessions/{session_id}/messages", json={"content": content}, key=key or uuid4()
        )
        events = parse_sse(response.text) if response.status_code == 200 else []
        return response, events

    async def detail(self, session_id: UUID) -> dict[str, Any]:
        data: dict[str, Any] = (await self.api.get(f"/chat/sessions/{session_id}")).json()["data"]
        return data

    async def count(self, table: str, where: str = "TRUE") -> int:
        return int(await self.world.database.value(f"SELECT count(*) FROM {table} WHERE {where}"))

    async def event_types(self) -> list[str]:
        rows = await self.world.database.run(
            "SELECT event_type FROM anonymized_stat_events ORDER BY seq"
        )
        return [row["event_type"] for row in rows]

    async def settle(self) -> None:
        await self.world.container.chat.idle()


@pytest.fixture
async def scene(world: World) -> Scene:
    async with world.container.session_factory() as db:
        await seed_keywords(db)
    primary, backup = await world.psychologist(), await world.psychologist()
    employee = await world.employee(primary, backup)
    return Scene(world, employee, primary, backup, await world.login_as(employee))


def names(events: Events) -> list[str]:
    return [name for name, _ in events]


# ---- phiên ----


async def test_session_lifecycle(scene: Scene) -> None:
    api = scene.api
    session_id = await scene.session()
    fresh = (await api.get(f"/chat/sessions/{session_id}")).json()["data"]
    assert (fresh["visibility"], fresh["messageCount"], fresh["messages"]) == ("PRIVATE", 0, [])
    assert (fresh["isReplying"], fresh["maxTurns"]) == (False, 50)
    assert fresh["submittedAt"] is None
    renamed = await api.patch(f"/chat/sessions/{session_id}", json={"title": "  Kế hoạch tuần  "})
    assert renamed.json()["data"]["title"] == "Kế hoạch tuần"
    assert (await api.patch(f"/chat/sessions/{session_id}", json={"title": ""})).status_code == 422
    listed = (await api.get("/chat/sessions")).json()
    assert [s["id"] for s in listed["data"]] == [str(session_id)]
    assert (await api.get("/chat/sessions?visibility=SUBMITTED")).json()["data"] == []
    assert (await api.delete(f"/chat/sessions/{session_id}")).status_code == 204
    assert (await api.get(f"/chat/sessions/{session_id}")).status_code == 403


async def test_creating_with_the_same_key_gives_the_same_session(scene: Scene) -> None:
    key = uuid4()
    first = await scene.api.create("/chat/sessions", key=key)
    again = await scene.api.create("/chat/sessions", key=key)
    assert first.json() == again.json()
    assert await scene.count("ai_chat_sessions") == 1


async def test_someone_elses_and_missing_sessions_look_identical(scene: Scene) -> None:
    other = await scene.world.login_as(await scene.world.employee())
    mine = await scene.session()
    paths = [
        (other.get, f"/chat/sessions/{mine}", None),
        (other.get, f"/chat/sessions/{uuid4()}", None),
        (other.delete, f"/chat/sessions/{mine}", None),
        (other.patch, f"/chat/sessions/{mine}", {"title": "x"}),
        (other.post, f"/chat/sessions/{mine}/submit", {"consentConfirmed": True}),
        (other.post, f"/chat/sessions/{mine}/retract", None),
    ]
    responses = []
    for call, path, body in paths:
        kwargs = {"json": body} if body is not None else {}
        responses.append(await call(path, **kwargs))
    assert {r.status_code for r in responses} == {403}
    assert len({r.text for r in responses}) == 1
    response, _ = await Scene.send(scene, mine, CALM)  # người gửi đúng vẫn gửi được
    assert response.status_code == 200
    stranger = await other.create(f"/chat/sessions/{mine}/messages", json={"content": "xin chào"})
    assert stranger.status_code == 403


# ---- trả lời ----


async def test_reply_streams_in_pieces_and_is_stored_encrypted(scene: Scene) -> None:
    session_id = await scene.session()
    response, events = await scene.send(session_id, CALM)
    assert response.headers["x-accel-buffering"] == "no"
    assert names(events) == ["message_delta"] * 4 + ["message_done"]
    assert "".join(d["delta"] for n, d in events if n == "message_delta") == (
        "Mình đang lắng nghe bạn."
    )
    done = events[-1][1]
    assert done["messageCount"] == 1
    detail = await scene.detail(session_id)
    assert [(m["sender"], m["triggeredSos"]) for m in detail["messages"]] == [
        ("EMPLOYEE", False),
        ("AI", False),
    ]
    assert detail["messages"][1]["id"] == done["messageId"]
    assert detail["messages"][1]["content"] == "Mình đang lắng nghe bạn."
    assert (detail["messageCount"], detail["isReplying"]) == (1, False)
    stored = await scene.world.database.run("SELECT content_encrypted FROM ai_chat_messages")
    assert all(CALM not in row["content_encrypted"] for row in stored)
    assert await scene.count("sos_escalations") == 0


async def test_only_role_and_content_reach_the_model(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, CALM)
    await scene.send(session_id, "Mình cũng ngủ không ngon.")
    name, history = scene.world.ai.calls[-1]
    assert name == "stream_reply"
    assert [(m.role, m.content) for m in history] == [
        ("user", CALM),
        ("model", "Mình đang lắng nghe bạn."),
        ("user", "Mình cũng ngủ không ngon."),
    ]
    sent = repr(scene.world.ai.calls)
    for secret in (scene.employee.full_name, scene.employee.email, str(scene.employee.id)):
        assert secret not in sent


async def test_the_first_message_counts_one_ai_session_without_naming_anyone(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, CALM)
    await scene.send(session_id, "thêm một tin nữa")
    [row] = await scene.world.database.run("SELECT * FROM anonymized_stat_events")
    assert row["event_type"] == "AI_SESSION"
    assert row["employee_anon_hash"] == scene.world.container.analytics.hasher.employee(
        scene.employee.id
    )


async def test_sending_again_with_the_same_key_replays_the_answer(scene: Scene) -> None:
    session_id = await scene.session()
    key = uuid4()
    _, first = await scene.send(session_id, CALM, key)
    calls = len(scene.world.ai.calls)
    response, again = await scene.send(session_id, CALM, key)
    assert response.status_code == 200
    assert "".join(d["delta"] for n, d in again if n == "message_delta") == (
        "Mình đang lắng nghe bạn."
    )
    assert again[-1] == first[-1]
    assert len(scene.world.ai.calls) == calls
    assert (await scene.detail(session_id))["messageCount"] == 1


async def test_same_key_with_other_content_is_refused(scene: Scene) -> None:
    session_id = await scene.session()
    key = uuid4()
    await scene.send(session_id, CALM, key)
    response, _ = await scene.send(session_id, "nội dung khác", key)
    assert (response.status_code, error_code(response)) == (409, "ERR-COMMON-409")


@pytest.mark.parametrize(("blocked", "code"), [(False, "AI_UNAVAILABLE"), (True, "AI_BLOCKED")])
async def test_a_failed_answer_unlocks_the_session_and_can_be_retried(
    scene: Scene, blocked: bool, code: str
) -> None:
    session_id = await scene.session()
    ai = scene.world.ai
    ai.block() if blocked else ai.fail()
    key = uuid4()
    response, events = await scene.send(session_id, CALM, key)
    assert response.status_code == 200
    assert names(events) == ["reply_failed"]
    failure = events[0][1]
    assert failure["code"] == code
    assert failure["hotlines"], "luôn có số để gọi"
    detail = await scene.detail(session_id)
    assert (detail["isReplying"], detail["messageCount"]) == (False, 1)
    assert [m["sender"] for m in detail["messages"]] == ["EMPLOYEE"]
    ai.error = None  # AI hoạt động lại; gửi lại cùng key thì sinh lại câu trả lời
    _, retried = await scene.send(session_id, CALM, key)
    assert names(retried)[-1] == "message_done"
    detail = await scene.detail(session_id)
    assert (detail["messageCount"], [m["sender"] for m in detail["messages"]]) == (
        1,
        ["EMPLOYEE", "AI"],
    )


async def test_a_reply_cut_off_midway_is_a_failure_and_stores_no_partial_answer(
    scene: Scene,
) -> None:
    scene.world.ai.fail_after_chunks = 2
    session_id = await scene.session()
    _, events = await scene.send(session_id, CALM)
    assert names(events) == ["message_delta", "message_delta", "reply_failed"]
    assert [m["sender"] for m in (await scene.detail(session_id))["messages"]] == ["EMPLOYEE"]


async def test_the_session_is_busy_while_the_ai_is_answering(scene: Scene) -> None:
    session_id = await scene.session()
    ai = scene.world.ai
    ai.gate = asyncio.Event()
    first = asyncio.create_task(scene.send(session_id, CALM))
    await asyncio.wait_for(ai.called.wait(), 5)
    assert (await scene.detail(session_id))["isReplying"] is True
    second, _ = await scene.send(session_id, "tin thứ hai")
    assert (second.status_code, error_code(second)) == (409, "ERR-CHAT-006")
    busy = [
        await scene.api.delete(f"/chat/sessions/{session_id}"),
        await scene.api.post(
            f"/chat/sessions/{session_id}/submit", json={"consentConfirmed": True}
        ),
    ]
    assert {error_code(r) for r in busy} == {"ERR-CHAT-006"}
    ai.gate.set()
    response, events = await first
    assert response.status_code == 200
    assert names(events)[-1] == "message_done"
    assert (await scene.detail(session_id))["isReplying"] is False


async def test_an_abandoned_lock_expires_by_itself(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.world.database.run(
        "UPDATE ai_chat_sessions SET reply_expires_at = $1 WHERE id = $2",
        scene.world.clock.now() + timedelta(seconds=90),
        session_id,
    )
    blocked, _ = await scene.send(session_id, CALM)
    assert error_code(blocked) == "ERR-CHAT-006"
    scene.world.clock.advance(seconds=91)
    response, events = await scene.send(session_id, CALM)
    assert response.status_code == 200
    assert names(events)[-1] == "message_done"


async def test_closing_the_tab_does_not_lose_the_answer(scene: Scene) -> None:
    session_id = await scene.session()
    async with scene.world.container.session_factory() as db:
        stream = await scene.world.container.chat.send_message(
            db, scene.employee.id, session_id, str(uuid4()), CALM
        )
    del stream  # không ai đọc luồng
    await scene.settle()
    assert [m["sender"] for m in (await scene.detail(session_id))["messages"]] == [
        "EMPLOYEE",
        "AI",
    ]


# ---- giới hạn lượt ----


async def test_the_turn_limit_applies_but_a_group_one_message_still_gets_through(
    scene: Scene,
) -> None:
    session_id = await scene.session()
    await scene.world.database.run(
        "UPDATE ai_chat_sessions SET message_count = 50 WHERE id = $1", session_id
    )
    response, _ = await scene.send(session_id, CALM)
    assert (response.status_code, error_code(response)) == (422, "ERR-CHAT-002")
    response, events = await scene.send(session_id, SOS_TEXT)
    assert response.status_code == 200
    assert names(events) == ["sos_triggered", "sos_confirmation_result"]
    assert (await scene.detail(session_id))["messageCount"] == 51


async def test_the_turn_limit_shown_follows_the_admin_setting(scene: Scene) -> None:
    session_id = await scene.session()
    admin = await scene.world.login_as(await scene.world.admin())
    url = "/admin/system-configs/max_chat_turns_per_session"
    assert (await admin.put(url, json={"value": 3})).status_code == 200
    assert (await scene.detail(session_id))["maxTurns"] == 3


async def test_content_is_validated(scene: Scene) -> None:
    session_id = await scene.session()
    for body in ({"content": ""}, {"content": "   "}, {"content": "x" * 2001}, {}, {"content": 1}):
        response = await scene.api.create(f"/chat/sessions/{session_id}/messages", json=body)
        assert response.status_code == 422, body


# ---- SOS ----


async def test_a_group_one_message_alerts_the_psychologist_after_ai_confirms(scene: Scene) -> None:
    session_id = await scene.session()
    response, events = await scene.send(session_id, SOS_TEXT)
    assert response.status_code == 200
    assert names(events) == ["sos_triggered", "sos_confirmation_result"]
    block, result = events[0][1], events[1][1]
    assert block["sessionId"] == str(session_id)
    assert block["state"] == "SOS_PENDING_CONFIRM"
    assert block["hotlines"]
    assert block["responseNotice"]
    assert result == {"sessionId": str(session_id), "state": "SOS_ESCALATED", "retractable": False}
    detail = await scene.detail(session_id)
    assert detail["visibility"] == "SOS_ESCALATED"
    assert [(m["sender"], m["triggeredSos"]) for m in detail["messages"]] == [("EMPLOYEE", True)]
    [row] = await scene.world.database.run("SELECT * FROM sos_escalations")
    assert (row["state"], row["ai_risk_level"]) == ("SENT_PRIMARY", "HIGH_RISK")
    assert row["session_id"] == session_id
    assert row["case_id"] is not None
    await scene.world.deliver()
    assert [to for to, _, _ in scene.world.mailbox.sent] == [scene.primary.email]
    # AI không trả lời tin SOS; nó chỉ phân loại, rồi tóm tắt cho Tâm lý viên.
    await scene.settle()
    assert [name for name, _ in scene.world.ai.calls] == ["classify_risk", "summarize"]


async def test_the_psychologist_sees_the_chat_content(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, SOS_TEXT)
    primary = await scene.world.login_as(scene.primary)
    [case] = (await primary.get("/psychologist/sos-escalations")).json()["data"]
    detail = (await primary.get(f"/psychologist/sos-escalations/{case['id']}")).json()["data"]
    assert [(m["sender"], m["content"]) for m in detail["messages"]] == [("EMPLOYEE", SOS_TEXT)]
    assert detail["source"] == "CHAT"


async def test_a_figure_of_speech_leaves_no_trace(scene: Scene) -> None:
    scene.world.ai.rules = {"tự tử": RiskLevel.LOW_RISK}
    session_id = await scene.session()
    _, events = await scene.send(session_id, "Cái deadline này làm mình muốn tự tử mất")
    assert events[1] == (
        "sos_confirmation_result",
        {"sessionId": str(session_id), "state": "PRIVATE", "retractable": False},
    )
    detail = await scene.detail(session_id)
    assert detail["visibility"] == "PRIVATE"
    assert [m["triggeredSos"] for m in detail["messages"]] == [False]
    for table in ("sos_escalations", "psychology_cases", "notifications", "email_outbox"):
        assert await scene.count(table) == 0, table
    assert await scene.count("audit_logs", "category = 'CLINICAL'") == 0
    kinds = {
        r["event_type"]
        for r in await scene.world.database.run("SELECT event_type FROM anonymized_stat_events")
    }
    assert kinds == {"AI_SESSION", "SOS_KEYWORD_DISMISSED"}
    again, _ = await scene.send(session_id, CALM)  # nhắn tiếp bình thường
    assert again.status_code == 200


@pytest.mark.parametrize("failure", ["unavailable", "blocked", "uncertain"])
async def test_when_the_ai_cannot_confirm_the_case_is_sent_anyway(
    scene: Scene, failure: str
) -> None:
    ai = scene.world.ai
    if failure == "unavailable":
        ai.fail()
    elif failure == "blocked":
        ai.block()
    else:
        ai.default_risk = RiskLevel.UNCERTAIN
    session_id = await scene.session()
    _, events = await scene.send(session_id, SOS_TEXT)
    assert events[1][1]["state"] == "SOS_ESCALATED"
    level = await scene.world.database.value("SELECT ai_risk_level FROM sos_escalations")
    assert level == ("UNCERTAIN" if failure == "uncertain" else "TIMEOUT_FALLBACK")


async def test_the_alert_goes_out_even_if_the_connection_drops(scene: Scene) -> None:
    session_id = await scene.session()
    async with scene.world.container.session_factory() as db:
        stream = await scene.world.container.chat.send_message(
            db, scene.employee.id, session_id, str(uuid4()), SOS_TEXT
        )
    del stream
    await scene.settle()
    assert await scene.count("sos_escalations", "state = 'SENT_PRIMARY'") == 1
    assert (await scene.detail(session_id))["visibility"] == "SOS_ESCALATED"


async def test_the_session_is_locked_while_the_ai_confirms(scene: Scene) -> None:
    session_id = await scene.session()
    ai = scene.world.ai
    ai.gate = asyncio.Event()
    first = asyncio.create_task(scene.send(session_id, SOS_TEXT))
    await asyncio.wait_for(ai.called.wait(), 5)
    detail = await scene.detail(session_id)
    assert (detail["visibility"], detail["isReplying"]) == ("SOS_PENDING_CONFIRM", True)
    blocked, _ = await scene.send(session_id, CALM)
    assert (blocked.status_code, error_code(blocked)) == (409, "ERR-CHAT-006")
    ai.gate.set()
    _, events = await first
    assert events[-1][1]["state"] == "SOS_ESCALATED"


async def test_a_case_the_ai_never_answered_is_settled_by_the_clock(scene: Scene) -> None:
    session_id = await scene.session()
    ai = scene.world.ai
    ai.gate = asyncio.Event()  # AI không bao giờ trả lời
    async with scene.world.container.session_factory() as db:
        await scene.world.container.chat.send_message(
            db, scene.employee.id, session_id, str(uuid4()), SOS_TEXT
        )
    await asyncio.wait_for(ai.called.wait(), 5)
    scene.world.clock.advance(seconds=31)
    async with scene.world.container.session_factory() as db:
        result = await scene.world.container.sos.tick(db)
    assert result.resolved == 1
    assert (await scene.detail(session_id))["visibility"] == "SOS_ESCALATED"
    ai.gate.set()
    await scene.settle()
    assert await scene.count("email_outbox") == 1


async def test_an_escalated_session_keeps_chatting_without_a_second_alert(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, SOS_TEXT)
    _, calm = await scene.send(session_id, CALM)
    assert names(calm)[-1] == "message_done"
    _, again = await scene.send(session_id, "mình vẫn muốn tự tử")
    assert names(again) == ["sos_triggered", "sos_confirmation_result"]
    assert again[1][1]["state"] == "SOS_ESCALATED"
    assert await scene.count("sos_escalations") == 1
    assert await scene.count("email_outbox") == 1


async def test_a_new_case_starts_after_the_first_one_is_concluded(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, SOS_TEXT)
    primary = await scene.world.login_as(scene.primary)
    [case] = (await primary.get("/psychologist/sos-escalations")).json()["data"]
    done = await primary.put(
        f"/psychologist/sos-escalations/{case['id']}/outcome", json={"outcome": "FALSE_POSITIVE"}
    )
    assert done.status_code == 200
    _, events = await scene.send(session_id, "mình lại muốn tự tử")
    assert events[1][1]["state"] == "SOS_ESCALATED"
    assert await scene.count("sos_escalations") == 2
    assert await scene.count("email_outbox") == 2


async def test_a_dismissed_repeat_returns_an_escalated_session_to_escalated(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, SOS_TEXT)
    primary = await scene.world.login_as(scene.primary)
    [case] = (await primary.get("/psychologist/sos-escalations")).json()["data"]
    await primary.put(
        f"/psychologist/sos-escalations/{case['id']}/outcome", json={"outcome": "CONFIRMED_RISK"}
    )
    scene.world.ai.rules = {"tự tử": RiskLevel.LOW_RISK}
    _, events = await scene.send(session_id, "mình cười muốn tự tử vì clip này")
    assert events[1][1]["state"] == "SOS_ESCALATED"
    assert (await scene.detail(session_id))["visibility"] == "SOS_ESCALATED"
    assert await scene.count("sos_escalations") == 1


# ---- gửi và thu hồi ----


def consent(value: bool = True) -> dict[str, bool]:
    return {"consentConfirmed": value}


async def test_submitting_files_the_session_under_the_open_case(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, CALM)
    response = await scene.api.post(f"/chat/sessions/{session_id}/submit", json=consent())
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["visibility"] == "SUBMITTED"
    assert data["submittedAt"] is not None
    [case] = await scene.world.database.run("SELECT * FROM psychology_cases")
    assert (case["employee_id"], case["psychologist_id"]) == (scene.employee.id, scene.primary.id)
    [session] = await scene.world.database.run("SELECT case_id FROM ai_chat_sessions")
    assert session["case_id"] == case["id"]
    [note] = await scene.world.database.run("SELECT * FROM notifications")
    assert (note["recipient_id"], note["priority"]) == (scene.primary.id, "NORMAL")
    assert note["target_route"] == f"/psychologist/cases/{case['id']}/submissions/{data['id']}"
    assert scene.employee.full_name not in note["neutral_title"]
    [audit] = await scene.world.audit("CHAT_SUBMITTED")
    assert (audit["category"], audit["case_id"]) == ("CLINICAL", case["id"])
    kinds = [
        r["event_type"]
        for r in await scene.world.database.run(
            "SELECT event_type FROM anonymized_stat_events ORDER BY seq"
        )
    ]
    assert kinds == ["AI_SESSION", "CHAT_SUBMITTED"]
    await scene.settle()
    summary = await scene.world.database.value(
        "SELECT ai_signal_summary_encrypted FROM ai_chat_sessions"
    )
    assert summary is not None
    assert "Chủ đề" not in summary


async def test_submit_needs_consent_and_content(scene: Scene) -> None:
    session_id = await scene.session()
    empty = await scene.api.post(f"/chat/sessions/{session_id}/submit", json=consent())
    assert empty.status_code == 422
    await scene.send(session_id, CALM)
    for body in (consent(False), {}):
        refused = await scene.api.post(f"/chat/sessions/{session_id}/submit", json=body)
        assert refused.status_code == 422
    assert (await scene.detail(session_id))["visibility"] == "PRIVATE"


async def test_submitting_twice_notifies_once(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, CALM)
    first = await scene.api.post(f"/chat/sessions/{session_id}/submit", json=consent())
    again = await scene.api.post(f"/chat/sessions/{session_id}/submit", json=consent())
    assert again.status_code == 200
    assert again.json()["data"]["submittedAt"] == first.json()["data"]["submittedAt"]
    assert await scene.count("notifications") == 1
    assert await scene.count("psychology_cases") == 1


async def test_two_sessions_share_the_one_open_case(scene: Scene) -> None:
    for _ in range(2):
        session_id = await scene.session()
        await scene.send(session_id, CALM)
        await scene.api.post(f"/chat/sessions/{session_id}/submit", json=consent())
    assert await scene.count("psychology_cases") == 1
    assert await scene.count("notifications") == 2


async def test_submitted_sessions_are_read_only(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, CALM)
    await scene.api.post(f"/chat/sessions/{session_id}/submit", json=consent())
    sent, _ = await scene.send(session_id, "thêm một ý nữa")
    assert (sent.status_code, error_code(sent)) == (409, "ERR-CHAT-005")
    renamed = await scene.api.patch(f"/chat/sessions/{session_id}", json={"title": "mới"})
    assert error_code(renamed) == "ERR-CHAT-005"
    deleted = await scene.api.delete(f"/chat/sessions/{session_id}")
    assert (deleted.status_code, error_code(deleted)) == (409, "ERR-CHAT-003")


async def test_submit_still_works_when_the_ai_cannot_summarize_and_the_worker_catches_up(
    scene: Scene,
) -> None:
    session_id = await scene.session()
    await scene.send(session_id, CALM)
    scene.world.ai.fail()
    response = await scene.api.post(f"/chat/sessions/{session_id}/submit", json=consent())
    assert response.status_code == 200
    await scene.settle()
    column = "ai_signal_summary_encrypted"
    assert await scene.world.database.value(f"SELECT {column} FROM ai_chat_sessions") is None
    scene.world.ai.error = None
    assert await scene.world.container.chat.summarize_pending() == 1
    assert await scene.world.database.value(f"SELECT {column} FROM ai_chat_sessions") is not None
    assert await scene.world.container.chat.summarize_pending() == 0


async def test_retract_undoes_everything_except_the_empty_case(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, CALM)
    await scene.api.post(f"/chat/sessions/{session_id}/submit", json=consent())
    await scene.settle()
    response = await scene.api.post(f"/chat/sessions/{session_id}/retract")
    assert response.status_code == 200
    data = response.json()["data"]
    assert (data["visibility"], data["submittedAt"]) == ("PRIVATE", None)
    [row] = await scene.world.database.run("SELECT * FROM ai_chat_sessions")
    assert (row["case_id"], row["ai_signal_summary_encrypted"]) == (None, None)
    assert await scene.count("notifications") == 0
    kinds = [
        r["event_type"]
        for r in await scene.world.database.run("SELECT event_type FROM anonymized_stat_events")
    ]
    assert kinds == ["AI_SESSION"]
    assert await scene.count("psychology_cases", "status = 'PENDING_REVIEW'") == 1
    assert len(await scene.world.audit("CHAT_RETRACTED")) == 1
    sent, _ = await scene.send(session_id, "mình nhắn tiếp được")
    assert sent.status_code == 200
    again = await scene.api.post(f"/chat/sessions/{session_id}/retract")
    assert again.status_code == 200  # đã riêng tư thì không có gì để thu hồi


async def test_retract_is_refused_once_the_psychologist_has_read_it(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, CALM)
    await scene.api.post(f"/chat/sessions/{session_id}/submit", json=consent())
    await scene.world.database.run("UPDATE ai_chat_sessions SET reviewed_at = now()")
    refused = await scene.api.post(f"/chat/sessions/{session_id}/retract")
    assert (refused.status_code, error_code(refused)) == (409, "ERR-CHAT-004")


async def test_retract_is_refused_for_an_sos_session(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, SOS_TEXT)
    refused = await scene.api.post(f"/chat/sessions/{session_id}/retract")
    assert (refused.status_code, error_code(refused)) == (409, "ERR-CHAT-004")
    submitted = await scene.api.post(f"/chat/sessions/{session_id}/submit", json=consent())
    assert submitted.status_code == 200  # đã gửi rồi: gọi lại không gửi thêm
    assert await scene.count("notifications") == 1  # chỉ thông báo SOS


async def test_deleting_a_session_keeps_the_anonymous_statistics(scene: Scene) -> None:
    session_id = await scene.session()
    await scene.send(session_id, CALM)
    assert (await scene.api.delete(f"/chat/sessions/{session_id}")).status_code == 204
    assert await scene.count("ai_chat_messages") == 0
    assert await scene.count("anonymized_stat_events", "event_type = 'AI_SESSION'") == 1


async def test_only_employees_can_use_chat(scene: Scene) -> None:
    for user in (scene.primary, await scene.world.admin()):
        client = await scene.world.login_as(user)
        assert (await client.get("/chat/sessions")).status_code == 403


# ---- giới hạn tần suất ----


async def test_the_twenty_first_message_in_a_minute_is_refused_but_a_cry_for_help_is_not(
    scene: Scene,
) -> None:
    session_id = await scene.session()
    first_key = uuid4()
    await scene.send(session_id, "tin 1", first_key)
    for index in range(2, 21):
        response, _ = await scene.send(session_id, f"tin {index}")
        assert response.status_code == 200, index
    refused, _ = await scene.send(session_id, "tin 21")
    assert (refused.status_code, error_code(refused)) == (429, "ERR-COMMON-429")
    assert 0 < int(refused.headers["retry-after"]) <= 60
    # Gửi lại cùng key là phát lại câu trả lời cũ, không tính lượt.
    replay, events = await scene.send(session_id, "tin 1", first_key)
    assert replay.status_code == 200
    assert names(events)[-1] == "message_done"
    response, events = await scene.send(session_id, SOS_TEXT)
    assert response.status_code == 200
    assert names(events) == ["sos_triggered", "sos_confirmation_result"]
    assert (await scene.detail(session_id))["messageCount"] == 21


async def test_the_daily_limit_is_shared_with_open_answers(
    scene: Scene, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(quota, "PER_DAY", 2)
    session_id = await scene.session()
    assert (await scene.send(session_id, CALM))[0].status_code == 200
    check = await scene.api.put("/assessments/open-answers/1", json={"answer": CALM})
    assert check.status_code == 200
    refused, _ = await scene.send(session_id, "thêm một tin")
    assert error_code(refused) == "ERR-COMMON-429"
    still, _ = await scene.send(session_id, SOS_TEXT)
    assert still.status_code == 200


async def test_a_broken_counter_does_not_block_anyone(
    scene: Scene, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def broken(*_: Any, **__: Any) -> int | None:
        raise RedisError("down")

    monkeypatch.setattr(scene.world.container.rate_limiter, "hit", broken)
    session_id = await scene.session()
    response, events = await scene.send(session_id, CALM)
    assert response.status_code == 200
    assert names(events)[-1] == "message_done"
