from collections.abc import Collection, Mapping
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any, Protocol
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import unit_of_work
from app.core.pagination import Page
from app.modules.audit import repository
from app.modules.audit.actions import AuditAction, AuditCategory
from app.modules.audit.models import AuditLog
from app.modules.audit.schemas import ActorRef, AuditLogItem, AuditLogQuery

# Quản trị chỉ thấy hai nhóm này. Nhóm CLINICAL bị loại ở truy vấn, nên cả tổng số cũng không lộ.
_VISIBLE_TO_ADMIN = (AuditCategory.SECURITY, AuditCategory.ADMINISTRATION)


class ActorDirectory(Protocol):
    """Tra tên người thực hiện. Module `identity` cung cấp, vì `audit` nằm ở tầng thấp hơn."""

    async def names(self, db: AsyncSession, ids: Collection[UUID]) -> Mapping[UUID, str]: ...


def record(
    db: AsyncSession,
    action: AuditAction,
    *,
    actor_id: UUID | None,
    case_id: UUID | None = None,
    metadata: Mapping[str, Any] | None = None,
) -> None:
    metadata = dict(metadata or {})
    unexpected = metadata.keys() - action.allowed_keys
    if unexpected:
        raise ValueError(f"{action.name}: khóa metadata không được phép: {sorted(unexpected)}")
    if case_id is not None and action.category is not AuditCategory.CLINICAL:
        raise ValueError(f"{action.name}: sự kiện gắn với hồ sơ phải thuộc nhóm CLINICAL")
    if case_id is None and action.category is AuditCategory.CLINICAL:
        raise ValueError(f"{action.name}: sự kiện nhóm CLINICAL phải gắn với một hồ sơ")
    entry = AuditLog(
        category=action.category,
        action_code=action.name,
        actor_id=actor_id,
        case_id=case_id,
        details=metadata,
    )
    repository.add(db, entry)


@dataclass(frozen=True, slots=True)
class CaseEvent:
    """Một dòng nhật ký hồ sơ: chỉ việc gì, ai làm, lúc nào."""

    action: str
    actor_id: UUID | None
    at: datetime


# Đủ cho một hồ sơ kéo dài nhiều tháng; dòng cũ hơn vẫn nằm trong nhật ký.
CASE_EVENT_LIMIT = 200


async def case_events(db: AsyncSession, case_id: UUID) -> list[CaseEvent]:
    """Người gọi đã kiểm quyền trên hồ sơ. Mới nhất trước."""
    rows = await repository.of_case(db, case_id, CASE_EVENT_LIMIT)
    return [CaseEvent(row.action_code, row.actor_id, row.created_at) for row in rows]


async def search(
    db: AsyncSession, query: AuditLogQuery, actors: ActorDirectory
) -> Page[AuditLogItem]:
    categories = [query.category] if query.category else [c.value for c in _VISIBLE_TO_ADMIN]
    page = await repository.search(
        db,
        query,
        sort=query.sort,
        categories=list(categories),
        action_code=query.action_code,
        actor_id=query.actor_id,
        since=query.since,
        until=query.until,
    )
    names = await actors.names(db, {row.actor_id for row in page.items if row.actor_id})
    items = [
        AuditLogItem(
            id=row.id,
            category=row.category,
            action_code=row.action_code,
            actor=_actor(row.actor_id, names),
            metadata=row.details,
            created_at=row.created_at,
        )
        for row in page.items
    ]
    return Page(items, page.total)


def _actor(actor_id: UUID | None, names: Mapping[UUID, str]) -> ActorRef | None:
    if actor_id is None or actor_id not in names:
        return None
    return ActorRef(id=actor_id, full_name=names[actor_id])


# Tạo sẵn phân vùng cho ngần này tháng tới. Thiếu phân vùng thì mọi thao tác có ghi nhật ký sẽ lỗi,
# nên giữ khoảng dư lớn để tác vụ định kỳ hỏng vài tuần cũng không sao.
PARTITION_MONTHS_AHEAD = 12


async def maintain_partitions(db: AsyncSession, today: date) -> int:
    """Chạy bằng role `ww_retention`. Trả số phân vùng quá hạn đã xóa."""
    async with unit_of_work(db):
        for offset in range(PARTITION_MONTHS_AHEAD + 1):
            months = today.year * 12 + today.month - 1 + offset
            await repository.create_partition(db, date(months // 12, months % 12 + 1, 1))
        return await repository.drop_expired_partitions(db)
