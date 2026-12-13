"""Yêu cầu xóa sớm của người đã nghỉ việc: Quản trị tiếp nhận, Tâm lý viên thực hiện (D13).

Quản trị không bao giờ biết người yêu cầu có hồ sơ hay ca SOS hay không.
"""

from collections.abc import Collection, Sequence
from datetime import timedelta
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Role
from app.core.clock import Clock
from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.core.pagination import Page
from app.modules.audit.public import AuditAction, record
from app.modules.care import models, repository
from app.modules.care.schemas import (
    AdminErasureRequest,
    ErasureQuery,
    ErasureRequestCreate,
    ErasureRequestReassign,
    ErasureStatus,
    PsychologistErasureRequest,
)
from app.modules.care.wipe import Wiper
from app.modules.cases.clinical import cases_of_employee
from app.modules.configuration.public import erasure_due_hours
from app.modules.identity.public import Account, Accounts, PersonRef, UserStatus
from app.modules.notifications.public import (
    EmailQueue,
    EmailTemplate,
    NotificationChannel,
    add_notification,
)
from app.modules.safety.public import SosService

ERASURE_NOTICE = "Có một yêu cầu xử lý dữ liệu đang chờ"
ERASURE_ROUTE = "/psychologist/erasure-requests"
_DONE = (ErasureStatus.COMPLETED, ErasureStatus.PARTIALLY_RETAINED)


