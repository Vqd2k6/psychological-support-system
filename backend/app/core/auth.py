"""Danh tính của request, kiểm tra vai trò và CSRF.

`core` không biết cách đọc phiên hay tài khoản; module `identity` cung cấp `Authenticator`
và `app.main` gắn nó vào ứng dụng lúc khởi động.
"""

import secrets
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from enum import StrEnum
from typing import Any, Protocol
from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import APIKeyCookie, APIKeyHeader

from app.core.errors import AppError, ErrorCode

SESSION_COOKIE = "ww_session"
CSRF_COOKIE = "ww_csrf"
CSRF_HEADER = "X-CSRF-Token"
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


class Role(StrEnum):
    EMPLOYEE = "EMPLOYEE"
    PSYCHOLOGIST = "PSYCHOLOGIST"
    ADMIN = "ADMIN"
    MANAGER = "MANAGER"


@dataclass(frozen=True, slots=True)
class Principal:
    """Người đang gọi API, đã xác thực."""

    user_id: UUID
    role: Role
    session_id: str
    csrf_token: str


class Authenticator(Protocol):
    async def authenticate(self, session_id: str) -> Principal | None: ...

    async def is_active(self, session_id: str) -> bool:
        """Phiên còn dùng được không, mà không gia hạn nó."""
        ...


session_scheme = APIKeyCookie(name=SESSION_COOKIE, scheme_name="SessionCookie", auto_error=False)
csrf_scheme = APIKeyHeader(name=CSRF_HEADER, scheme_name="CsrfHeader", auto_error=False)

ACCESS_ATTR = "__access__"
PUBLIC = "PUBLIC"


async def _authenticate(
    request: Request, session_id: str | None = Depends(session_scheme)
) -> Principal:
    authenticator: Authenticator = request.app.state.authenticator
    principal = await authenticator.authenticate(session_id) if session_id else None
    if principal is None:
        raise AppError(ErrorCode.COMMON_401)
    return principal


def _check_csrf(request: Request, principal: Principal) -> None:
    if request.method in SAFE_METHODS:
        return
    sent = request.headers.get(CSRF_HEADER, "")
    if not secrets.compare_digest(sent.encode(), principal.csrf_token.encode()):
        raise AppError(ErrorCode.COMMON_403)


def require(*roles: Role) -> Callable[..., Awaitable[Principal]]:
    """Dependency bắt buộc trên mọi route cần đăng nhập. Không truyền vai trò = mọi vai trò."""
    allowed = frozenset(roles or Role)

    async def dependency(
        request: Request, principal: Principal = Depends(_authenticate)
    ) -> Principal:
        _check_csrf(request, principal)
        if principal.role not in allowed:
            raise AppError(ErrorCode.COMMON_403)
        return principal

    setattr(dependency, ACCESS_ATTR, allowed)
    return dependency


def public() -> Callable[..., Awaitable[None]]:
    """Khai báo rõ route không cần đăng nhập. Route không khai báo gì thì test fail."""

    async def dependency() -> None:
        return None

    setattr(dependency, ACCESS_ATTR, PUBLIC)
    return dependency


def declared_access(route: Any) -> Any:
    """Đọc khai báo quyền của một route; dùng trong test quét toàn bộ route."""
    found = []
    stack = list(route.dependant.dependencies)
    while stack:
        dependant = stack.pop()
        access = getattr(dependant.call, ACCESS_ATTR, None)
        if access is not None:
            found.append(access)
        stack.extend(dependant.dependencies)
    return found


async def verify_origin(request: Request) -> None:
    """Chặn trang web khác gửi form đến API, kể cả endpoint chưa đăng nhập (chưa có CSRF token)."""
    if request.method in SAFE_METHODS:
        return
    origin = request.headers.get("origin")
    if origin is not None:
        if origin != request.app.state.settings.public_base_url:
            raise AppError(ErrorCode.COMMON_403)
    elif request.headers.get("sec-fetch-site", "same-origin") not in {"same-origin", "none"}:
        raise AppError(ErrorCode.COMMON_403)
