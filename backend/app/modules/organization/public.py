"""Cửa duy nhất để module khác đọc phòng ban và đặt phạm vi Quản lý."""

from app.modules.organization.service import (
    OrganizationService,
    check_selection,
    clear_scopes,
    departments_by_id,
    group_ids_of,
    org_chart,
    replace_scopes,
    scopes_of,
    units_by_code,
)
from app.modules.organization.types import (
    COMPANY_CODE,
    DepartmentUnit,
    OrgChart,
    OrgUnit,
    Scope,
    ScopeSelection,
    ScopeType,
)

__all__ = [
    "COMPANY_CODE",
    "DepartmentUnit",
    "OrgChart",
    "OrgUnit",
    "OrganizationService",
    "Scope",
    "ScopeSelection",
    "ScopeType",
    "check_selection",
    "clear_scopes",
    "departments_by_id",
    "group_ids_of",
    "org_chart",
    "replace_scopes",
    "scopes_of",
    "units_by_code",
]
