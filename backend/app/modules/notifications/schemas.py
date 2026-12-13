from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from app.core.schemas import PageMeta, RequestModel, ResponseModel, UtcDatetime


class NotificationOut(ResponseModel):
    id: UUID
    neutral_title: str
    priority: str
    target_route: str | None
    is_read: bool
    created_at: UtcDatetime


class NotificationPage(ResponseModel):
    items: list[NotificationOut]
    unread_count: int


class NotificationList(ResponseModel):
    data: NotificationPage
    meta: PageMeta


class SetRead(RequestModel):
    is_read: bool


class MarkBatchRead(RequestModel):
    is_read: Literal[True]
    # Vắng mặt nghĩa là "tất cả" (kiểm bằng `model_fields_set`), khác với danh sách rỗng.
    ids: Annotated[list[UUID], Field(min_length=1, max_length=500)] = Field(default_factory=list)


class BatchResult(ResponseModel):
    updated_count: int
