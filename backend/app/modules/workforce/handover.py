"""Chuyển giao nhân viên và hồ sơ giữa các Tâm lý viên (D5)."""

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Principal, Role
from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.modules.audit.public import AuditAction, record
from app.modules.cases import public as cases
from app.modules.identity.public import Account, Accounts, UserStatus
from app.modules.notifications.public import NotificationChannel, add_notification
from app.modules.safety.public import SosService
from app.modules.workforce.schemas import HandoverRequest, HandoverResult
from app.modules.workforce.service import is_active_psychologist

# Tiêu đề trung tính: không tên, không số lượng (FR-NOTIF-02).
EMPLOYEE_NOTICE = "Thông tin người phụ trách đồng hành của bạn đã được cập nhật."
PSYCHOLOGIST_NOTICE = "Bạn vừa được giao thêm người đồng hành. Vui lòng đăng nhập để xem."


class HandoverService:
    def __init__(self, accounts: Accounts, sos: SosService) -> None:
        self._accounts = accounts
        self._sos = sos

    async def hand_over(
        self, db: AsyncSession, actor: Principal, body: HandoverRequest
    ) -> HandoverResult:
        async with unit_of_work(db):
            await self._check_people(db, body)
            employees = await self._accounts.lock_assigned_employees(
                db, body.from_psychologist_id, body.employee_ids or None
            )
            employees = [e for e in employees if _moves(e, body) != (False, False)]
            _require_all_found(employees, body)
            assignments = _plan(employees, body)
            await self._accounts.assign_psychologists(db, assignments)
            # Ca SOS đang chạy của những nhân viên này đi theo người mới (D45).
            await self._sos.reroute(db, [e.id for e in employees])
            _notify(db, employees, assignments, body.to_psychologist_id)

            primary_ids = [e.id for e in employees if _moves(e, body)[0]]
            if body.assignment != "BACKUP":
                await cases.hand_over(
                    db,
                    employee_ids=primary_ids,
                    from_id=body.from_psychologist_id,
                    to_id=body.to_psychologist_id,
                    include_orphans=not body.employee_ids,
                    actor_id=actor.user_id,
                )
            fallback = body.fallback_psychologist_id
            record(
                db,
                AuditAction.HANDOVER_COMPLETED,
                actor_id=actor.user_id,
                metadata={
                    "fromPsychologistId": str(body.from_psychologist_id),
                    "toPsychologistId": str(body.to_psychologist_id),
                    "fallbackPsychologistId": str(fallback) if fallback else None,
                    "assignment": body.assignment,
                    "employeeCount": len(employees),
                },
            )
            return HandoverResult(
                employee_count=len(employees),
                primary_count=len(primary_ids),
                backup_count=sum(_moves(e, body)[1] for e in employees),
            )

    async def _check_people(self, db: AsyncSession, body: HandoverRequest) -> None:
        chosen = {
            "fromPsychologistId": body.from_psychologist_id,
            "toPsychologistId": body.to_psychologist_id,
            "fallbackPsychologistId": body.fallback_psychologist_id,
        }
        ids = {user_id for user_id in chosen.values() if user_id}
        # Khóa để không ai trong số này bị khóa tài khoản giữa chừng.
        found = await self._accounts.find_many(db, ids, lock="update")
        details = []
        if len(ids) != sum(user_id is not None for user_id in chosen.values()):
            message = "Người chuyển đi, người nhận và người thay phải là những người khác nhau."
            details.append(Detail(message, field="toPsychologistId", code="SAME_PERSON"))
        source = found.get(body.from_psychologist_id)
        if source is None or source.role is not Role.PSYCHOLOGIST:
            message = "Người chuyển đi phải là Tâm lý viên."
            details.append(Detail(message, field="fromPsychologistId", code="NOT_PSYCHOLOGIST"))
        for field in ("toPsychologistId", "fallbackPsychologistId"):
            user_id = chosen[field]
            if user_id and not is_active_psychologist(found.get(user_id)):
                message = "Người được chọn phải là Tâm lý viên đang hoạt động."
                details.append(Detail(message, field=field, code="NOT_ACTIVE"))
        if details:
            raise AppError(ErrorCode.AUTH_005, details)


def _notify(
    db: AsyncSession,
    employees: list[Account],
    assignments: dict[UUID, tuple[UUID, UUID]],
    target: UUID,
) -> None:
    """Báo nhân viên đang làm, người nhận và người thay (nếu dùng tới), mỗi người một lần."""
    for employee in employees:
        if employee.status is UserStatus.ACTIVE:
            add_notification(
                db,
                recipient_id=employee.id,
                neutral_title=EMPLOYEE_NOTICE,
                target_route="/employee/settings",
                channel=NotificationChannel.EMAIL_DIGEST,
            )
    if not employees:
        return
    # Người chưa từng giữ vai nào với nhân viên là người thay; người nhận luôn được báo.
    held = {e.id: {e.primary_psychologist_id, e.backup_psychologist_id} for e in employees}
    newcomers = {p for key, pair in assignments.items() for p in pair if p not in held[key]}
    for psychologist_id in newcomers | {target}:
        add_notification(
            db,
            recipient_id=psychologist_id,
            neutral_title=PSYCHOLOGIST_NOTICE,
            target_route="/psychologist",
            channel=NotificationChannel.EMAIL_DIGEST,
        )


def _moves(employee: Account, body: HandoverRequest) -> tuple[bool, bool]:
    """(chuyển vai chính, chuyển vai dự phòng) của một nhân viên."""
    source = body.from_psychologist_id
    return (
        body.assignment in {"PRIMARY", "BOTH"} and employee.primary_psychologist_id == source,
        body.assignment in {"BACKUP", "BOTH"} and employee.backup_psychologist_id == source,
    )


def _require_all_found(employees: list[Account], body: HandoverRequest) -> None:
    missing = set(body.employee_ids) - {e.id for e in employees}
    if missing:
        raise AppError(
            ErrorCode.COMMON_422,
            [
                Detail(
                    "Người chuyển đi không giữ vai trò này với nhân viên.",
                    field="employeeIds",
                    id=employee_id,
                    code="NOT_ASSIGNED",
                )
                for employee_id in sorted(missing)
            ],
        )


def _plan(employees: list[Account], body: HandoverRequest) -> dict[UUID, tuple[UUID, UUID]]:
    """Tính (chính, dự phòng) mới của từng nhân viên.

    Nếu người nhận đang giữ vai còn lại thì người nhận làm chính và người thay làm dự phòng.
    """
    target, fallback = body.to_psychologist_id, body.fallback_psychologist_id
    plan: dict[UUID, tuple[UUID, UUID]] = {}
    blocked = []
    for employee in employees:
        primary, backup = employee.primary_psychologist_id, employee.backup_psychologist_id
        moves_primary, _ = _moves(employee, body)
        other = backup if moves_primary else primary
        if other == target:
            if fallback is None:
                blocked.append(employee.id)
                continue
            plan[employee.id] = (target, fallback)
        elif other is None:
            # Chỉ có thể là tài khoản đã khóa từ trước; nhân viên đang làm luôn đủ hai người.
            blocked.append(employee.id)
        else:
            plan[employee.id] = (target, other) if moves_primary else (other, target)
    if blocked:
        raise AppError(
            ErrorCode.ADM_006,
            [
                Detail(
                    "Người nhận đang giữ vai còn lại của nhân viên này.",
                    field="fallbackPsychologistId",
                    id=employee_id,
                    code="FALLBACK_REQUIRED",
                )
                for employee_id in blocked
            ],
        )
    return plan
