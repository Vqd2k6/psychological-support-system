from typing import Annotated, Any
from uuid import UUID

from pydantic import AfterValidator, AnyHttpUrl, Field, TypeAdapter, ValidationError

from app.core.pagination import PageQuery, sort_field
from app.core.schemas import (
    CleanText,
    PatchModel,
    RequestModel,
    ResponseModel,
    UtcDatetime,
    invalid,
)


class HotlinePublic(ResponseModel):
    label: str
    phone: str
    hours_note: str | None
    info_url: str | None


class PublicHotlines(ResponseModel):
    hotlines: list[HotlinePublic]
    working_hours_notice: str


class Hotline(HotlinePublic):
    id: UUID
    sort_order: int
    is_active: bool


_url = TypeAdapter(AnyHttpUrl)


def _web_url(value: str) -> str:
    # Chỉ nhận http/https, vì giao diện hiển thị thành liên kết bấm được.
    try:
        _url.validate_python(value)
    except ValidationError:
        raise invalid("Liên kết phải bắt đầu bằng http:// hoặc https://.") from None
    return value


Label = Annotated[CleanText, Field(min_length=1, max_length=120)]
Phone = Annotated[CleanText, Field(min_length=1, max_length=40, pattern=r"^\+?[0-9][0-9 .()-]*$")]
HoursNote = Annotated[CleanText, Field(max_length=200)] | None
InfoUrl = Annotated[CleanText, Field(max_length=255), AfterValidator(_web_url)] | None
SortOrder = Annotated[int, Field(ge=0, le=10_000)]


class CreateHotline(RequestModel):
    label: Label
    phone: Phone
    hours_note: HoursNote = None
    info_url: InfoUrl = None
    sort_order: SortOrder = 0


class UpdateHotline(PatchModel):
    label: Label = ""
    phone: Phone = ""
    hours_note: HoursNote = None
    info_url: InfoUrl = None
    sort_order: SortOrder = 0
    is_active: bool = True


class HotlineQuery(PageQuery):
    sort: Annotated[str, sort_field("sortOrder", "label")] = "sortOrder"
    is_active: bool | None = None


TopicCode = Annotated[CleanText, Field(min_length=1, max_length=40)]
PromptText = Annotated[CleanText, Field(min_length=1, max_length=300)]


class QuickPromptOut(ResponseModel):
    id: UUID
    topic_code: str
    prompt_text: str
    sort_order: int
    is_active: bool


class ChatQuickPrompt(ResponseModel):
    id: UUID
    topic_code: str
    prompt_text: str


class CreateQuickPrompt(RequestModel):
    topic_code: TopicCode
    prompt_text: PromptText
    sort_order: SortOrder = 0


class UpdateQuickPrompt(PatchModel):
    topic_code: TopicCode = ""
    prompt_text: PromptText = ""
    sort_order: SortOrder = 0
    is_active: bool = True


class QuickPromptQuery(PageQuery):
    sort: Annotated[str, sort_field("sortOrder")] = "sortOrder"
    is_active: bool | None = None


class ConfigItem(ResponseModel):
    key: str
    value: Any
    editable: bool
    updated_at: UtcDatetime


class ConfigQuery(PageQuery):
    sort: Annotated[str, sort_field("key", "updatedAt")] = "key"


class ReplaceConfig(RequestModel):
    value: Any
