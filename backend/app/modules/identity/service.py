"""Đăng nhập, kích hoạt, mật khẩu và xác thực phiên."""

import asyncio
import math
import time
from datetime import timedelta
from typing import NoReturn
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Principal, Role
from app.core.clock import Clock
from app.core.crypto import TokenHasher
from app.core.db import SessionFactory, unit_of_work
from app.core.errors import AppError, ErrorCode
from app.core.ratelimit import RateLimiter
from app.modules.audit.public import AuditAction, record
from app.modules.identity import codes, repository
from app.modules.identity.accounts import INVITE_PURPOSE
from app.modules.identity.lockout import LoginLockout
from app.modules.identity.models import PasswordResetToken
from app.modules.identity.passwords import Passwords
from app.modules.identity.schemas import (
    ActivateRequest,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    ResetPasswordRequest,
)
from app.modules.identity.sessions import NewSession, SessionStore, StoredSession
from app.modules.identity.types import UserStatus
from app.modules.notifications.public import EmailQueue, EmailTemplate

RESET_TTL = timedelta(minutes=30)
RESET_PURPOSE = "password-reset"
# Phản hồi quên mật khẩu luôn mất ít nhất ngần này giây, để thời gian không lộ email có thật.
_FORGOT_FLOOR_SECONDS = 0.4


