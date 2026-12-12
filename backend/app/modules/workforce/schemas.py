from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, Field

from app.core.auth import Role
from app.core.errors import ErrorDetail
from app.core.pagination import PageQuery, SearchText, sort_field
from app.core.schemas import (
    CleanText,
    Email,
    OptionalEmail,
    OptionalPhone,
    PatchModel,
    RequestModel,
    ResponseModel,
    UtcDatetime,
    invalid,
)
from app.modules.identity.public import DepartmentRef, PersonRef, UserStatus
from app.modules.organization.public import ScopeSelection, ScopeType

FullName = Annotated[CleanText, Field(min_length=1, max_length=150)]


class ManagerScopeItem(ResponseModel):
    scope_type: ScopeType
    target: DepartmentRef | None


class AdminUser(ResponseModel):
    id: UUID
    email: str
    full_name: str
    role: Role
    status: UserStatus
    phone_number: str | None
    personal_email: str | None
    department: DepartmentRef | None
    primary_psychologist: PersonRef | None
    backup_psychologist: PersonRef | None
    manager_scopes: list[ManagerScopeItem]
    is_absent: bool
    locked_until: UtcDatetime | None
    invite_expires_at: UtcDatetime | None
    deactivated_at: UtcDatetime | None
    created_at: UtcDatetime
    updated_at: UtcDatetime


class CompanyScope(RequestModel):
    scope_type: Literal["COMPANY"]

    def selection(self) -> ScopeSelection:
        return ScopeSelection(ScopeType.COMPANY, None)


class GroupScope(RequestModel):
    scope_type: Literal["GROUP"]
    group_id: UUID

    def selection(self) -> ScopeSelection:
        return ScopeSelection(ScopeType.GROUP, self.group_id)


class DepartmentScope(RequestModel):
    scope_type: Literal["DEPARTMENT"]
    department_id: UUID

    def selection(self) -> ScopeSelection:
        return ScopeSelection(ScopeType.DEPARTMENT, self.department_id)


# discriminator dùng tên trường trong JSON.
ScopeInput = Annotated[
    CompanyScope | GroupScope | DepartmentScope, Field(discriminator="scope_type")
]


class CreateUser(RequestModel):
    full_name: FullName
    email: Email
    role: Role
    phone_number: OptionalPhone = None
    personal_email: OptionalEmail = None
    department_id: UUID | None = None
    primary_psychologist_id: UUID | None = None
    backup_psychologist_id: UUID | None = None
    manager_scopes: Annotated[list[ScopeInput], Field(max_length=100)] = Field(default_factory=list)


class UpdateUser(PatchModel):
    full_name: FullName = ""
    phone_number: OptionalPhone = None
    personal_email: OptionalEmail = None
    department_id: UUID | None = None
    role: Role = Role.EMPLOYEE
    primary_psychologist_id: UUID | None = None
    backup_psychologist_id: UUID | None = None
    manager_scopes: Annotated[list[ScopeInput], Field(min_length=1, max_length=100)] = Field(
        default_factory=list
    )
    is_absent: bool = False


class ReactivateUser(RequestModel):
    department_id: UUID | None = None
    primary_psychologist_id: UUID | None = None
    backup_psychologist_id: UUID | None = None
    manager_scopes: Annotated[list[ScopeInput], Field(max_length=100)] = Field(default_factory=list)


class ReplaceManagerScopes(RequestModel):
    scopes: Annotated[list[ScopeInput], Field(min_length=1, max_length=100)]


class UpdateContact(PatchModel):
    phone_number: OptionalPhone = None
    personal_email: OptionalEmail = None


class UserQuery(PageQuery):
    q: SearchText = None
    sort: Annotated[str, sort_field("fullName", "email", "createdAt")] = "fullName"
    role: Role | None = None
    status: UserStatus | None = None
    department_id: UUID | None = None
    psychologist_id: UUID | None = None


def _unique(value: list[UUID]) -> list[UUID]:
    if len(set(value)) != len(value):
        raise invalid("Danh sách nhân viên bị trùng.")
    return value


class HandoverRequest(RequestModel):
    from_psychologist_id: UUID
    to_psychologist_id: UUID
    assignment: Literal["PRIMARY", "BACKUP", "BOTH"]
    # Vắng mặt: chuyển toàn bộ. null và danh sách rỗng bị từ chối, để không ai chuyển nhầm tất cả.
    employee_ids: Annotated[
        list[UUID], Field(min_length=1, max_length=500), AfterValidator(_unique)
    ] = Field(default_factory=list)
    fallback_psychologist_id: UUID | None = None


class HandoverResult(ResponseModel):
    employee_count: int
    primary_count: int
    backup_count: int


class UserImportItem(ResponseModel):
    id: UUID
    status: Literal["INVALID", "READY", "COMMITTED", "EXPIRED"]
    file_name: str
    total_rows: int
    valid_rows: int
    errors: list[ErrorDetail]
    expires_at: UtcDatetime
    committed_at: UtcDatetime | None
