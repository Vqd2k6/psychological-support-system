"""Kiểu dữ liệu bất biến mà `identity` trao cho module khác, thay cho model DB."""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from uuid import UUID

from app.core.auth import Role


class UserStatus(StrEnum):
    PENDING = "PENDING"
    ACTIVE = "ACTIVE"
    DEACTIVATED = "DEACTIVATED"


@dataclass(frozen=True, slots=True)
class Account:
    id: UUID
    email: str
    full_name: str
    role: Role
    status: UserStatus
    phone_number: str | None
    personal_email: str | None
    department_id: UUID | None
    primary_psychologist_id: UUID | None
    backup_psychologist_id: UUID | None
    is_absent: bool
    locked_until: datetime | None
    deactivated_at: datetime | None
    created_at: datetime
    updated_at: datetime


@dataclass(frozen=True, slots=True)
class NewAccount:
    email: str
    full_name: str
    role: Role
    phone_number: str | None = None
    personal_email: str | None = None
    department_id: UUID | None = None
    primary_psychologist_id: UUID | None = None
    backup_psychologist_id: UUID | None = None


@dataclass(frozen=True, slots=True)
class ImageConsent:
    """Đồng thuận gửi ảnh khuôn mặt tới nhà cung cấp AI (Dear Little Me)."""

    given_at: datetime
    version: str


@dataclass(frozen=True, slots=True)
class AccountFilter:
    sort: str
    search: str | None = None
    role: Role | None = None
    status: UserStatus | None = None
    department_id: UUID | None = None
    psychologist_id: UUID | None = None


@dataclass(frozen=True, slots=True)
class IssuedInvitation:
    """Mã thô chỉ dùng cho lệnh tạo Quản trị đầu tiên; API không bao giờ trả nó."""

    id: UUID
    user_id: UUID
    expires_at: datetime
    code: str
