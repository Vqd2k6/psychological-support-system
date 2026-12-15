"""Quản lý vòng đời tài khoản cho module khác. Mọi hàm chạy trong transaction của người gọi."""

from collections.abc import Collection, Mapping, Sequence
from datetime import datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import Select, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Role
from app.core.clock import Clock
from app.core.crypto import TokenHasher
from app.core.errors import AppError, ErrorCode
from app.core.pagination import Page, PageQuery
from app.modules.audit.public import AuditAction, record
from app.modules.identity import codes, repository
from app.modules.identity.lockout import LoginLockout
from app.modules.identity.models import InviteCode, User
from app.modules.identity.types import (
    Account,
    AccountFilter,
    ImageConsent,
    IssuedInvitation,
    NewAccount,
    UserStatus,
)
from app.modules.notifications.public import EmailQueue, EmailTemplate


def active_user_ids() -> Select[tuple[UUID]]:
    """Truy vấn con: id tài khoản đang hoạt động, để module khác lọc mà không đọc bảng `users`."""
    return select(User.id).where(User.status == UserStatus.ACTIVE)


INVITE_TTL = timedelta(hours=72)
INVITE_PURPOSE = "invite"

# Các trường module khác được sửa trực tiếp. Trạng thái, mật khẩu, phiên có hàm riêng.
_EDITABLE = frozenset(
    {
        "full_name",
        "phone_number",
        "personal_email",
        "department_id",
        "role",
        "primary_psychologist_id",
        "backup_psychologist_id",
        "is_absent",
        "ai_image_consent_at",
        "ai_image_consent_version",
    }
)


