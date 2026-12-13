from typing import Annotated, Literal
from uuid import UUID

from pydantic import BeforeValidator, Field

from app.core.pagination import PageQuery
from app.core.schemas import CleanText, RequestModel, ResponseModel, UtcDatetime

ChatVisibility = Literal["PRIVATE", "SUBMITTED", "SOS_PENDING_CONFIRM", "SOS_ESCALATED"]
Sender = Literal["EMPLOYEE", "AI"]


class ChatSessionOut(ResponseModel):
    id: UUID
    title: str
    visibility: ChatVisibility
    message_count: int
    submitted_at: UtcDatetime | None
    created_at: UtcDatetime
    updated_at: UtcDatetime


class ChatMessageOut(ResponseModel):
    id: UUID
    sender: Sender
    content: str
    triggered_sos: bool
    created_at: UtcDatetime


class ChatSessionDetail(ChatSessionOut):
    is_replying: bool
    max_turns: int
    messages: list[ChatMessageOut]


class ChatSessionQuery(PageQuery):
    visibility: ChatVisibility | None = None


def _strip(value: object) -> object:
    return value.strip() if isinstance(value, str) else value


class SendChatMessage(RequestModel):
    # Cho phép xuống dòng, nên không dùng `CleanText`.
    content: Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=2000)]


class RenameChatSession(RequestModel):
    title: Annotated[CleanText, Field(min_length=1, max_length=200)]


class SubmitChatSession(RequestModel):
    consent_confirmed: Literal[True]
