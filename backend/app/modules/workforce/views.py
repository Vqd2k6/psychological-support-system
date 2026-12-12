"""Dựng phản hồi từ dữ liệu của nhiều module, gom truy vấn để danh sách dài vẫn nhanh."""

from collections.abc import Mapping, Sequence
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Role
from app.core.clock import Clock
from app.core.errors import AppError, ErrorCode
from app.modules.identity.public import (
    Account,
    Accounts,
    DepartmentRef,
    PersonRef,
    UserProfile,
    UserStatus,
    idle_seconds,
)
from app.modules.organization.public import OrgUnit, Scope, departments_by_id, scopes_of
from app.modules.workforce.schemas import AdminUser, ManagerScopeItem


class AccountViews:
    def __init__(self, accounts: Accounts, clock: Clock) -> None:
        self._accounts = accounts
        self._clock = clock

    async def load(self, db: AsyncSession, user_id: UUID) -> UserProfile:
        """Hồ sơ của chính người dùng; dùng cho /me, đăng nhập và kích hoạt."""
        account = await self._accounts.find(db, user_id)
        if account is None:
            raise AppError(ErrorCode.COMMON_401)
        departments = await departments_by_id(db, _department_ids([account]))
        names = await self._accounts.names(db, _psychologist_ids([account]))
        return UserProfile(
            id=account.id,
            email=account.email,
            full_name=account.full_name,
            role=account.role,
            idle_timeout_seconds=idle_seconds(account.role),
            phone_number=account.phone_number,
            personal_email=account.personal_email,
            department=_department(account.department_id, departments),
            primary_psychologist=_person(account.primary_psychologist_id, names),
            backup_psychologist=_person(account.backup_psychologist_id, names),
        )

    async def admin_users(self, db: AsyncSession, accounts: Sequence[Account]) -> list[AdminUser]:
        departments = await departments_by_id(db, _department_ids(accounts))
        names = await self._accounts.names(db, _psychologist_ids(accounts))
        scopes = await scopes_of(db, {a.id for a in accounts if a.role is Role.MANAGER})
        pending = {a.id for a in accounts if a.status is UserStatus.PENDING}
        expiries = await self._accounts.invite_expiries(db, pending)
        now = self._clock.now()
        return [
            AdminUser(
                id=a.id,
                email=a.email,
                full_name=a.full_name,
                role=a.role,
                status=a.status,
                phone_number=a.phone_number,
                personal_email=a.personal_email,
                department=_department(a.department_id, departments),
                primary_psychologist=_person(a.primary_psychologist_id, names),
                backup_psychologist=_person(a.backup_psychologist_id, names),
                manager_scopes=[scope_item(scope) for scope in scopes.get(a.id, [])],
                is_absent=a.is_absent,
                locked_until=a.locked_until if a.locked_until and a.locked_until > now else None,
                invite_expires_at=expiries.get(a.id),
                deactivated_at=a.deactivated_at,
                created_at=a.created_at,
                updated_at=a.updated_at,
            )
            for a in accounts
        ]

    async def admin_user(self, db: AsyncSession, account: Account) -> AdminUser:
        return (await self.admin_users(db, [account]))[0]


def scope_item(scope: Scope) -> ManagerScopeItem:
    target = DepartmentRef.model_validate(scope.target) if scope.target else None
    return ManagerScopeItem(scope_type=scope.type, target=target)


def _department_ids(accounts: Sequence[Account]) -> set[UUID]:
    return {a.department_id for a in accounts if a.department_id}


def _psychologist_ids(accounts: Sequence[Account]) -> set[UUID]:
    ids = {a.primary_psychologist_id for a in accounts}
    ids |= {a.backup_psychologist_id for a in accounts}
    return {user_id for user_id in ids if user_id}


def _department(
    department_id: UUID | None, departments: dict[UUID, OrgUnit]
) -> DepartmentRef | None:
    return DepartmentRef.model_validate(departments[department_id]) if department_id else None


def _person(user_id: UUID | None, names: Mapping[UUID, str]) -> PersonRef | None:
    return PersonRef(id=user_id, full_name=names[user_id]) if user_id else None
