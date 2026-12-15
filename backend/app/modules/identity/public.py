"""Cửa duy nhất để module khác làm việc với tài khoản."""

from typing import Protocol
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity.accounts import Accounts, active_user_ids
from app.modules.identity.lockout import LoginLockout
from app.modules.identity.passwords import Passwords
from app.modules.identity.schemas import DepartmentRef, Invitation, PersonRef, UserProfile
from app.modules.identity.service import AuthService
from app.modules.identity.sessions import SessionStore, idle_seconds
from app.modules.identity.types import (
    Account,
    AccountFilter,
    ImageConsent,
    IssuedInvitation,
    NewAccount,
    UserStatus,
)


class ProfileLoader(Protocol):
    """Dựng hồ sơ kèm phòng ban và Tâm lý viên. Module `workforce` cung cấp."""

    async def load(self, db: AsyncSession, user_id: UUID) -> UserProfile: ...


__all__ = [
    "Account",
    "AccountFilter",
    "Accounts",
    "AuthService",
    "DepartmentRef",
    "ImageConsent",
    "Invitation",
    "IssuedInvitation",
    "LoginLockout",
    "NewAccount",
    "Passwords",
    "PersonRef",
    "ProfileLoader",
    "SessionStore",
    "UserProfile",
    "UserStatus",
    "active_user_ids",
    "idle_seconds",
]
