from collections.abc import Collection, Sequence
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Role
from app.core.db import fetch_one
from app.core.errors import AppError, ErrorCode
from app.core.pagination import Page, PageQuery, contains, fetch_page, order_by
from app.modules.identity.models import InviteCode, PasswordResetToken, User
from app.modules.identity.types import AccountFilter, UserStatus

_SORT = {"fullName": User.full_name, "email": User.email, "createdAt": User.created_at}

type Lock = Literal["share", "update"] | None


async def get(db: AsyncSession, user_id: UUID, *, lock: Lock = None) -> User | None:
    users = await get_many(db, [user_id], lock=lock)
    return users[0] if users else None


async def get_many(db: AsyncSession, ids: Collection[UUID], *, lock: Lock = None) -> list[User]:
    """Khóa theo thứ tự id để hai thao tác chạy cùng lúc không khóa chéo nhau."""
    if not ids:
        return []
    query = select(User).where(User.id.in_(ids)).order_by(User.id)
    if lock:
        query = query.with_for_update(read=lock == "share").execution_options(
            populate_existing=True
        )
    return list(await db.scalars(query))


async def get_by_email(db: AsyncSession, email: str, *, for_update: bool = False) -> User | None:
    query = select(User).where(User.email == email)
    if for_update:
        query = query.with_for_update().execution_options(populate_existing=True)
    return await fetch_one(db, query)


async def get_by_emails(db: AsyncSession, emails: Collection[str]) -> list[User]:
    if not emails:
        return []
    return list(await db.scalars(select(User).where(User.email.in_(emails))))


async def names(db: AsyncSession, ids: Collection[UUID]) -> dict[UUID, str]:
    if not ids:
        return {}
    rows = await db.execute(select(User.id, User.full_name).where(User.id.in_(ids)))
    return {user_id: full_name for user_id, full_name in rows}


async def add_users(db: AsyncSession, users: Sequence[User]) -> None:
    db.add_all(users)
    try:
        await db.flush()
    except IntegrityError as exc:
        if "users_email_key" in str(exc.orig):
            raise AppError(ErrorCode.ADM_001) from None
        raise


async def search(db: AsyncSession, criteria: AccountFilter, page: PageQuery) -> Page[User]:
    query = select(User)
    if criteria.search:
        text = criteria.search
        query = query.where(or_(contains(User.full_name, text), contains(User.email, text)))
    if criteria.role:
        query = query.where(User.role == criteria.role)
    if criteria.status:
        query = query.where(User.status == criteria.status)
    if criteria.department_id:
        query = query.where(User.department_id == criteria.department_id)
    if criteria.psychologist_id:
        query = query.where(assigned_to(criteria.psychologist_id))
    return await fetch_page(db, query.order_by(*order_by(criteria.sort, _SORT, User.id)), page)


def assigned_to(psychologist_id: UUID) -> Any:
    return or_(
        User.primary_psychologist_id == psychologist_id,
        User.backup_psychologist_id == psychologist_id,
    )


async def lock_assigned_employees(
    db: AsyncSession, psychologist_id: UUID, only: Collection[UUID] | None
) -> list[User]:
    query = select(User).where(assigned_to(psychologist_id)).order_by(User.id)
    if only is not None:
        query = query.where(User.id.in_(only))
    query = query.with_for_update().execution_options(populate_existing=True)
    return list(await db.scalars(query))


async def has_assigned_employees(db: AsyncSession, psychologist_id: UUID) -> bool:
    found = await db.scalar(select(User.id).where(assigned_to(psychologist_id)).limit(1))
    return found is not None


