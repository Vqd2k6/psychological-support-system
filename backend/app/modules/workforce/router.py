from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile

from app.core.auth import Principal, Role, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.idempotency import IdempotencyHeader
from app.core.pagination import page_envelope
from app.core.schemas import Envelope, PageEnvelope
from app.modules.identity.public import Invitation, UserProfile
from app.modules.workforce.handover import HandoverService
from app.modules.workforce.import_file import MAX_FILE_BYTES
from app.modules.workforce.imports import ImportService
from app.modules.workforce.schemas import (
    AdminUser,
    CreateUser,
    HandoverRequest,
    HandoverResult,
    ManagerScopeItem,
    ReactivateUser,
    ReplaceManagerScopes,
    UpdateContact,
    UpdateUser,
    UserImportItem,
    UserQuery,
)
from app.modules.workforce.service import WorkforceService
from app.modules.workforce.views import AccountViews

router = APIRouter()
_API = "/api/v1"


def _workforce(request: Request) -> WorkforceService:
    service: WorkforceService = request.app.state.workforce
    return service


def _views(request: Request) -> AccountViews:
    views: AccountViews = request.app.state.profile_loader
    return views


def _handovers(request: Request) -> HandoverService:
    service: HandoverService = request.app.state.handovers
    return service


def _imports(request: Request) -> ImportService:
    service: ImportService = request.app.state.imports
    return service


Admin = Annotated[Principal, Depends(require(Role.ADMIN))]
Employee = Annotated[Principal, Depends(require(Role.EMPLOYEE))]
Psychologist = Annotated[Principal, Depends(require(Role.PSYCHOLOGIST))]
CurrentUser = Annotated[Principal, Depends(require())]
Workforce = Annotated[WorkforceService, Depends(_workforce)]
Imports = Annotated[ImportService, Depends(_imports)]


# ---- tài khoản của mình ----


@router.get("/me", tags=["Auth"], operation_id="getMe", responses=error_responses(401, 403))
async def get_me(
    principal: CurrentUser, db: DbSession, views: Annotated[AccountViews, Depends(_views)]
) -> Envelope[UserProfile]:
    return Envelope(data=await views.load(db, principal.user_id))


@router.patch(
    "/me/contact",
    tags=["Employee"],
    operation_id="updateMyContact",
    responses=error_responses(400, 401, 403, 422),
)
async def update_my_contact(
    actor: Employee, db: DbSession, service: Workforce, body: UpdateContact
) -> Envelope[UserProfile]:
    return Envelope(data=await service.update_my_contact(db, actor, body))


# ---- nhân sự ----


@router.get(
    "/admin/users",
    tags=["Admin"],
    operation_id="listUsers",
    responses=error_responses(401, 403, 422),
)
async def list_users(
    _: Admin, db: DbSession, service: Workforce, query: Annotated[UserQuery, Query()]
) -> PageEnvelope[AdminUser]:
    page = await service.list_users(db, query)
    return page_envelope(page.items, page.total, query)


