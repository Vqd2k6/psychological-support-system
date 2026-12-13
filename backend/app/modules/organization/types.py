from dataclasses import dataclass
from enum import StrEnum
from uuid import UUID

COMPANY_CODE = "COMPANY"


class ScopeType(StrEnum):
    COMPANY = "COMPANY"
    GROUP = "GROUP"
    DEPARTMENT = "DEPARTMENT"


@dataclass(frozen=True, slots=True)
class OrgUnit:
    """Phòng ban hoặc Khối, chỉ gồm phần module khác cần."""

    id: UUID
    code: str
    name: str
    is_active: bool


@dataclass(frozen=True, slots=True)
class DepartmentUnit:
    unit: OrgUnit
    group_id: UUID | None


@dataclass(frozen=True, slots=True)
class OrgChart:
    groups: list[OrgUnit]
    departments: list[DepartmentUnit]


@dataclass(frozen=True, slots=True)
class Scope:
    """Một phạm vi xem Dashboard. `target` là None khi phạm vi là toàn công ty."""

    type: ScopeType
    target: OrgUnit | None


@dataclass(frozen=True, slots=True)
class ScopeSelection:
    """Phạm vi do người dùng chọn, chưa kiểm tra có tồn tại hay không."""

    type: ScopeType
    target_id: UUID | None