class ErasureService:
    def __init__(
        self,
        *,
        accounts: Accounts,
        sos: SosService,
        wiper: Wiper,
        emails: EmailQueue,
        clock: Clock,
    ) -> None:
        self._accounts = accounts
        self._sos = sos
        self._wiper = wiper
        self._emails = emails
        self._clock = clock

    # ---- Quản trị ----

    async def list_all(self, db: AsyncSession, query: ErasureQuery) -> Page[AdminErasureRequest]:
        page = await repository.erasure_requests(db, query, query.status)
        return Page(await self._for_admin(db, page.items), page.total)

    async def create(
        self, db: AsyncSession, admin_id: UUID, body: ErasureRequestCreate
    ) -> AdminErasureRequest:
        async with unit_of_work(db):
            person = await self._accounts.find(db, body.user_id, lock="update")
            if person is None or person.role is not Role.EMPLOYEE:
                detail = Detail("Không tìm thấy nhân viên này.", field="userId", code="NOT_FOUND")
                raise AppError(ErrorCode.COMMON_422, [detail])
            if person.status is not UserStatus.DEACTIVATED:
                raise AppError(ErrorCode.ERA_002)
            if await repository.open_erasure_of(db, person.id) is not None:
                raise AppError(ErrorCode.ERA_002)
            await self._require_psychologist(db, body.assigned_psychologist_id)
            now = self._clock.now()
            row = models.ErasureRequest(
                id=uuid4(),
                user_id=person.id,
                assigned_psy_id=body.assigned_psychologist_id,
                status=ErasureStatus.RECEIVED,
                requested_at=now,
                due_at=now + timedelta(hours=await erasure_due_hours(db)),
            )
            db.add(row)
            record(
                db,
                AuditAction.ERASURE_REQUESTED,
                actor_id=admin_id,
                metadata={
                    "requestId": str(row.id),
                    "targetUserId": str(person.id),
                    "assignedPsychologistId": str(body.assigned_psychologist_id),
                },
            )
            self._notify(db, body.assigned_psychologist_id)
            await db.flush()
            return (await self._for_admin(db, [row]))[0]

    async def reassign(
        self, db: AsyncSession, admin_id: UUID, request_id: UUID, body: ErasureRequestReassign
    ) -> AdminErasureRequest:
        async with unit_of_work(db):
            row = await repository.erasure_request(db, request_id)
            if row is None:
                raise AppError(ErrorCode.COMMON_404)
            if row.status in _DONE:
                raise AppError(ErrorCode.ERA_001)
            chosen = body.assigned_psychologist_id
            await self._require_psychologist(db, chosen)
            if row.assigned_psy_id != chosen:
                row.assigned_psy_id = chosen
                row.status = ErasureStatus.RECEIVED
                record(
                    db,
                    AuditAction.ERASURE_REASSIGNED,
                    actor_id=admin_id,
                    metadata={"requestId": str(row.id), "assignedPsychologistId": str(chosen)},
                )
                self._notify(db, chosen)
            await db.flush()
            return (await self._for_admin(db, [row]))[0]

    # ---- Tâm lý viên ----

    async def list_assigned(
        self, db: AsyncSession, psychologist_id: UUID, query: ErasureQuery
    ) -> Page[PsychologistErasureRequest]:
        async with unit_of_work(db):
            page = await repository.erasure_requests(db, query, query.status, psychologist_id)
            # Người được giao đã mở danh sách: coi như đã tiếp nhận.
            if query.status is not ErasureStatus.RECEIVED:
                for row in page.items:
                    if row.status == ErasureStatus.RECEIVED:
                        row.status = ErasureStatus.IN_PROGRESS
            return Page(await self._for_psychologist(db, page.items), page.total)

    async def execute(
        self, db: AsyncSession, psychologist_id: UUID, request_id: UUID
    ) -> PsychologistErasureRequest:
        async with unit_of_work(db):
            row = await repository.erasure_request(db, request_id)
            # Không được giao cho mình và không tồn tại trả cùng một lỗi.
            if row is None or row.assigned_psy_id != psychologist_id:
                raise AppError(ErrorCode.COMMON_403)
            if row.status in _DONE:
                raise AppError(ErrorCode.ERA_001)
            person = await self._accounts.find(db, row.user_id, lock="update")
            # Đã được mở lại tài khoản thì yêu cầu không còn đúng đối tượng.
            if person is None or person.status is not UserStatus.DEACTIVATED:
                raise AppError(ErrorCode.ERA_002)
            if await self._sos.has_unfinished_of_employee(db, person.id):
                raise AppError(ErrorCode.ERA_003)
            cases = await cases_of_employee(db, person.id)
            retained = await self._wiper.wipe(db, cases, employee_id=person.id)
            status = ErasureStatus.PARTIALLY_RETAINED if retained else ErasureStatus.COMPLETED
            for case in cases:
                record(
                    db,
                    AuditAction.ERASURE_EXECUTED,
                    actor_id=psychologist_id,
                    case_id=case.id,
                    metadata={"result": status.value},
                )
            row.status, row.completed_at = status, self._clock.now()
            if retained:
                row.legal_retention_note = "Giữ biên bản xử lý ca an toàn, không có nội dung (D25)."
            self._confirm(db, person)
            await db.flush()
            return (await self._for_psychologist(db, [row]))[0]

    # ---- nội bộ ----

    async def _require_psychologist(self, db: AsyncSession, user_id: UUID) -> None:
        found = await self._accounts.find(db, user_id, lock="share")
        if (
            found is None
            or found.role is not Role.PSYCHOLOGIST
            or found.status is not UserStatus.ACTIVE
        ):
            detail = Detail(
                "Người được chọn phải là Tâm lý viên đang hoạt động.",
                field="assignedPsychologistId",
                code="NOT_ACTIVE",
            )
            raise AppError(ErrorCode.AUTH_005, [detail])

    def _notify(self, db: AsyncSession, psychologist_id: UUID) -> None:
        add_notification(
            db,
            recipient_id=psychologist_id,
            neutral_title=ERASURE_NOTICE,
            target_route=ERASURE_ROUTE,
            channel=NotificationChannel.EMAIL_DIGEST,
        )

    def _confirm(self, db: AsyncSession, person: Account) -> None:
        """Email xác nhận trung tính. Hộp thư công ty có thể đã đóng nên ưu tiên email cá nhân."""
        self._emails.enqueue(
            db,
            recipient_user_id=person.id,
            to=person.personal_email or person.email,
            template=EmailTemplate.ERASURE_COMPLETED,
            values={"fullName": person.full_name},
        )

    async def _people(
        self, db: AsyncSession, ids: Collection[UUID | None]
    ) -> dict[UUID, PersonRef]:
        found = await self._accounts.find_many(db, [i for i in ids if i is not None])
        return {key: PersonRef(id=key, full_name=a.full_name) for key, a in found.items()}

    def _overdue(self, row: models.ErasureRequest) -> bool:
        return row.status not in _DONE and row.due_at < self._clock.now()

    async def _for_admin(
        self, db: AsyncSession, rows: Sequence[models.ErasureRequest]
    ) -> list[AdminErasureRequest]:
        people = await self._people(
            db, {i for row in rows for i in (row.user_id, row.assigned_psy_id)}
        )
        return [
            AdminErasureRequest(
                id=row.id,
                user=people[row.user_id],
                assigned_psychologist=people.get(row.assigned_psy_id)
                if row.assigned_psy_id
                else None,
                status=ErasureStatus(row.status),
                requested_at=row.requested_at,
                due_at=row.due_at,
                completed_at=row.completed_at,
                overdue=self._overdue(row),
            )
            for row in rows
        ]

    async def _for_psychologist(
        self, db: AsyncSession, rows: Sequence[models.ErasureRequest]
    ) -> list[PsychologistErasureRequest]:
        ids = [row.user_id for row in rows]
        people = await self._people(db, ids)
        with_sos = await self._sos.employees_with_records(db, ids)
        return [
            PsychologistErasureRequest(
                id=row.id,
                employee=people[row.user_id],
                status=ErasureStatus(row.status),
                requested_at=row.requested_at,
                due_at=row.due_at,
                completed_at=row.completed_at,
                overdue=self._overdue(row),
                has_sos_records=row.user_id in with_sos,
            )
            for row in rows
        ]