async def lock_active_admins(db: AsyncSession) -> list[User]:
    query = (
        select(User)
        .where(User.role == Role.ADMIN, User.status == UserStatus.ACTIVE)
        .order_by(User.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    return list(await db.scalars(query))


async def count_by_department(db: AsyncSession, ids: Collection[UUID]) -> dict[UUID, int]:
    """Số tài khoản chưa nghỉ việc của từng phòng ban."""
    rows = await db.execute(
        select(User.department_id, func.count())
        .where(User.department_id.in_(ids), User.status != UserStatus.DEACTIVATED)
        .group_by(User.department_id)
    )
    return {department_id: count for department_id, count in rows if department_id}


async def count_active_employees(db: AsyncSession, department_ids: Collection[UUID] | None) -> int:
    query = select(func.count()).where(User.role == Role.EMPLOYEE, User.status == UserStatus.ACTIVE)
    if department_ids is not None:
        query = query.where(User.department_id.in_(department_ids))
    return await db.scalar(query) or 0


async def departed_employees(db: AsyncSession, now: datetime, months: int) -> list[UUID]:
    """Nhân viên đã khóa tài khoản quá `months` tháng."""
    query = select(User.id).where(
        User.role == Role.EMPLOYEE,
        User.status == UserStatus.DEACTIVATED,
        User.deactivated_at <= now - func.make_interval(0, months),
    )
    return list(await db.scalars(query))


# ---- mã mời ----


async def void_invites(db: AsyncSession, user_ids: Collection[UUID]) -> None:
    await db.execute(
        update(InviteCode)
        .where(InviteCode.user_id.in_(user_ids), InviteCode.is_used.is_(False))
        .values(is_used=True)
    )


def add_invite(db: AsyncSession, invite: InviteCode) -> None:
    db.add(invite)


async def has_valid_invite(db: AsyncSession, user_id: UUID, code_hash: str, now: datetime) -> bool:
    found = await db.scalar(
        select(InviteCode.id).where(
            InviteCode.user_id == user_id,
            InviteCode.code_hash == code_hash,
            InviteCode.is_used.is_(False),
            InviteCode.expires_at > now,
        )
    )
    return found is not None


async def consume_invite(db: AsyncSession, user_id: UUID, code_hash: str, now: datetime) -> bool:
    """Dùng mã bằng một câu UPDATE có điều kiện: hai request cùng lúc chỉ một thành công."""
    consumed = await db.scalar(
        update(InviteCode)
        .where(
            InviteCode.user_id == user_id,
            InviteCode.code_hash == code_hash,
            InviteCode.is_used.is_(False),
            InviteCode.expires_at > now,
        )
        .values(is_used=True)
        .returning(InviteCode.id)
    )
    return consumed is not None


async def invite_expiries(
    db: AsyncSession, user_ids: Collection[UUID], now: datetime
) -> dict[UUID, datetime]:
    if not user_ids:
        return {}
    rows = await db.execute(
        select(InviteCode.user_id, func.max(InviteCode.expires_at))
        .where(
            InviteCode.user_id.in_(user_ids),
            InviteCode.is_used.is_(False),
            InviteCode.expires_at > now,
        )
        .group_by(InviteCode.user_id)
    )
    return {user_id: expires_at for user_id, expires_at in rows}


# ---- token đặt lại mật khẩu ----


async def void_reset_tokens(db: AsyncSession, user_id: UUID) -> None:
    await db.execute(
        update(PasswordResetToken)
        .where(PasswordResetToken.user_id == user_id, PasswordResetToken.is_used.is_(False))
        .values(is_used=True)
    )


def add_reset_token(db: AsyncSession, token: PasswordResetToken) -> None:
    db.add(token)


async def find_reset_token_owner(db: AsyncSession, token_hash: str, now: datetime) -> UUID | None:
    return await fetch_one(
        db,
        select(PasswordResetToken.user_id).where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.is_used.is_(False),
            PasswordResetToken.expires_at > now,
        ),
    )


async def consume_reset_token(db: AsyncSession, token_hash: str, now: datetime) -> UUID | None:
    return await db.scalar(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.is_used.is_(False),
            PasswordResetToken.expires_at > now,
        )
        .values(is_used=True)
        .returning(PasswordResetToken.user_id)
    )


async def set_lock_info(
    db: AsyncSession, email: str, *, failures: int, locked_until: datetime | None
) -> UUID | None:
    """Cột chỉ để Quản trị xem. Email không tồn tại thì câu lệnh không đổi gì."""
    return await db.scalar(
        update(User)
        .where(User.email == email)
        .values(failed_login_count=failures, locked_until=locked_until, updated_at=User.updated_at)
        .returning(User.id)
    )
