"""Ghi sự kiện thống kê ẩn danh; Dashboard đọc lại ở `dashboard.py`.

Hàm ghi không nhận `user_id` hay `case_id` thô: người gọi băm trước bằng `AnonHasher`. Bảng chỉ giữ
ngày, không giữ giờ phút, vì so giờ với phiên chat sẽ tìm ra người.
"""

import hashlib
import hmac
import json
from datetime import date
from enum import StrEnum
from typing import Any
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.modules.analytics.models import StatEvent
from app.modules.organization.public import group_ids_of

_TIMEZONE = ZoneInfo("Asia/Ho_Chi_Minh")


class StatEventType(StrEnum):
    AI_SESSION = "AI_SESSION"
    CHAT_SUBMITTED = "CHAT_SUBMITTED"
    SOS_CONFIRMED = "SOS_CONFIRMED"
    SOS_FALSE_POSITIVE = "SOS_FALSE_POSITIVE"
    SOS_KEYWORD_DISMISSED = "SOS_KEYWORD_DISMISSED"
    ASSESSMENT_SUBMITTED = "ASSESSMENT_SUBMITTED"
    EVALUATION_SAVED = "EVALUATION_SAVED"
    PLAN_ACTIVE = "PLAN_ACTIVE"
    # Ghi từ M4, khi có phân hệ thư giãn và trò chơi.
    RELAX_DONE = "RELAX_DONE"
    GAME_PLAYED = "GAME_PLAYED"


class AnonHasher:
    """HMAC-SHA256 một chiều (docs/08 mục 2.3). Khóa phải nằm ngoài DB và ngoài khóa mã hóa."""

    def __init__(self, secret: str) -> None:
        self._secret = secret.encode()

    def _digest(self, value: UUID) -> str:
        return hmac.new(self._secret, str(value).encode(), hashlib.sha256).hexdigest()

    def employee(self, user_id: UUID) -> str:
        return self._digest(user_id)

    def case(self, case_id: UUID) -> str:
        return self._digest(case_id)


class Analytics:
    def __init__(self, hasher: AnonHasher, clock: Clock) -> None:
        self.hasher = hasher
        self._clock = clock

    def _today(self) -> date:
        return self._clock.now().astimezone(_TIMEZONE).date()

    def record_event(
        self,
        db: AsyncSession,
        event_type: StatEventType,
        *,
        employee_hash: str,
        department_id: UUID | None,
        group_id: UUID | None,
        case_hash: str | None = None,
        codes: dict[str, Any] | None = None,
    ) -> None:
        if event_type is StatEventType.SOS_KEYWORD_DISMISSED:
            raise ValueError("Dùng record_dismissed cho SOS_KEYWORD_DISMISSED.")
        db.add(
            StatEvent(
                id=uuid4(),
                department_id=department_id,
                group_id=group_id,
                employee_anon_hash=employee_hash,
                case_anon_hash=case_hash,
                event_type=event_type.value,
                metadata_codes=codes or {},
                event_date=self._today(),
            )
        )

    async def record_for_employee(
        self,
        db: AsyncSession,
        event_type: StatEventType,
        *,
        employee_id: UUID,
        department_id: UUID | None,
        case_id: UUID | None = None,
        codes: dict[str, Any] | None = None,
    ) -> None:
        """Băm nhân viên và hồ sơ rồi ghi; Khối được suy ra từ phòng ban."""
        group_id = None
        if department_id is not None:
            group_id = (await group_ids_of(db, [department_id])).get(department_id)
        self.record_event(
            db,
            event_type,
            employee_hash=self.hasher.employee(employee_id),
            case_hash=self.hasher.case(case_id) if case_id is not None else None,
            department_id=department_id,
            group_id=group_id,
            codes=codes,
        )

    async def record_once_today(
        self,
        db: AsyncSession,
        event_type: StatEventType,
        *,
        employee_id: UUID,
        department_id: UUID | None,
        codes: dict[str, str],
    ) -> None:
        """Mỗi người, mỗi bộ mã, mỗi ngày tính một lần (lượt chơi, bài thư giãn)."""
        employee_hash = self.hasher.employee(employee_id)
        # Khóa tới hết transaction: hai request đến cùng lúc không cùng thấy "chưa ghi".
        key = f"{employee_hash}:{event_type.value}:{json.dumps(codes, sort_keys=True)}"
        await db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(key, 0))))
        recorded = await db.scalar(
            select(StatEvent.id)
            .where(
                StatEvent.employee_anon_hash == employee_hash,
                StatEvent.event_type == event_type.value,
                StatEvent.event_date == self._today(),
                StatEvent.metadata_codes == codes,
            )
            .limit(1)
        )
        if recorded is None:
            await self.record_for_employee(
                db, event_type, employee_id=employee_id, department_id=department_id, codes=codes
            )

    def record_dismissed(self, db: AsyncSession) -> None:
        """Từ khóa Nhóm 1 bị AI loại là báo động giả (D43): chỉ tăng bộ đếm, không gắn với ai."""
        db.add(
            StatEvent(
                id=uuid4(),
                event_type=StatEventType.SOS_KEYWORD_DISMISSED.value,
                event_date=self._today(),
            )
        )

    async def retract_submitted(self, db: AsyncSession, employee_hash: str) -> None:
        """Thu hồi phiên: xóa sự kiện `CHAT_SUBMITTED` gần nhất của nhân viên."""
        latest = (
            select(StatEvent.id)
            .where(
                StatEvent.employee_anon_hash == employee_hash,
                StatEvent.event_type == StatEventType.CHAT_SUBMITTED.value,
            )
            .order_by(StatEvent.seq.desc())
            .limit(1)
            .scalar_subquery()
        )
        await db.execute(delete(StatEvent).where(StatEvent.id == latest))
