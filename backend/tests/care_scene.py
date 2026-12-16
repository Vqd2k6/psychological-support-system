"""Cảnh dùng chung của test cổng Tâm lý viên: một nhân viên, Tâm lý viên chính và dự phòng."""

from dataclasses import dataclass
from datetime import timedelta
from typing import Any
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from app.modules.safety.public import seed_keywords
from tests.support import Api, User, World

CALM = "Dạo này mình hơi mệt vì deadline."
SOS_TEXT = "mình muốn tự tử"
QUIZ = [1, 2, 3, 0, 4, 5, 6, 1, 2, 3, 4, 6]
# Server tính "hôm nay" theo giờ làm việc mặc định, không theo UTC.
LOCAL = ZoneInfo("Asia/Ho_Chi_Minh")


@dataclass
class CareScene:
    world: World
    employee: User
    primary: User
    backup: User
    worker: Api
    doctor: Api

    async def send_chat(self, text: str = CALM) -> UUID:
        created = await self.worker.create("/chat/sessions")
        session_id = UUID(created.json()["data"]["id"])
        url = f"/chat/sessions/{session_id}/messages"
        response = await self.worker.create(url, json={"content": text}, key=uuid4())
        assert response.status_code == 200, response.text
        await self.world.container.chat.idle()
        return session_id

    async def submit_chat(self, text: str = CALM) -> tuple[str, str]:
        """Gửi một phiên cho Tâm lý viên; trả (mã hồ sơ, mã phiên)."""
        session_id = await self.send_chat(text)
        url = f"/chat/sessions/{session_id}/submit"
        response = await self.worker.post(url, json={"consentConfirmed": True})
        assert response.status_code == 200, response.text
        await self.world.container.chat.idle()
        return await self.case_id(), str(session_id)

    async def submit_assessment(self, answers: list[str | None] | None = None) -> str:
        body = {
            "questionSet": 2,
            "openAnswers": answers or ["Việc nhiều quá.", None, None],
            "quizChoices": QUIZ,
        }
        response = await self.worker.create("/assessments", json=body)
        assert response.status_code == 201, response.text
        await self.world.container.assessment.idle()
        return str(response.json()["data"]["id"])

    async def case_id(self) -> str:
        return str(
            await self.world.database.value(
                "SELECT id FROM psychology_cases WHERE employee_id = $1 "
                "ORDER BY created_at DESC LIMIT 1",
                self.employee.id,
            )
        )

    async def detail(self, case_id: str) -> dict[str, Any]:
        response = await self.doctor.get(f"/psychologist/cases/{case_id}")
        assert response.status_code == 200, response.text
        data: dict[str, Any] = response.json()["data"]
        return data

    async def evaluate(self, case_id: str, **values: Any) -> dict[str, Any]:
        body = {
            "issueCategoryCodes": ["WORKLOAD"],
            "severityLevel": "L2_MILD",
            "progressStatus": "NEW",
            **values,
        }
        response = await self.doctor.create(f"/psychologist/cases/{case_id}/evaluations", json=body)
        assert response.status_code == 201, response.text
        data: dict[str, Any] = response.json()["data"]
        return data

    async def schedule(self, case_id: str, days: int = 2) -> dict[str, Any]:
        at = (self.world.clock.now() + timedelta(days=days)).isoformat()
        response = await self.doctor.put(
            f"/psychologist/cases/{case_id}/appointment",
            json={"scheduledAt": at, "details": "Phòng 302\nMang theo sổ."},
        )
        assert response.status_code == 200, response.text
        data: dict[str, Any] = response.json()["data"]
        return data

    async def save_plan(self, case_id: str, review_in: int = 7) -> dict[str, Any]:
        review = self.world.clock.now().astimezone(LOCAL).date() + timedelta(days=review_in)
        response = await self.doctor.put(
            f"/psychologist/cases/{case_id}/plan",
            json={
                "goal": "Ngủ đủ giấc",
                "employeeActions": "Đi bộ 20 phút",
                "specialistSupport": "Gặp hằng tuần",
                "reviewDate": review.isoformat(),
            },
        )
        assert response.status_code == 200, response.text
        data: dict[str, Any] = response.json()["data"]
        return data


async def build_scene(world: World) -> CareScene:
    async with world.container.session_factory() as db:
        await seed_keywords(db)
    primary, backup = await world.psychologist(), await world.psychologist()
    employee = await world.employee(primary, backup, full_name="Trần Thị Bình")
    return CareScene(
        world,
        employee,
        primary,
        backup,
        await world.login_as(employee),
        await world.login_as(primary),
    )