class AuthService:
    def __init__(
        self,
        *,
        session_factory: SessionFactory,
        sessions: SessionStore,
        lockout: LoginLockout,
        limiter: RateLimiter,
        passwords: Passwords,
        hasher: TokenHasher,
        emails: EmailQueue,
        clock: Clock,
        public_base_url: str,
    ) -> None:
        self._session_factory = session_factory
        self._sessions = sessions
        self._lockout = lockout
        self._limiter = limiter
        self._passwords = passwords
        self._hasher = hasher
        self._emails = emails
        self._clock = clock
        self._base_url = public_base_url

    async def authenticate(self, session_id: str) -> Principal | None:
        """Đọc lại trạng thái từ DB ở mỗi request, nên khóa tài khoản có hiệu lực ngay."""
        stored = await self._sessions.touch(session_id)
        if stored is None:
            return None
        if not await self._account_allows(stored):
            await self._sessions.delete(session_id)
            return None
        return Principal(stored.user_id, stored.role, session_id, stored.csrf_token)

    async def is_active(self, session_id: str) -> bool:
        stored = await self._sessions.peek(session_id)
        return stored is not None and await self._account_allows(stored)

    async def _account_allows(self, stored: StoredSession) -> bool:
        async with self._session_factory() as db:
            user = await repository.get(db, stored.user_id)
        return (
            user is not None
            and user.status == UserStatus.ACTIVE
            and user.session_version == stored.version
            and user.role == stored.role
        )

    async def login(self, db: AsyncSession, body: LoginRequest) -> tuple[UUID, NewSession]:
        last_attempt, wait = await self._reserve_attempt(body.email)
        async with unit_of_work(db):
            user = await repository.get_by_email(db, body.email)
        usable = user is not None and user.status == UserStatus.ACTIVE
        stored_hash = user.password_hash if user and usable else None
        matched = await self._passwords.verify(stored_hash, body.password)
        if user is None or not matched or user.role != body.portal_role:
            await self._fail_attempt(db, body.email, last_attempt, wait, ErrorCode.AUTH_001)
        rehashed = (
            await self._passwords.hash(body.password)
            if stored_hash and self._passwords.needs_rehash(stored_hash)
            else None
        )
        async with unit_of_work(db):
            if rehashed:
                await self._replace_hash(db, user.id, stored_hash, rehashed)
            if user.failed_login_count or user.locked_until:
                await repository.set_lock_info(db, body.email, failures=0, locked_until=None)
            if user.role != Role.EMPLOYEE:
                record(
                    db,
                    AuditAction.STAFF_LOGIN,
                    actor_id=user.id,
                    metadata={"role": user.role},
                )
        await self._lockout.clear(body.email)
        session = await self._sessions.create(user.id, Role(user.role), user.session_version)
        return user.id, session

    async def activate(self, db: AsyncSession, body: ActivateRequest) -> tuple[UUID, NewSession]:
        wait = await self._limiter.hit("activate", body.email, limit=10, window=900)
        if wait is not None:
            raise AppError(ErrorCode.COMMON_429, headers={"Retry-After": str(wait)})
        code_hash = self._hasher.hash(INVITE_PURPOSE, codes.normalize_invite_code(body.invite_code))
        async with unit_of_work(db):
            user = await repository.get_by_email(db, body.email)
            usable = (
                user is not None
                and user.status == UserStatus.PENDING
                and await repository.has_valid_invite(db, user.id, code_hash, self._clock.now())
            )
        if not usable:
            raise AppError(ErrorCode.AUTH_003)
        password_hash = await self._passwords.hash(body.password)
        async with unit_of_work(db):
            now = self._clock.now()
            user = await repository.get_by_email(db, body.email, for_update=True)
            if (
                user is None
                or user.status != UserStatus.PENDING
                or not await repository.consume_invite(db, user.id, code_hash, now)
            ):
                raise AppError(ErrorCode.AUTH_003)
            user.status = UserStatus.ACTIVE
            user.password_hash = password_hash
            user.consent_at = now
            user.consent_version = body.consent_version
            user.session_version += 1
            record(
                db,
                AuditAction.CONSENT_ACCEPTED,
                actor_id=user.id,
                metadata={"consentVersion": body.consent_version},
            )
            record(db, AuditAction.ACCOUNT_ACTIVATED, actor_id=user.id)
        await self._lockout.clear(body.email)
        session = await self._sessions.create(user.id, Role(user.role), user.session_version)
        return user.id, session

    async def request_password_reset(self, db: AsyncSession, body: ForgotPasswordRequest) -> None:
        started = time.monotonic()
        # Chặn gửi dồn dập vào hộp thư của một người. Vượt giới hạn thì im lặng bỏ qua.
        blocked = await self._limiter.hit("forgot", body.email, limit=3, window=3600)
        if blocked is None:
            async with unit_of_work(db):
                await self._issue_reset_token(db, body.email)
        await asyncio.sleep(max(0.0, _FORGOT_FLOOR_SECONDS - (time.monotonic() - started)))

    async def _issue_reset_token(self, db: AsyncSession, email: str) -> None:
        user = await repository.get_by_email(db, email, for_update=True)
        if user is None or user.status != UserStatus.ACTIVE:
            return
        await repository.void_reset_tokens(db, user.id)
        await self._emails.cancel_pending(db, [user.id], EmailTemplate.PASSWORD_RESET)
        token = codes.new_reset_token()
        expires_at = self._clock.now() + RESET_TTL
        repository.add_reset_token(
            db,
            PasswordResetToken(
                id=uuid4(),
                user_id=user.id,
                token_hash=self._hasher.hash(RESET_PURPOSE, token),
                expires_at=expires_at,
            ),
        )
        self._emails.enqueue(
            db,
            recipient_user_id=user.id,
            to=user.email,
            template=EmailTemplate.PASSWORD_RESET,
            values={
                "fullName": user.full_name,
                # Token nằm sau dấu # nên trình duyệt không gửi nó lên server hay ghi vào log.
                "resetUrl": f"{self._base_url}/reset-password#token={token}",
            },
            expires_at=expires_at,
        )

    async def reset_password(self, db: AsyncSession, body: ResetPasswordRequest) -> None:
        token_hash = self._hasher.hash(RESET_PURPOSE, body.token)
        async with unit_of_work(db):
            owner = await repository.find_reset_token_owner(db, token_hash, self._clock.now())
        if owner is None:
            raise AppError(ErrorCode.AUTH_007)
        password_hash = await self._passwords.hash(body.new_password)
        async with unit_of_work(db):
            user = await repository.get(db, owner, lock="update")
            consumed = await repository.consume_reset_token(db, token_hash, self._clock.now())
            if user is None or user.status != UserStatus.ACTIVE or consumed is None:
                raise AppError(ErrorCode.AUTH_007)
            user.password_hash = password_hash
            user.session_version += 1
            user.failed_login_count = 0
            user.locked_until = None
            record(db, AuditAction.PASSWORD_RESET, actor_id=user.id)
        await self._lockout.clear(user.email)

    async def change_password(
        self, db: AsyncSession, principal: Principal, body: ChangePasswordRequest
    ) -> NewSession:
        async with unit_of_work(db):
            user = await repository.get(db, principal.user_id)
        if user is None:
            raise AppError(ErrorCode.COMMON_401)
        last_attempt, wait = await self._reserve_attempt(user.email)
        verified_hash = user.password_hash
        if not await self._passwords.verify(verified_hash, body.current_password):
            await self._fail_attempt(db, user.email, last_attempt, wait, ErrorCode.AUTH_008)
        password_hash = await self._passwords.hash(body.new_password)
        async with unit_of_work(db):
            user = await repository.get(db, principal.user_id, lock="update")
            # Mật khẩu vừa bị đổi ở nơi khác, hoặc tài khoản vừa bị khóa.
            if user is None or user.password_hash != verified_hash:
                raise AppError(ErrorCode.COMMON_401)
            user.password_hash = password_hash
            user.session_version += 1
            await repository.void_reset_tokens(db, user.id)
            record(db, AuditAction.PASSWORD_CHANGED, actor_id=user.id)
        await self._lockout.clear(user.email)
        await self._sessions.delete(principal.session_id)
        return await self._sessions.create(user.id, principal.role, user.session_version)

    async def logout(self, principal: Principal) -> None:
        await self._sessions.delete(principal.session_id)

    async def _reserve_attempt(self, email: str) -> tuple[bool, int]:
        allowed, last_attempt, wait = await self._lockout.reserve(email)
        if not allowed:
            raise _locked(wait)
        return last_attempt, wait

    async def _fail_attempt(
        self, db: AsyncSession, email: str, last_attempt: bool, wait: int, error: ErrorCode
    ) -> NoReturn:
        if not last_attempt:
            raise AppError(error)
        async with unit_of_work(db):
            locked_until = self._clock.now() + timedelta(seconds=wait)
            user_id = await repository.set_lock_info(
                db, email, failures=5, locked_until=locked_until
            )
            if user_id is not None:
                record(
                    db,
                    AuditAction.LOGIN_LOCKED,
                    actor_id=None,
                    metadata={"targetUserId": str(user_id)},
                )
        raise _locked(wait)

    async def _replace_hash(
        self, db: AsyncSession, user_id: UUID, old: str | None, new: str
    ) -> None:
        user = await repository.get(db, user_id, lock="update")
        if user is not None and user.password_hash == old:
            user.password_hash = new


def _locked(wait: int) -> AppError:
    return AppError(
        ErrorCode.AUTH_002,
        headers={"Retry-After": str(wait)},
        params={"minutes": math.ceil(wait / 60)},
    )
