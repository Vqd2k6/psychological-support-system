"""Kiểu dùng chung cho DTO: camelCase ở ngoài, snake_case trong code."""

from datetime import UTC, datetime
from typing import Annotated, Any, Self

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    model_validator,
)
from pydantic.alias_generators import to_camel
from pydantic_core import PydanticCustomError


def invalid(message: str) -> PydanticCustomError:
    """Lỗi validate có câu thông báo tiếng Việt riêng."""
    return PydanticCustomError("app_value", message)


class RequestModel(BaseModel):
    """Body gửi lên. Trường lạ bị từ chối."""

    model_config = ConfigDict(alias_generator=to_camel, extra="forbid", frozen=True)


class PatchModel(RequestModel):
    """Body của PATCH: trường vắng mặt giữ nguyên, null là xóa, và phải có ít nhất một trường."""

    @model_validator(mode="after")
    def _at_least_one(self) -> Self:
        if not self.model_fields_set:
            raise invalid("Cần gửi ít nhất một trường để cập nhật.")
        return self

    def changes(self) -> dict[str, Any]:
        return {name: getattr(self, name) for name in self.model_fields_set}


class ResponseModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
        frozen=True,
    )


class Envelope[T](BaseModel):
    data: T


class PageMeta(ResponseModel):
    page: int = Field(ge=1)
    limit: int = Field(ge=1, le=100)
    total: int = Field(ge=0)


class PageEnvelope[T](BaseModel):
    data: list[T]
    meta: PageMeta


class MessageData(ResponseModel):
    message: str


def _strip(value: object) -> object:
    return value.strip() if isinstance(value, str) else value


def _blank_to_none(value: object) -> object:
    value = _strip(value)
    return None if value == "" else value


def _no_control_characters(value: str) -> str:
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in value):
        raise invalid("Nội dung chứa ký tự không hợp lệ.")
    return value


def _to_utc(value: datetime) -> str:
    return value.astimezone(UTC).isoformat().replace("+00:00", "Z")


CleanText = Annotated[str, BeforeValidator(_strip), AfterValidator(_no_control_characters)]
Email = Annotated[
    EmailStr,
    BeforeValidator(_strip),
    AfterValidator(str.lower),
    Field(max_length=255),
]
OptionalEmail = Annotated[Email | None, BeforeValidator(_blank_to_none)]
OptionalPhone = Annotated[
    Annotated[CleanText, Field(max_length=30, pattern=r"^\+?[0-9][0-9 .()-]+$")] | None,
    BeforeValidator(_blank_to_none),
]
UtcDatetime = Annotated[AwareDatetime, PlainSerializer(_to_utc, return_type=str, when_used="json")]
