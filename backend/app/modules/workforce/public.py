"""Phần của `workforce` mà `app.main`, worker và CLI dùng."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Role
from app.core.db import unit_of_work
from app.modules.audit.public import AuditAction, record
from app.modules.identity.public import Accounts, IssuedInvitation, NewAccount, UserStatus
from app.modules.workforce.handover import HandoverService
from app.modules.workforce.imports import ImportService, expire_imports
from app.modules.workforce.service import WorkforceService
from app.modules.workforce.views import AccountViews


class AdminExistsError(Exception):
    """Email đã thuộc một tài khoản khác, không phải Quản trị đang chờ kích hoạt."""


async def bootstrap_admin(
    db: AsyncSession, accounts: Accounts, *, email: str, full_name: str
) -> IssuedInvitation:
    """Tạo Quản trị PENDING, hoặc cấp mã mới nếu người này đã được tạo mà chưa kích hoạt."""
    async with unit_of_work(db):
        account = (await accounts.find_by_emails(db, [email])).get(email)
        if account is None:
            new = NewAccount(email=email, full_name=full_name, role=Role.ADMIN)
            [account] = await accounts.create(db, [new])
            record(
                db,
                AuditAction.USER_CREATED,
                actor_id=None,
                metadata={"targetUserId": str(account.id), "role": account.role},
            )
        elif account.role is not Role.ADMIN or account.status is not UserStatus.PENDING:
            raise AdminExistsError
        [issued] = await accounts.issue_invitations(db, [account], actor_id=None)
        return issued


__all__ = [
    "AccountViews",
    "AdminExistsError",
    "HandoverService",
    "ImportService",
    "WorkforceService",
    "bootstrap_admin",
    "expire_imports",
]
