from enum import StrEnum
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from app.core.pagination import PageQuery, SearchText, sort_field
from app.core.schemas import CleanText, PatchModel, RequestModel, ResponseModel, UtcDatetime
from app.modules.safety.filter import Channel

Term = Annotated[CleanText, Field(min_length=1, max_length=150)]
Channels = Annotated[list[Channel], Field(min_length=1)]


class BannedKeywordOut(ResponseModel):
    id: UUID
    group_number: int
    term: str
    match_undiacritized: bool
    channels: list[Channel]
    is_active: bool


class CreateBannedKeyword(RequestModel):
    group_number: Annotated[int, Field(ge=1, le=5)]
    term: Term
    # Vắng mặt thì dùng mặc định theo nhóm (kiểm bằng `model_fields_set`).
    match_undiacritized: bool = False
    channels: Channels = Field(default_factory=list)


class UpdateBannedKeyword(PatchModel):
    term: Term = ""
    match_undiacritized: bool = False
    channels: Channels = Field(default_factory=list)
    is_active: bool = True
    confirmed: bool = False


class BannedKeywordQuery(PageQuery):
    sort: Annotated[str, sort_field("groupNumber", "term")] = "groupNumber,term"
    group_number: Annotated[int, Field(ge=1, le=5)] | None = None
    is_active: bool | None = None
    q: SearchText = None


# ---- Ca SOS ----


class SosState(StrEnum):
    PENDING_AI_CONFIRM = "PENDING_AI_CONFIRM"
    SENT_PRIMARY = "SENT_PRIMARY"
    PRIMARY_ESCALATED = "PRIMARY_ESCALATED"
    ADMIN_NOTIFIED = "ADMIN_NOTIFIED"
    ACCEPTED = "ACCEPTED"
    ACKNOWLEDGED = "ACKNOWLEDGED"


class SosOutcome(StrEnum):
    CONFIRMED_RISK = "CONFIRMED_RISK"
    FALSE_POSITIVE = "FALSE_POSITIVE"


class SosSummary(ResponseModel):
    id: UUID
    state: SosState
    source: Literal["CHAT", "ASSESSMENT"]
    my_role: Literal["PRIMARY", "BACKUP"]
    employee_name: str
    ai_risk_level: Literal["HIGH_RISK", "UNCERTAIN", "TIMEOUT_FALLBACK"] | None
    review_outcome: SosOutcome | None
    sent_at: UtcDatetime
    escalated_at: UtcDatetime | None
    accepted_at: UtcDatetime | None
    accepted_by_me: bool
    acknowledged_at: UtcDatetime | None


class SosContact(ResponseModel):
    email: str
    phone_number: str | None
    personal_email: str | None


class SosChatMessage(ResponseModel):
    id: UUID
    sender: Literal["EMPLOYEE", "AI"]
    content: str
    triggered_sos: bool
    created_at: UtcDatetime


class SosOpenAnswerOut(ResponseModel):
    position: Literal[1, 2, 3]
    answer: str
    triggered_sos: bool


class SosDetail(SosSummary):
    contact: SosContact
    case_id: UUID | None
    messages: list[SosChatMessage]
    question_set: int | None
    open_answers: list[SosOpenAnswerOut]
    ai_signal_summary: str | None


class SosOutcomeRequest(RequestModel):
    outcome: SosOutcome


class SosListStatus(StrEnum):
    OPEN = "OPEN"
    ACKNOWLEDGED = "ACKNOWLEDGED"


class SosQuery(PageQuery):
    status: SosListStatus = SosListStatus.OPEN


class PsychologistName(ResponseModel):
    full_name: str


class AdminSosEscalation(ResponseModel):
    """Không có id ca, id nhân viên hay nội dung (docs/10 mục 4.1)."""

    state: Literal["ADMIN_NOTIFIED"]
    waiting_working_minutes: int
    notified_at: UtcDatetime
    primary_psychologist: PsychologistName
    backup_psychologist: PsychologistName


# ---- Khối SOS hiện cho nhân viên ----


class SosHotlineBrief(ResponseModel):
    label: str
    phone: str
    hours: str | None = None


class SosBlock(ResponseModel):
    """Hiện ngay khi khớp Nhóm 1, không chờ AI (FR-SOS-01)."""

    state: Literal["SOS_PENDING_CONFIRM"]
    message: str
    hotlines: list[SosHotlineBrief]
    response_notice: str
