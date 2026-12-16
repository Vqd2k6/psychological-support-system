"""Hợp đồng API của cổng Tâm lý viên và phần tiến trình của nhân viên."""

from datetime import date
from enum import StrEnum
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, AwareDatetime, BeforeValidator, Field
from pydantic.json_schema import SkipJsonSchema

from app.core.pagination import PageQuery, QueryModel, SearchText
from app.core.schemas import RequestModel, ResponseModel, UtcDatetime, invalid
from app.modules.analytics.public import IssueCategory, ProgressStatus, SeverityLevel
from app.modules.cases.clinical import CaseStatus
from app.modules.identity.public import PersonRef, UserStatus
from app.modules.safety.public import (
    SosChatMessage,
    SosOpenAnswerOut,
    SosOutcome,
    SosState,
    SosSummary,
)


class PlanReviewState(StrEnum):
    OVERDUE = "OVERDUE"
    DUE_TODAY = "DUE_TODAY"
    ON_TRACK = "ON_TRACK"


class EvaluationSource(StrEnum):
    CHAT = "CHAT"
    ASSESSMENT = "ASSESSMENT"
    MEETING = "MEETING"
    CHECKIN = "CHECKIN"


class SubmissionKind(StrEnum):
    CHAT = "CHAT"
    ASSESSMENT = "ASSESSMENT"


class CaseTab(StrEnum):
    ACTIVE = "ACTIVE"
    PLANS = "PLANS"
    ARCHIVED = "ARCHIVED"
    FROZEN = "FROZEN"


# ---- yêu cầu ----


def _strip(value: object) -> object:
    return value.strip() if isinstance(value, str) else value


def _unique[T](values: list[T]) -> list[T]:
    if len(set(values)) != len(values):
        raise invalid("Không chọn trùng một mục.")
    return values


# Cho phép xuống dòng, nên không dùng `CleanText`.
LongText = Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=2000)]


class CaseQuery(PageQuery):
    tab: CaseTab = CaseTab.ACTIVE
    q: SearchText = None


class SubmissionStatus(StrEnum):
    PENDING = "PENDING"
    READ = "READ"


class SubmissionQuery(PageQuery):
    status: SubmissionStatus | SkipJsonSchema[None] = None


class ErasureStatus(StrEnum):
    RECEIVED = "RECEIVED"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    PARTIALLY_RETAINED = "PARTIALLY_RETAINED"


class ErasureQuery(PageQuery):
    status: ErasureStatus | SkipJsonSchema[None] = None


class ErasureRequestCreate(RequestModel):
    user_id: UUID
    assigned_psychologist_id: UUID


class ErasureRequestReassign(RequestModel):
    assigned_psychologist_id: UUID


class AdviceRequest(RequestModel):
    content: Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=3000)]


class EvaluationRequest(RequestModel):
    issue_category_codes: Annotated[
        list[IssueCategory], Field(min_length=1, max_length=9), AfterValidator(_unique)
    ]
    severity_level: SeverityLevel
    progress_status: ProgressStatus
    sources: Annotated[list[EvaluationSource], Field(max_length=4), AfterValidator(_unique)] = (
        Field(default_factory=list)
    )


class AppointmentRequest(RequestModel):
    scheduled_at: AwareDatetime
    details: LongText


class PlanRequest(RequestModel):
    goal: LongText
    employee_actions: LongText
    specialist_support: LongText
    review_date: date


class NotesRequest(RequestModel):
    # Chuỗi rỗng là xóa trắng ghi chú.
    content: Annotated[str, BeforeValidator(_strip), Field(max_length=10000)]


class InviteAssessmentRequest(RequestModel):
    reason_for_contact: Annotated[str, BeforeValidator(_strip), Field(max_length=500)] = ""


class CheckinRequest(RequestModel):
    progress_note: LongText
    barriers_note: Annotated[str, BeforeValidator(_strip), Field(max_length=2000)] = ""


# ---- phản hồi ----


class CaseEmployee(ResponseModel):
    id: UUID
    full_name: str
    department_name: str | None


class CasePlanBrief(ResponseModel):
    review_date: date
    review_state: PlanReviewState
    checkin_count: int
    last_checkin_at: UtcDatetime | None


class CaseSummary(ResponseModel):
    id: UUID
    case_code: str
    status: CaseStatus
    employee: CaseEmployee | None
    pending_submissions: int
    has_open_sos: bool
    plan: CasePlanBrief | None
    created_at: UtcDatetime
    last_activity_at: UtcDatetime


class SubmissionSos(ResponseModel):
    escalation_id: UUID
    state: SosState
    outcome: SosOutcome | None


class SubmissionSummary(ResponseModel):
    id: UUID
    kind: SubmissionKind
    title: str | None
    submitted_at: UtcDatetime
    reviewed_at: UtcDatetime | None
    sos: SubmissionSos | None


class PsychologistSubmissionItem(SubmissionSummary):
    """Một dòng của tab "Báo cáo & Phiên chat": không có nội dung bài."""

    case_id: UUID
    case_code: str
    employee: CaseEmployee | None


