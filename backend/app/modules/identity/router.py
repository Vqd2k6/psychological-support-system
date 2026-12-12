from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response

from app.core.auth import CSRF_COOKIE, SESSION_COOKIE, Principal, public, require
from app.core.deps import AppSettings, DbSession
from app.core.errors import ErrorCode, error_responses, validation_error_code
from app.core.ratelimit import limit_by_ip
from app.core.schemas import Envelope, MessageData
from app.modules.identity.schemas import (
    ActivateRequest,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    ResetPasswordRequest,
    UserProfile,
)
from app.modules.identity.service import AuthService
from app.modules.identity.sessions import NewSession

router = APIRouter(tags=["Auth"])


def _auth_service(request: Request) -> AuthService:
    service: AuthService = request.app.state.auth_service
    return service


Auth = Annotated[AuthService, Depends(_auth_service)]
CurrentUser = Annotated[Principal, Depends(require())]


def _set_cookies(response: Response, session: NewSession, *, secure: bool) -> None:
    response.set_cookie(
        SESSION_COOKIE, session.session_id, httponly=True, secure=secure, samesite="lax", path="/"
    )
    # Frontend phải đọc được cookie này để gắn vào header X-CSRF-Token, nên không đặt HttpOnly.
    response.set_cookie(
        CSRF_COOKIE, session.csrf_token, httponly=False, secure=secure, samesite="lax", path="/"
    )


# Cả công ty có thể ra Internet bằng một IP, nên giới hạn theo IP để rộng.
# Việc chống dò mật khẩu do khóa tạm theo email đảm nhiệm.
@router.post(
    "/auth/login",
    operation_id="login",
    responses=error_responses(400, 401, 422, 423, 429, 503),
    dependencies=[Depends(public()), Depends(limit_by_ip("login", limit=300, window=60))],
)
async def login(
    request: Request,
    response: Response,
    body: LoginRequest,
    db: DbSession,
    auth: Auth,
    settings: AppSettings,
) -> Envelope[UserProfile]:
    user_id, session = await auth.login(db, body)
    profile: UserProfile = await request.app.state.profile_loader.load(db, user_id)
    _set_cookies(response, session, secure=settings.cookie_secure)
    return Envelope(data=profile)


@router.post(
    "/auth/activate",
    operation_id="activateAccount",
    responses=error_responses(400, 422, 429, 503),
    dependencies=[Depends(public()), Depends(limit_by_ip("activate", limit=300, window=60))],
)
@validation_error_code(ErrorCode.AUTH_004, "password", "consentAccepted")
async def activate(
    request: Request,
    response: Response,
    body: ActivateRequest,
    db: DbSession,
    auth: Auth,
    settings: AppSettings,
) -> Envelope[UserProfile]:
    user_id, session = await auth.activate(db, body)
    profile: UserProfile = await request.app.state.profile_loader.load(db, user_id)
    _set_cookies(response, session, secure=settings.cookie_secure)
    return Envelope(data=profile)


@router.post(
    "/auth/forgot-password",
    operation_id="requestPasswordReset",
    responses=error_responses(400, 422, 429),
    dependencies=[Depends(public()), Depends(limit_by_ip("forgot", limit=60, window=60))],
)
async def forgot_password(
    body: ForgotPasswordRequest, db: DbSession, auth: Auth
) -> Envelope[MessageData]:
    await auth.request_password_reset(db, body)
    message = "Nếu email này có tài khoản đang hoạt động, bạn sẽ nhận được liên kết trong ít phút."
    return Envelope(data=MessageData(message=message))


@router.post(
    "/auth/reset-password",
    operation_id="resetPassword",
    responses=error_responses(400, 422, 429),
    dependencies=[Depends(public()), Depends(limit_by_ip("reset", limit=60, window=60))],
)
async def reset_password(
    body: ResetPasswordRequest, db: DbSession, auth: Auth
) -> Envelope[MessageData]:
    await auth.reset_password(db, body)
    message = "Mật khẩu đã được đặt lại. Vui lòng đăng nhập bằng mật khẩu mới."
    return Envelope(data=MessageData(message=message))


@router.post(
    "/auth/logout",
    operation_id="logout",
    status_code=204,
    responses=error_responses(401, 403),
)
async def logout(
    response: Response, principal: CurrentUser, auth: Auth, settings: AppSettings
) -> None:
    await auth.logout(principal)
    for name in (SESSION_COOKIE, CSRF_COOKIE):
        response.delete_cookie(name, path="/", secure=settings.cookie_secure, samesite="lax")


@router.put(
    "/me/password",
    operation_id="changeMyPassword",
    status_code=204,
    responses=error_responses(400, 401, 403, 422, 423),
)
async def change_password(
    response: Response,
    body: ChangePasswordRequest,
    principal: CurrentUser,
    db: DbSession,
    auth: Auth,
    settings: AppSettings,
) -> None:
    session = await auth.change_password(db, principal, body)
    _set_cookies(response, session, secure=settings.cookie_secure)
