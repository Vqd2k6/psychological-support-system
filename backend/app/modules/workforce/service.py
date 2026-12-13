from collections.abc import Mapping, Sequence
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Principal, Role
from app.core.clock import Clock
from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.core.pagination import Page
from app.modules.audit.public import AuditAction, record
from app.modules.cases import public as cases
from app.modules.configuration.public import offboarding_retention_months
from app.modules.identity.public import (
    Account,
    AccountFilter,
    Accounts,
    Invitation,
    NewAccount,
    UserProfile,
    UserStatus,
)
from app.modules.organization.public import (
    ScopeSelection,
    clear_scopes,
    departments_by_id,
    replace_scopes,
    scopes_of,
)
from app.modules.safety.public import SosService
from app.modules.workforce.schemas import (
    AdminUser,
    CreateUser,
    ManagerScopeItem,
    ReactivateUser,
    ReplaceManagerScopes,
    ScopeInput,
    UpdateContact,
    UpdateUser,
    UserQuery,
)
from app.modules.workforce.views import AccountViews, scope_item

_PSYCHOLOGIST_FIELDS = {
    "primary_psychologist_id": "primaryPsychologistId",
    "backup_psychologist_id": "backupPsychologistId",
}


class WorkforceService:
    """Nghiệp vụ nhân sự của Quản trị.

    Thứ tự khóa trong mọi thao tác: Tâm lý viên (hoặc Quản trị) trước, rồi tới tài khoản bị tác
    động, rồi tới phòng ban. Giữ đúng thứ tự này thì hai thao tác cùng lúc không khóa chéo nhau.
    """

    def __init__(
        self, accounts: Accounts, views: AccountViews, clock: Clock, sos: SosService
    ) -> None:
        self._accounts = accounts
        self._sos = sos
        self._views = views
        self._clock = clock

    # ---- đọc ----

    async def list_users(self, db: AsyncSession, query: UserQuery) -> Page[AdminUser]:
        criteria = AccountFilter(
            sort=query.sort,
            search=query.q,
            role=query.role,
            status=query.status,
            department_id=query.department_id,
            psychologist_id=query.psychologist_id,
        )
        page = await self._accounts.search(db, criteria, query)
        return Page(await self._views.admin_users(db, page.items), page.total)

    async def get_user(self, db: AsyncSession, user_id: UUID) -> AdminUser:
        return await self._views.admin_user(db, await self._require(db, user_id))

    # ---- tạo & sửa ----

    async def create_user(self, db: AsyncSession, actor: Principal, body: CreateUser) -> AdminUser:
        async with unit_of_work(db):
            await self._require_new_email(db, body.email)
            await self._check_assignment(
                db,
                role=body.role,
                department_id=body.department_id,
                primary_id=body.primary_psychologist_id,
                backup_id=body.backup_psychologist_id,
                scopes=body.manager_scopes,
            )
            new = NewAccount(**body.model_dump(exclude={"manager_scopes"}))
            [account] = await self._accounts.create(db, [new])
            if body.role is Role.MANAGER:
                await _set_scopes(db, account.id, body.manager_scopes)
            record(
                db,
                AuditAction.USER_CREATED,
                actor_id=actor.user_id,
                metadata={"targetUserId": str(account.id), "role": account.role},
            )
            await self._accounts.issue_invitations(db, [account], actor_id=actor.user_id)
            return await self._views.admin_user(db, account)

    async def update_user(
        self, db: AsyncSession, actor: Principal, user_id: UUID, body: UpdateUser
    ) -> AdminUser:
        async with unit_of_work(db):
            changes = body.changes()
            scopes: list[ScopeInput] = changes.pop("manager_scopes", [])
            current = await self._require(db, user_id)
            await self._lock_psychologists(db, changes, current)
            account = await self._require(db, user_id, lock="update")
            changes = {k: v for k, v in changes.items() if getattr(account, k) != v}
            if account.status is not UserStatus.PENDING and changes.keys() & {
                "role",
                *_PSYCHOLOGIST_FIELDS,
            }:
                raise AppError(ErrorCode.ADM_002)
            if account.status is UserStatus.DEACTIVATED and changes.keys() & {
                "department_id",
                "is_absent",
            }:
                raise AppError(ErrorCode.ADM_002)
            role = Role(changes.get("role", account.role))
            became_manager = role is Role.MANAGER and account.role is not Role.MANAGER
            if scopes and not became_manager:
                raise _invalid_assignment(
                    "managerScopes",
                    "Chỉ gửi phạm vi khi đổi vai trò sang Quản lý. "
                    "Để sửa phạm vi của Quản lý, dùng mục phạm vi riêng.",
                )
            if changes.get("is_absent") and role is not Role.PSYCHOLOGIST:
                raise _invalid_assignment("isAbsent", "Chỉ Tâm lý viên mới có trạng thái vắng mặt.")
            if "role" in changes and account.role is Role.EMPLOYEE:
                # Rời vai trò nhân viên thì không còn Tâm lý viên phụ trách.
                for name in _PSYCHOLOGIST_FIELDS:
                    changes.setdefault(name, None)
            if changes.keys() & {"role", "department_id", *_PSYCHOLOGIST_FIELDS}:
                await self._check_assignment(
                    db,
                    role=role,
                    department_id=changes.get("department_id", account.department_id),
                    primary_id=changes.get(
                        "primary_psychologist_id", account.primary_psychologist_id
                    ),
                    backup_id=changes.get("backup_psychologist_id", account.backup_psychologist_id),
                    scopes=scopes if became_manager else None,
                )
            if changes:
                updated = await self._accounts.update(db, user_id, changes)
                if became_manager:
                    await _set_scopes(db, user_id, scopes)
                elif account.role is Role.MANAGER and role is not Role.MANAGER:
                    await clear_scopes(db, user_id)
                self._record_update(db, actor, user_id, changes)
                account = updated
            return await self._views.admin_user(db, account)

    async def update_my_contact(
        self, db: AsyncSession, actor: Principal, body: UpdateContact
    ) -> UserProfile:
        async with unit_of_work(db):
            changes = body.changes()
            await self._accounts.update(db, actor.user_id, changes)
            self._record_update(db, actor, actor.user_id, changes)
            return await self._views.load(db, actor.user_id)

    async def replace_manager_scopes(
        self, db: AsyncSession, actor: Principal, user_id: UUID, body: ReplaceManagerScopes
    ) -> list[ManagerScopeItem]:
        async with unit_of_work(db):
            account = await self._require(db, user_id, lock="update")
            if account.role is not Role.MANAGER:
                raise AppError(ErrorCode.ADM_002)
            before = (await scopes_of(db, [user_id]))[user_id]
            await _set_scopes(db, user_id, body.scopes, field="scopes")
            after = (await scopes_of(db, [user_id]))[user_id]
            if {(s.type, s.target) for s in before} != {(s.type, s.target) for s in after}:
                described = [f"{s.type}:{s.target.code}" if s.target else s.type for s in after]
                record(
                    db,
                    AuditAction.MANAGER_SCOPES_REPLACED,
                    actor_id=actor.user_id,
                    metadata={"targetUserId": str(user_id), "scopes": described},
                )
            return [scope_item(scope) for scope in after]

    # ---- khóa & mở lại ----

    async def deactivate_user(self, db: AsyncSession, actor: Principal, user_id: UUID) -> AdminUser:
        async with unit_of_work(db):
            if user_id == actor.user_id:
                raise AppError(ErrorCode.ADM_003)
            target = await self._require(db, user_id)
            if target.role is Role.ADMIN:
                # Khóa mọi Quản trị đang hoạt động, để hai người không cùng lúc khóa nhau.
                active_admins = await self._accounts.lock_active_admins(db)
                if active_admins <= {user_id}:
                    raise AppError(ErrorCode.ADM_003)
            account = await self._require(db, user_id, lock="update")
            if account.status is UserStatus.DEACTIVATED:
                return await self._views.admin_user(db, account)
            if account.role is Role.PSYCHOLOGIST and (
                await self._accounts.has_assigned_employees(db, user_id)
                or await cases.is_responsible(db, user_id)
                or await self._sos.has_unfinished_for(db, user_id)
            ):
                raise AppError(ErrorCode.AUTH_006)
            account = await self._accounts.deactivate(db, user_id)
            if account.role is Role.EMPLOYEE:
                await cases.freeze_for_offboarding(
                    db,
                    user_id,
                    now=self._clock.now(),
                    retention_months=await offboarding_retention_months(db),
                    actor_id=actor.user_id,
                )
            record(
                db,
                AuditAction.USER_DEACTIVATED,
                actor_id=actor.user_id,
                metadata={"targetUserId": str(user_id), "role": account.role},
            )
            return await self._views.admin_user(db, account)

    async def reactivate_user(
        self, db: AsyncSession, actor: Principal, user_id: UUID, body: ReactivateUser
    ) -> AdminUser:
        async with unit_of_work(db):
            await self._lock_psychologists(db, body.model_dump())
            account = await self._require(db, user_id, lock="update")
            if account.status is UserStatus.PENDING:
                return await self._views.admin_user(db, account)
            if account.status is UserStatus.ACTIVE:
                raise AppError(ErrorCode.ADM_002)
            department_id = (
                body.department_id
                if "department_id" in body.model_fields_set
                else account.department_id
            )
            await self._check_assignment(
                db,
                role=account.role,
                department_id=department_id,
                primary_id=body.primary_psychologist_id,
                backup_id=body.backup_psychologist_id,
                scopes=body.manager_scopes,
            )
            account = await self._accounts.reopen(
                db,
                user_id,
                department_id=department_id,
                primary_psychologist_id=body.primary_psychologist_id,
                backup_psychologist_id=body.backup_psychologist_id,
            )
            if account.role is Role.MANAGER:
                await _set_scopes(db, user_id, body.manager_scopes)
            record(
                db,
                AuditAction.USER_REACTIVATED,
                actor_id=actor.user_id,
                metadata={"targetUserId": str(user_id), "role": account.role},
            )
            await self._accounts.issue_invitations(db, [account], actor_id=actor.user_id)
            return await self._views.admin_user(db, account)

    async def unlock_user(self, db: AsyncSession, actor: Principal, user_id: UUID) -> AdminUser:
        async with unit_of_work(db):
            account = await self._require(db, user_id, lock="update")
            if await self._accounts.unlock_login(db, account):
                record(
                    db,
                    AuditAction.LOGIN_UNLOCKED,
                    actor_id=actor.user_id,
                    metadata={"targetUserId": str(user_id)},
                )
            return await self._views.admin_user(db, await self._require(db, user_id, lock="update"))

    # ---- mã mời ----

    async def invite_user(self, db: AsyncSession, actor: Principal, user_id: UUID) -> Invitation:
        async with unit_of_work(db):
            account = await self._require(db, user_id, lock="update")
            return await self._invite(db, actor, account)

    async def invite_own_employee(
        self, db: AsyncSession, actor: Principal, employee_id: UUID
    ) -> Invitation:
        """Tâm lý viên cấp lại mã cho nhân viên mình phụ trách chính.

        Không phụ trách và không tồn tại trả cùng một lỗi, để không dò được ai là nhân viên của ai.
        """
        async with unit_of_work(db):
            account = await self._accounts.find(db, employee_id, lock="update")
            if account is None or account.primary_psychologist_id != actor.user_id:
                raise AppError(ErrorCode.COMMON_403)
            return await self._invite(db, actor, account)

    async def _invite(self, db: AsyncSession, actor: Principal, account: Account) -> Invitation:
        [issued] = await self._accounts.issue_invitations(db, [account], actor_id=actor.user_id)
        return Invitation(id=issued.id, user_id=issued.user_id, expires_at=issued.expires_at)

    # ---- kiểm tra chung ----

    async def _require(self, db: AsyncSession, user_id: UUID, *, lock: Any = None) -> Account:
        account = await self._accounts.find(db, user_id, lock=lock)
        if account is None:
            raise AppError(ErrorCode.COMMON_404)
        return account

    async def _require_new_email(self, db: AsyncSession, email: str) -> None:
        existing = (await self._accounts.find_by_emails(db, [email])).get(email)
        if existing is None:
            return
        details = []
        if existing.status is UserStatus.DEACTIVATED:
            details.append(
                Detail(
                    "Tài khoản này đang khóa. Nếu người này quay lại làm việc, hãy mở lại "
                    "tài khoản cũ.",
                    field="email",
                    id=existing.id,
                    code="REACTIVATE_INSTEAD",
                )
            )
        raise AppError(ErrorCode.ADM_001, details)

    async def _lock_psychologists(
        self, db: AsyncSession, values: dict[str, Any], current: Account | None = None
    ) -> None:
        ids = {values[name] for name in _PSYCHOLOGIST_FIELDS if values.get(name)}
        if current is not None:
            ids |= {current.primary_psychologist_id, current.backup_psychologist_id} - {None}
        await self._accounts.find_many(db, ids, lock="share")

    async def _check_assignment(
        self,
        db: AsyncSession,
        *,
        role: Role,
        department_id: UUID | None,
        primary_id: UUID | None,
        backup_id: UUID | None,
        scopes: Sequence[ScopeInput] | None,
    ) -> None:
        """Kiểm tra phòng ban, Tâm lý viên và phạm vi có hợp với vai trò không (D5, D33, D34).

        `scopes=None` nghĩa là phạm vi không thay đổi nên không cần kiểm tra.
        """
        details: list[Detail] = []
        chosen = {"primaryPsychologistId": primary_id, "backupPsychologistId": backup_id}
        if role is Role.EMPLOYEE:
            if department_id is None:
                details.append(_required("departmentId", "Nhân viên cần có phòng ban."))
            details += [
                _required(field, "Nhân viên cần có Tâm lý viên chính và dự phòng.")
                for field, value in chosen.items()
                if value is None
            ]
            if primary_id is not None and primary_id == backup_id:
                message = "Tâm lý viên dự phòng phải khác Tâm lý viên chính."
                details.append(Detail(message, field="backupPsychologistId", code="SAME_PERSON"))
            details += await self.inactive_psychologists(db, chosen)
        else:
            details += [
                Detail("Chỉ nhân viên mới có Tâm lý viên phụ trách.", field=field, code="NOT_USED")
                for field, value in chosen.items()
                if value is not None
            ]
        if scopes is not None:
            if role is Role.MANAGER and not scopes:
                details.append(_required("managerScopes", "Quản lý cần ít nhất một phạm vi xem."))
            if role is not Role.MANAGER and scopes:
                message = "Chỉ Quản lý mới có phạm vi xem."
                details.append(Detail(message, field="managerScopes", code="NOT_USED"))
        if department_id is not None:
            found = await departments_by_id(db, [department_id], share_lock=True)
            if department_id not in found or not found[department_id].is_active:
                message = "Phòng ban không tồn tại hoặc đã ngừng hoạt động."
                details.append(Detail(message, field="departmentId", code="NOT_ACTIVE"))
        if details:
            raise AppError(ErrorCode.AUTH_005, details)

    async def inactive_psychologists(
        self, db: AsyncSession, chosen: Mapping[str, UUID | None]
    ) -> list[Detail]:
        """Khóa và kiểm tra từng người được chọn có phải Tâm lý viên đang hoạt động không."""
        ids = {user_id for user_id in chosen.values() if user_id}
        found = await self._accounts.find_many(db, ids, lock="share")
        return [
            Detail(
                "Người được chọn phải là Tâm lý viên đang hoạt động.",
                field=field,
                code="NOT_ACTIVE",
            )
            for field, user_id in chosen.items()
            if user_id is not None and not is_active_psychologist(found.get(user_id))
        ]

    def _record_update(
        self, db: AsyncSession, actor: Principal, user_id: UUID, changes: dict[str, Any]
    ) -> None:
        # Chỉ ghi tên trường. Giá trị cũ và mới là dữ liệu cá nhân.
        record(
            db,
            AuditAction.USER_UPDATED,
            actor_id=actor.user_id,
            metadata={"targetUserId": str(user_id), "fields": sorted(changes)},
        )


def is_active_psychologist(account: Account | None) -> bool:
    return (
        account is not None
        and account.role is Role.PSYCHOLOGIST
        and account.status is UserStatus.ACTIVE
    )


async def _set_scopes(
    db: AsyncSession, user_id: UUID, scopes: Sequence[ScopeInput], *, field: str = "managerScopes"
) -> None:
    selections: list[ScopeSelection] = [scope.selection() for scope in scopes]
    await replace_scopes(db, user_id, selections, field=field)


def _required(field: str, message: str) -> Detail:
    return Detail(message, field=field, code="MISSING")


def _invalid_assignment(field: str, message: str) -> AppError:
    return AppError(ErrorCode.AUTH_005, [Detail(message, field=field, code="NOT_ALLOWED")])
