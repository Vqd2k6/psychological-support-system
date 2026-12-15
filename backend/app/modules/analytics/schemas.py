"""Hợp đồng API của Dashboard Quản lý. Không có chữ tự do, không định danh, không chiều theo Tâm lý
viên."""

from datetime import date
from enum import StrEnum
from typing import Annotated, Final, Literal
from uuid import UUID

from pydantic import Field
from pydantic.json_schema import SkipJsonSchema

from app.core.pagination import QueryModel
from app.core.schemas import RequestModel, ResponseModel
from app.modules.analytics.periods import PeriodType
from app.modules.analytics.suppression import Reason
from app.modules.organization.public import ScopeType

MaskedCount = Annotated[int, Field(ge=0)] | Literal["<5", "Ẩn bảo mật"]
Percent = Annotated[float, Field(ge=0, le=100)] | None
# Số liệu về hỗ trợ tâm lý: phạm vi Công ty, kỳ Tuần và Tùy chọn trả null (NFR-SEC-04).
SENSITIVE_SUMMARY: Final = (
    "submitted_chat_sessions",
    "confirmed_sos_sessions",
    "structured_assessments",
    "unique_submitters",
    "submission_rate_percent",
    "active_plans",
)


class ExportFormat(StrEnum):
    PDF = "PDF"
    CSV = "CSV"


class DashboardQuery(QueryModel):
    period_type: PeriodType
    from_: date = Field(alias="from")
    to: date
    scope_type: ScopeType
    scope_id: UUID | SkipJsonSchema[None] = None


class ExportRequest(RequestModel):
    format: ExportFormat
    period_type: PeriodType
    from_: date = Field(alias="from")
    to: date
    scope_type: ScopeType
    scope_id: UUID | SkipJsonSchema[None] = None


class UnitOption(ResponseModel):
    id: UUID
    name: str


class DepartmentOption(UnitOption):
    group_id: UUID | None


class ManagerScopeOptions(ResponseModel):
    company: bool
    groups: list[UnitOption]
    departments: list[DepartmentOption]


class DashboardCell(ResponseModel):
    code: str
    count: MaskedCount
    suppressed: bool
    reason: Reason | None


class ScopeInfo(ResponseModel):
    type: ScopeType
    id: UUID | None
    name: str
    active_employees: MaskedCount


class PeriodInfo(ResponseModel):
    type: PeriodType
    from_: date = Field(alias="from")
    to: date


class DashboardSummary(ResponseModel):
    unique_ai_employees: MaskedCount
    ai_adoption_rate_percent: Percent
    total_ai_sessions: MaskedCount
    submitted_chat_sessions: MaskedCount | None
    confirmed_sos_sessions: MaskedCount | None
    structured_assessments: MaskedCount | None
    unique_submitters: MaskedCount | None
    submission_rate_percent: Annotated[float, Field(ge=0)] | None
    active_plans: MaskedCount | None


class Wellness(ResponseModel):
    relax_completed: MaskedCount
    games_played: MaskedCount


class Comparison(ResponseModel):
    previous_from: date
    previous_to: date
    unique_ai_employees_change_percent: float | None
    total_ai_sessions_change_percent: float | None


class DashboardOverview(ResponseModel):
    scope: ScopeInfo
    period: PeriodInfo
    k_threshold: Annotated[int, Field(ge=5)]
    sensitive_restricted: bool
    summary: DashboardSummary
    issue_category_distribution: list[DashboardCell]
    severity_distribution_latest_per_case: list[DashboardCell]
    progress_distribution_latest_per_case: list[DashboardCell]
    wellness: Wellness
    comparison: Comparison | None
