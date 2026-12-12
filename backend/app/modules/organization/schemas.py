from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, Field

from app.core.pagination import PageQuery, SearchText, sort_field
from app.core.schemas import (
    CleanText,
    PatchModel,
    RequestModel,
    ResponseModel,
    UtcDatetime,
    invalid,
)
from app.modules.organization.types import COMPANY_CODE


def _not_reserved(value: str) -> str:
    if value == COMPANY_CODE:
        raise invalid("COMPANY là mã dành riêng cho phạm vi toàn công ty.")
    return value


EntityCode = Annotated[
    str, Field(pattern=r"^[A-Z0-9][A-Z0-9-]{0,39}$"), AfterValidator(_not_reserved)
]
EntityName = Annotated[CleanText, Field(min_length=1, max_length=120)]


class GroupRef(ResponseModel):
    id: UUID
    code: str
    name: str


class DepartmentItem(ResponseModel):
    id: UUID
    code: str
    name: str
    group: GroupRef | None
    is_active: bool
    active_user_count: int
    created_at: UtcDatetime
    updated_at: UtcDatetime


class DepartmentGroupItem(ResponseModel):
    id: UUID
    code: str
    name: str
    is_active: bool
    department_count: int
    created_at: UtcDatetime
    updated_at: UtcDatetime


class CreateDepartment(RequestModel):
    code: EntityCode
    name: EntityName
    group_id: UUID | None = None


class UpdateDepartment(PatchModel):
    code: EntityCode = ""
    name: EntityName = ""
    group_id: UUID | None = None
    is_active: bool = True


class CreateDepartmentGroup(RequestModel):
    code: EntityCode
    name: EntityName


class UpdateDepartmentGroup(PatchModel):
    code: EntityCode = ""
    name: EntityName = ""
    is_active: bool = True


class DepartmentQuery(PageQuery):
    q: SearchText = None
    sort: Annotated[str, sort_field("code", "name", "createdAt")] = "name"
    group_id: UUID | None = None
    is_active: bool | None = None


class DepartmentGroupQuery(PageQuery):
    q: SearchText = None
    sort: Annotated[str, sort_field("code", "name", "createdAt")] = "name"
    is_active: bool | None = None
