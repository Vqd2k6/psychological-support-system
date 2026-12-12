from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response

from app.core.auth import Principal, Role, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.idempotency import IdempotencyHeader
from app.core.pagination import page_envelope
from app.core.schemas import Envelope, PageEnvelope
from app.modules.organization.schemas import (
    CreateDepartment,
    CreateDepartmentGroup,
    DepartmentGroupItem,
    DepartmentGroupQuery,
    DepartmentItem,
    DepartmentQuery,
    UpdateDepartment,
    UpdateDepartmentGroup,
)
from app.modules.organization.service import OrganizationService

router = APIRouter(prefix="/admin", tags=["Admin"])


def _service(request: Request) -> OrganizationService:
    service: OrganizationService = request.app.state.organization
    return service


Admin = Annotated[Principal, Depends(require(Role.ADMIN))]
Organization = Annotated[OrganizationService, Depends(_service)]


@router.get(
    "/departments", operation_id="listDepartments", responses=error_responses(401, 403, 422)
)
async def list_departments(
    _: Admin, db: DbSession, service: Organization, query: Annotated[DepartmentQuery, Query()]
) -> PageEnvelope[DepartmentItem]:
    page = await service.list_departments(db, query)
    return page_envelope(page.items, page.total, query)


@router.post(
    "/departments",
    operation_id="createDepartment",
    status_code=201,
    response_model=Envelope[DepartmentItem],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def create_department(
    actor: Admin,
    db: DbSession,
    service: Organization,
    idempotency: IdempotencyHeader,
    body: CreateDepartment,
) -> Response:
    return await idempotency.create(
        db, actor, body, lambda: service.create_department(db, actor, body)
    )


@router.patch(
    "/departments/{id}",
    operation_id="updateDepartment",
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def update_department(
    actor: Admin, db: DbSession, service: Organization, id: UUID, body: UpdateDepartment
) -> Envelope[DepartmentItem]:
    return Envelope(data=await service.update_department(db, actor, id, body))


@router.get(
    "/department-groups",
    operation_id="listDepartmentGroups",
    responses=error_responses(401, 403, 422),
)
async def list_groups(
    _: Admin,
    db: DbSession,
    service: Organization,
    query: Annotated[DepartmentGroupQuery, Query()],
) -> PageEnvelope[DepartmentGroupItem]:
    page = await service.list_groups(db, query)
    return page_envelope(page.items, page.total, query)


@router.post(
    "/department-groups",
    operation_id="createDepartmentGroup",
    status_code=201,
    response_model=Envelope[DepartmentGroupItem],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def create_group(
    actor: Admin,
    db: DbSession,
    service: Organization,
    idempotency: IdempotencyHeader,
    body: CreateDepartmentGroup,
) -> Response:
    return await idempotency.create(db, actor, body, lambda: service.create_group(db, actor, body))


@router.patch(
    "/department-groups/{id}",
    operation_id="updateDepartmentGroup",
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def update_group(
    actor: Admin, db: DbSession, service: Organization, id: UUID, body: UpdateDepartmentGroup
) -> Envelope[DepartmentGroupItem]:
    return Envelope(data=await service.update_group(db, actor, id, body))