class SubmissionDetail(SubmissionSummary):
    messages: list[SosChatMessage]
    ai_signal_summary: str | None
    question_set: int | None
    open_answers: list[SosOpenAnswerOut]
    quiz_choices: list[int] | None
    not_ready_count: int | None


class SubmissionRead(ResponseModel):
    id: UUID
    reviewed_at: UtcDatetime
    case_status: CaseStatus


class Advice(ResponseModel):
    id: UUID
    content: str
    created_at: UtcDatetime


class Evaluation(ResponseModel):
    id: UUID
    issue_category_codes: list[IssueCategory]
    severity_level: SeverityLevel
    progress_status: ProgressStatus
    sources: list[EvaluationSource]
    evaluated_at: UtcDatetime


class Appointment(ResponseModel):
    id: UUID
    scheduled_at: UtcDatetime
    details: str
    updated_at: UtcDatetime


class Plan(ResponseModel):
    id: UUID
    goal: str
    employee_actions: str
    specialist_support: str
    review_date: date
    review_state: PlanReviewState
    created_at: UtcDatetime
    updated_at: UtcDatetime


class Checkin(ResponseModel):
    id: UUID
    progress_note: str
    barriers_note: str | None
    created_at: UtcDatetime


class PrivateNotes(ResponseModel):
    private_notes: str | None
    updated_at: UtcDatetime


class CaseArchived(ResponseModel):
    id: UUID
    status: Literal["ARCHIVED"]
    archived_at: UtcDatetime


class CaseTimelineEvent(ResponseModel):
    action: str
    actor_role: Literal["EMPLOYEE", "PSYCHOLOGIST", "ADMIN", "SYSTEM"] | None
    at: UtcDatetime


class PreviousCase(ResponseModel):
    id: UUID
    case_code: str
    status: CaseStatus
    created_at: UtcDatetime
    archived_at: UtcDatetime | None


class CaseInfo(ResponseModel):
    id: UUID
    case_code: str
    status: CaseStatus
    read_only: bool
    reason_for_contact: str | None
    created_at: UtcDatetime
    archived_at: UtcDatetime | None
    purge_scheduled_at: UtcDatetime | None


class CaseContact(ResponseModel):
    id: UUID
    full_name: str
    department_name: str | None
    status: UserStatus
    email: str
    phone_number: str | None
    personal_email: str | None


class CaseDetail(ResponseModel):
    case: CaseInfo
    employee: CaseContact | None
    submissions: list[SubmissionSummary]
    advice: list[Advice]
    evaluations: list[Evaluation]
    appointment: Appointment | None
    plan: Plan | None
    checkins: list[Checkin]
    private_notes: str | None
    timeline: list[CaseTimelineEvent]
    previous_cases: list[PreviousCase]


class AssessmentInvitation(ResponseModel):
    case_id: UUID
    invited_at: UtcDatetime


class DashboardKpis(ResponseModel):
    pending_submissions: int
    pending_sos: int
    active_plans: int
    plans_due: int
    archived_cases: int


class PsychologistDashboard(ResponseModel):
    kpis: DashboardKpis
    sos_banner: list[SosSummary]
    routed_sos: list[SosSummary]


# ---- phía nhân viên: không có ghi chú chuyên môn, phiếu đánh giá hay thông tin SOS ----


class ProgressSubmission(ResponseModel):
    id: UUID
    kind: SubmissionKind
    title: str | None
    submitted_at: UtcDatetime
    reviewed: bool


class ProgressPlan(ResponseModel):
    id: UUID
    goal: str
    employee_actions: str
    specialist_support: str
    review_date: date
    updated_at: UtcDatetime


class CaseProgress(ResponseModel):
    case_id: UUID
    case_code: str
    status: CaseStatus
    read_only: bool
    psychologist_name: str
    submissions: list[ProgressSubmission]
    advice: list[Advice]
    appointment: Appointment | None
    plan: ProgressPlan | None
    checkins: list[Checkin]
    can_checkin: bool


class ProgressCase(ResponseModel):
    case_id: UUID
    case_code: str
    status: CaseStatus
    created_at: UtcDatetime
    archived_at: UtcDatetime | None


class EmployeeProgress(ResponseModel):
    current: CaseProgress | None
    previous: list[ProgressCase]


class ProgressQuery(QueryModel):
    case_id: UUID | None = None


# ---- yêu cầu xóa sớm ----


class AdminErasureRequest(ResponseModel):
    """Không cho biết người đó có hồ sơ tâm lý hay ca SOS hay không (FR-ADM-02)."""

    id: UUID
    user: PersonRef
    assigned_psychologist: PersonRef | None
    status: ErasureStatus
    requested_at: UtcDatetime
    due_at: UtcDatetime
    completed_at: UtcDatetime | None
    overdue: bool


class PsychologistErasureRequest(ResponseModel):
    id: UUID
    employee: PersonRef
    status: ErasureStatus
    requested_at: UtcDatetime
    due_at: UtcDatetime
    completed_at: UtcDatetime | None
    overdue: bool
    has_sos_records: bool
