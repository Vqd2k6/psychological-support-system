"""Phần hồ sơ tâm lý mà M1 cần: đóng băng khi nghỉ việc và chuyển người phụ trách.

Không hàm nào ở đây trả nội dung hồ sơ hay số hồ sơ, vì người gọi là code quản trị. Mọi dấu vết nằm
trong nhật ký nhóm CLINICAL, nhóm mà Quản trị không xem được.
"""

from collections.abc import Collection
from datetime import datetime
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.audit.public import AuditAction, record
from app.modules.cases import repository


async def freeze_for_offboarding(
    db: AsyncSession, employee_id: UUID, *, now: datetime, retention_months: int, actor_id: UUID
) -> None:
    for case_id, purge_at in await repository.freeze(db, employee_id, now, retention_months):
        record(
            db,
            AuditAction.CASE_FROZEN,
            actor_id=actor_id,
            case_id=case_id,
            metadata={"purgeScheduledAt": purge_at.isoformat()},
        )


async def hand_over(
    db: AsyncSession,
    *,
    employee_ids: Collection[UUID],
    from_id: UUID,
    to_id: UUID,
    include_orphans: bool,
    actor_id: UUID,
) -> None:
    moved = await repository.reassign_of_employees(db, employee_ids, to_id) if employee_ids else []
    if include_orphans:
        moved += await repository.reassign_all_from(db, from_id, to_id)
    for case_id, old_id in moved:
        record(
            db,
            AuditAction.CASE_HANDED_OVER,
            actor_id=actor_id,
            case_id=case_id,
            metadata={"fromPsychologistId": str(old_id), "toPsychologistId": str(to_id)},
        )


async def is_responsible(db: AsyncSession, psychologist_id: UUID) -> bool:
    return await repository.has_cases(db, psychologist_id)
