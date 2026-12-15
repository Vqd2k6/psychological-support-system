"""Xóa dữ liệu tâm lý của người đã nghỉ việc (D13, D25).

Giữ lại: hồ sơ rỗng ở trạng thái `PURGED`, biên bản ca SOS không có nội dung, nhật ký hồ sơ và thống
kê ẩn danh. Dùng chung cho tác vụ 02:00 và cho yêu cầu xóa sớm.
"""

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.core.db import SessionFactory, unit_of_work
from app.core.logging import get_logger
from app.modules.assessment.public import AssessmentService
from app.modules.audit.public import AuditAction, record
from app.modules.care import repository
from app.modules.cases.clinical import (
    CaseStatus,
    PsychologyCase,
    cases_of_employee,
    employees_due_for_purge,
    frozen_without_employee,
)
from app.modules.chat.public import ChatService
from app.modules.configuration.public import (
    erasure_legal_retention_months,
    offboarding_retention_months,
)
from app.modules.games.public import wipe_user as wipe_games
from app.modules.identity.public import Accounts, UserStatus
from app.modules.notifications.public import EmailQueue, delete_all_for
from app.modules.safety.public import SosService

log = get_logger(__name__)


class Wiper:
    def __init__(
        self,
        *,
        accounts: Accounts,
        chat: ChatService,
        assessment: AssessmentService,
        sos: SosService,
        emails: EmailQueue,
        clock: Clock,
    ) -> None:
        self._accounts = accounts
        self._chat = chat
        self._assessment = assessment
        self._sos = sos
        self._emails = emails
        self._clock = clock

    async def wipe(
        self,
        db: AsyncSession,
        cases: Sequence[PsychologyCase],
        *,
        employee_id: UUID | None = None,
    ) -> bool:
        """Xóa nội dung của các hồ sơ; có `employee_id` thì xóa cả những gì không thuộc hồ sơ nào
        (chat riêng tư, bản nháp, thông báo). Trả True khi còn giữ biên bản ca SOS."""
        ids = [case.id for case in cases]
        months = await erasure_legal_retention_months(db)
        retained = await self._sos.retain_for_legal(db, employee_id, ids, months)
        await repository.delete_case_records(db, ids)
        await self._chat.purge(db, employee_id, ids)
        await self._assessment.purge(db, employee_id, ids)
        for case in cases:
            case.private_notes_encrypted = None
            case.reason_for_contact_encrypted = None
            case.employee_id = None
            case.status = CaseStatus.PURGED
            case.updated_at = self._clock.now()
        if employee_id is not None:
            await delete_all_for(db, employee_id)
            await wipe_games(db, employee_id)
            await self._emails.cancel_pending(db, [employee_id])
        return retained

    # ---- tác vụ 02:00 ----

    async def purge_offboarded(self, session_factory: SessionFactory) -> int:
        """Xóa hồ sơ đóng băng đã tới hạn. Trả số hồ sơ đã xóa.

        Mỗi nhân viên một transaction, lỗi một người không chặn người khác.
        """
        now = self._clock.now()
        async with session_factory() as db:
            months = await offboarding_retention_months(db)
            departed = set(await self._accounts.departed_employees(db, months))
            targets = departed | set(await employees_due_for_purge(db, now))
        purged = 0
        for employee_id in sorted(targets):
            try:
                async with session_factory() as db, unit_of_work(db):
                    purged += await self._purge_employee(db, employee_id, employee_id in departed)
            except Exception as exc:
                log.error("purge_failed", extra={"error_type": type(exc).__name__})
        async with session_factory() as db, unit_of_work(db):
            orphans = await frozen_without_employee(db, now)
            self._record(db, orphans)
            await self.wipe(db, orphans)
            await self._sos.delete_expired_records(db)
        return purged + len(orphans)

    async def _purge_employee(self, db: AsyncSession, employee_id: UUID, departed: bool) -> int:
        # Khóa tài khoản để Quản trị không mở lại giữa lúc đang xóa.
        account = await self._accounts.find(db, employee_id, lock="update")
        if await self._sos.has_unfinished_of_employee(db, employee_id):
            return 0
        now = self._clock.now()
        cases = await cases_of_employee(db, employee_id)
        due = [
            case
            for case in cases
            if case.status == CaseStatus.FROZEN_OFFBOARDED
            and case.purge_scheduled_at is not None
            and case.purge_scheduled_at <= now
        ]
        # Người được mở lại tài khoản chỉ mất hồ sơ đợt cũ, không mất dữ liệu mới.
        everything = (
            departed
            and account is not None
            and account.status is UserStatus.DEACTIVATED
            and len(due) == len(cases)
        )
        if not due and not everything:
            return 0
        self._record(db, due)
        await self.wipe(db, due, employee_id=employee_id if everything else None)
        return len(due)

    def _record(self, db: AsyncSession, cases: Sequence[PsychologyCase]) -> None:
        for case in cases:
            record(db, AuditAction.CASE_PURGED, actor_id=None, case_id=case.id)
