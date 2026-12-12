from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import AwareDatetime, Field

from app.core.pagination import PageQuery, sort_field
from app.core.schemas import ResponseModel, UtcDatetime


class ActorRef(ResponseModel):
    id: UUID
    full_name: str


class AuditLogItem(ResponseModel):
    id: UUID
    category: Literal["SECURITY", "ADMINISTRATION"]
    action_code: str
    actor: ActorRef | None
    metadata: dict[str, Any]
    created_at: UtcDatetime


class AuditLogQuery(PageQuery):
    sort: Annotated[str, sort_field("createdAt")] = "-createdAt"
    category: Literal["SECURITY", "ADMINISTRATION"] | None = None
    action_code: str | None = Field(None, max_length=80)
    actor_id: UUID | None = None
    since: AwareDatetime | None = Field(None, alias="from")
    until: AwareDatetime | None = Field(None, alias="to")