@router.post(
    "/admin/users",
    tags=["Admin"],
    operation_id="createUser",
    status_code=201,
    response_model=Envelope[AdminUser],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def create_user(
    actor: Admin,
    db: DbSession,
    service: Workforce,
    idempotency: IdempotencyHeader,
    body: CreateUser,
) -> Response:
    return await idempotency.create(
        db,
        actor,
        body,
        lambda: service.create_user(db, actor, body),
        location=lambda user: f"{_API}/admin/users/{user.id}",
    )


@router.get(
    "/admin/users/{id}",
    tags=["Admin"],
    operation_id="getUser",
    responses=error_responses(401, 403, 404, 422),
)
async def get_user(_: Admin, db: DbSession, service: Workforce, id: UUID) -> Envelope[AdminUser]:
    return Envelope(data=await service.get_user(db, id))


@router.patch(
    "/admin/users/{id}",
    tags=["Admin"],
    operation_id="updateUser",
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def update_user(
    actor: Admin, db: DbSession, service: Workforce, id: UUID, body: UpdateUser
) -> Envelope[AdminUser]:
    return Envelope(data=await service.update_user(db, actor, id, body))


@router.post(
    "/admin/users/{id}/deactivate",
    tags=["Admin"],
    operation_id="deactivateUser",
    responses=error_responses(401, 403, 404, 409, 422),
)
async def deactivate_user(
    actor: Admin, db: DbSession, service: Workforce, id: UUID
) -> Envelope[AdminUser]:
    return Envelope(data=await service.deactivate_user(db, actor, id))


@router.post(
    "/admin/users/{id}/reactivate",
    tags=["Admin"],
    operation_id="reactivateUser",
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def reactivate_user(
    actor: Admin, db: DbSession, service: Workforce, id: UUID, body: ReactivateUser
) -> Envelope[AdminUser]:
    return Envelope(data=await service.reactivate_user(db, actor, id, body))


@router.post(
    "/admin/users/{id}/unlock",
    tags=["Admin"],
    operation_id="unlockUser",
    responses=error_responses(401, 403, 404, 422),
)
async def unlock_user(
    actor: Admin, db: DbSession, service: Workforce, id: UUID
) -> Envelope[AdminUser]:
    return Envelope(data=await service.unlock_user(db, actor, id))


@router.post(
    "/admin/users/{id}/invitations",
    tags=["Admin"],
    operation_id="createUserInvitation",
    status_code=201,
    response_model=Envelope[Invitation],
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def invite_user(
    actor: Admin, db: DbSession, service: Workforce, idempotency: IdempotencyHeader, id: UUID
) -> Response:
    return await idempotency.create(db, actor, None, lambda: service.invite_user(db, actor, id))


@router.put(
    "/admin/users/{id}/manager-scopes",
    tags=["Admin"],
    operation_id="replaceManagerScopes",
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def replace_manager_scopes(
    actor: Admin, db: DbSession, service: Workforce, id: UUID, body: ReplaceManagerScopes
) -> Envelope[list[ManagerScopeItem]]:
    return Envelope(data=await service.replace_manager_scopes(db, actor, id, body))


@router.post(
    "/psychologist/employees/{id}/invitations",
    tags=["Psychologist"],
    operation_id="createEmployeeInvitation",
    status_code=201,
    response_model=Envelope[Invitation],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def invite_own_employee(
    actor: Psychologist,
    db: DbSession,
    service: Workforce,
    idempotency: IdempotencyHeader,
    id: UUID,
) -> Response:
    return await idempotency.create(
        db, actor, None, lambda: service.invite_own_employee(db, actor, id)
    )


# ---- import & chuyển giao ----


@router.post(
    "/admin/user-imports",
    tags=["Admin"],
    operation_id="createUserImport",
    status_code=201,
    response_model=Envelope[UserImportItem],
    responses=error_responses(400, 401, 403, 409, 413, 415, 422),
)
async def upload_import(
    actor: Admin,
    db: DbSession,
    service: Imports,
    idempotency: IdempotencyHeader,
    file: Annotated[UploadFile, File()],
) -> Response:
    content = await file.read(MAX_FILE_BYTES + 1)
    name = file.filename or ""
    return await idempotency.create(
        db,
        actor,
        name.encode() + b"\0" + content,
        lambda: service.upload(db, actor, name, content),
        location=lambda item: f"{_API}/admin/user-imports/{item.id}",
    )


@router.get(
    "/admin/user-imports/{id}",
    tags=["Admin"],
    operation_id="getUserImport",
    responses=error_responses(401, 403, 404, 422),
)
async def get_import(
    _: Admin, db: DbSession, service: Imports, id: UUID
) -> Envelope[UserImportItem]:
    return Envelope(data=await service.get(db, id))


@router.post(
    "/admin/user-imports/{id}/commit",
    tags=["Admin"],
    operation_id="commitUserImport",
    responses=error_responses(401, 403, 404, 409, 422),
)
async def commit_import(
    actor: Admin, db: DbSession, service: Imports, id: UUID
) -> Envelope[UserImportItem]:
    return Envelope(data=await service.commit(db, actor, id))


@router.post(
    "/admin/handovers",
    tags=["Admin"],
    operation_id="createHandover",
    status_code=201,
    response_model=Envelope[HandoverResult],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def create_handover(
    actor: Admin,
    db: DbSession,
    service: Annotated[HandoverService, Depends(_handovers)],
    idempotency: IdempotencyHeader,
    body: HandoverRequest,
) -> Response:
    return await idempotency.create(db, actor, body, lambda: service.hand_over(db, actor, body))