def to_account(user: User) -> Account:
    return Account(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=Role(user.role),
        status=UserStatus(user.status),
        phone_number=user.phone_number,
        personal_email=user.personal_email,
        department_id=user.department_id,
        primary_psychologist_id=user.primary_psychologist_id,
        backup_psychologist_id=user.backup_psychologist_id,
        is_absent=user.is_absent,
        locked_until=user.locked_until,
        deactivated_at=user.deactivated_at,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


class Accounts:
    def __init__(
        self,
        *,
        hasher: TokenHasher,
        emails: EmailQueue,
        lockout: LoginLockout,
        clock: Clock,
        public_base_url: str,
    ) -> None:
        self._hasher = hasher
        self._emails = emails
        self._lockout = lockout
        self._clock = clock
        self._base_url = public_base_url

    # ---- đọc ----

    async def find(
        self, db: AsyncSession, user_id: UUID, *, lock: repository.Lock = None
    ) -> Account | None:
        user = await repository.get(db, user_id, lock=lock)
        return to_account(user) if user else None

    async def image_consent(self, db: AsyncSession, user_id: UUID) -> ImageConsent | None:
        user = await repository.get(db, user_id)
        if user is None or user.ai_image_consent_at is None or not user.ai_image_consent_version:
            return None
        return ImageConsent(user.ai_image_consent_at, user.ai_image_consent_version)

    async def find_many(
        self, db: AsyncSession, ids: Collection[UUID], *, lock: repository.Lock = None
    ) -> dict[UUID, Account]:
        users = await repository.get_many(db, ids, lock=lock)
        return {user.id: to_account(user) for user in users}

    async def find_by_emails(self, db: AsyncSession, emails: Collection[str]) -> dict[str, Account]:
        return {u.email: to_account(u) for u in await repository.get_by_emails(db, emails)}

    async def search(
        self, db: AsyncSession, criteria: AccountFilter, page: PageQuery
    ) -> Page[Account]:
        found = await repository.search(db, criteria, page)
        return Page([to_account(user) for user in found.items], found.total)

    async def names(self, db: AsyncSession, ids: Collection[UUID]) -> Mapping[UUID, str]:
        return await repository.names(db, ids)

    async def count_by_department(
        self, db: AsyncSession, department_ids: Collection[UUID]
    ) -> dict[UUID, int]:
        return await repository.count_by_department(db, department_ids)

    async def count_active_employees(
        self, db: AsyncSession, department_ids: Collection[UUID] | None = None
    ) -> int:
        """Nhân viên đang hoạt động; None là toàn công ty."""
        return await repository.count_active_employees(db, department_ids)

    async def departed_employees(self, db: AsyncSession, months: int) -> list[UUID]:
        return await repository.departed_employees(db, self._clock.now(), months)

    async def has_assigned_employees(self, db: AsyncSession, psychologist_id: UUID) -> bool:
        return await repository.has_assigned_employees(db, psychologist_id)

    async def lock_assigned_employees(
        self, db: AsyncSession, psychologist_id: UUID, only: Collection[UUID] | None = None
    ) -> list[Account]:
        users = await repository.lock_assigned_employees(db, psychologist_id, only)
        return [to_account(user) for user in users]

    async def lock_active_admins(self, db: AsyncSession) -> set[UUID]:
        return {user.id for user in await repository.lock_active_admins(db)}

    async def invite_expiries(
        self, db: AsyncSession, user_ids: Collection[UUID]
    ) -> dict[UUID, datetime]:
        return await repository.invite_expiries(db, user_ids, self._clock.now())

    # ---- ghi ----

    async def create(self, db: AsyncSession, accounts: Sequence[NewAccount]) -> list[Account]:
        users = [
            User(
                id=uuid4(),
                email=item.email,
                full_name=item.full_name,
                role=item.role,
                phone_number=item.phone_number,
                personal_email=item.personal_email,
                department_id=item.department_id,
                primary_psychologist_id=item.primary_psychologist_id,
                backup_psychologist_id=item.backup_psychologist_id,
            )
            for item in accounts
        ]
        await repository.add_users(db, users)
        return [to_account(user) for user in users]

    async def update(self, db: AsyncSession, user_id: UUID, changes: Mapping[str, Any]) -> Account:
        if not changes.keys() <= _EDITABLE:
            raise ValueError("Trường không được sửa trực tiếp")
        user = await self._locked(db, user_id)
        for name, value in changes.items():
            setattr(user, name, value)
        await db.flush()
        return to_account(user)

    async def assign_psychologists(
        self, db: AsyncSession, assignments: Mapping[UUID, tuple[UUID, UUID]]
    ) -> None:
        """Đặt (chính, dự phòng) cho từng nhân viên."""
        for user in await repository.get_many(db, assignments.keys(), lock="update"):
            user.primary_psychologist_id, user.backup_psychologist_id = assignments[user.id]
        await db.flush()

    async def deactivate(self, db: AsyncSession, user_id: UUID) -> Account:
        user = await self._locked(db, user_id)
        user.status = UserStatus.DEACTIVATED
        user.deactivated_at = self._clock.now()
        user.is_absent = False
        user.session_version += 1
        await self._void_credentials(db, user_id)
        await db.flush()
        return to_account(user)

    async def reopen(
        self,
        db: AsyncSession,
        user_id: UUID,
        *,
        department_id: UUID | None,
        primary_psychologist_id: UUID | None,
        backup_psychologist_id: UUID | None,
    ) -> Account:
        """Đưa tài khoản đã khóa về PENDING (D35): phải kích hoạt và đồng thuận lại từ đầu."""
        user = await self._locked(db, user_id)
        user.department_id = department_id
        user.primary_psychologist_id = primary_psychologist_id
        user.backup_psychologist_id = backup_psychologist_id
        user.status = UserStatus.PENDING
        user.password_hash = None
        user.consent_at = None
        user.consent_version = None
        user.ai_image_consent_at = None
        user.ai_image_consent_version = None
        user.deactivated_at = None
        user.locked_until = None
        user.failed_login_count = 0
        user.session_version += 1
        await self._void_credentials(db, user_id)
        await db.flush()
        return to_account(user)

    async def unlock_login(self, db: AsyncSession, account: Account) -> bool:
        """Gỡ khóa tạm. Trả về True nếu trước đó tài khoản thật sự đang bị khóa."""
        was_locked = account.locked_until is not None and account.locked_until > self._clock.now()
        await self._lockout.clear(account.email)
        await repository.set_lock_info(db, account.email, failures=0, locked_until=None)
        return was_locked

    async def issue_invitations(
        self, db: AsyncSession, accounts: Sequence[Account], *, actor_id: UUID | None
    ) -> list[IssuedInvitation]:
        """Cấp mã mới 72 giờ, hủy mọi mã cũ và email mời chưa gửi."""
        if any(account.status is not UserStatus.PENDING for account in accounts):
            raise AppError(ErrorCode.ADM_004)
        ids = [account.id for account in accounts]
        await repository.void_invites(db, ids)
        await self._emails.cancel_pending(db, ids, EmailTemplate.INVITATION)
        expires_at = self._clock.now() + INVITE_TTL
        issued = []
        for account in accounts:
            code = codes.new_invite_code()
            invite = InviteCode(
                id=uuid4(),
                user_id=account.id,
                code_hash=self._hasher.hash(INVITE_PURPOSE, code),
                expires_at=expires_at,
            )
            repository.add_invite(db, invite)
            self._emails.enqueue(
                db,
                recipient_user_id=account.id,
                to=account.email,
                template=EmailTemplate.INVITATION,
                values={
                    "fullName": account.full_name,
                    "code": code,
                    "activationUrl": f"{self._base_url}/activate",
                },
                expires_at=expires_at,
            )
            record(
                db,
                AuditAction.INVITATION_ISSUED,
                actor_id=actor_id,
                metadata={"targetUserId": str(account.id)},
            )
            issued.append(IssuedInvitation(invite.id, account.id, expires_at, code))
        return issued

    async def _locked(self, db: AsyncSession, user_id: UUID) -> User:
        user = await repository.get(db, user_id, lock="update")
        if user is None:
            raise AppError(ErrorCode.COMMON_404)
        return user

    async def _void_credentials(self, db: AsyncSession, user_id: UUID) -> None:
        await repository.void_invites(db, [user_id])
        await repository.void_reset_tokens(db, user_id)
        await self._emails.cancel_pending(db, [user_id])
