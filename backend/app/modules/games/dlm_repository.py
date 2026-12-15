"""Hạn mức tạo ảnh AI của Dear Little Me (bảng `ai_generation_quotas`)."""

from datetime import date
from uuid import UUID

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.games.models import AiGenerationQuota


async def used(db: AsyncSession, user_id: UUID, day: date) -> int:
    count = await db.scalar(
        select(AiGenerationQuota.used_count).where(
            AiGenerationQuota.user_id == user_id, AiGenerationQuota.quota_date == day
        )
    )
    return count or 0


async def reserve(db: AsyncSession, user_id: UUID, day: date, limit: int) -> int | None:
    """Giữ một lượt nếu còn; trả số lượt đã dùng sau khi giữ, hoặc `None` khi đã hết.

    Một câu lệnh duy nhất, nên hai request cùng lúc không vượt được hạn mức.
    """
    if limit <= 0:
        return None
    table = AiGenerationQuota.__table__
    statement = (
        insert(AiGenerationQuota)
        .values(user_id=user_id, quota_date=day, used_count=1)
        .on_conflict_do_update(
            index_elements=[AiGenerationQuota.user_id, AiGenerationQuota.quota_date],
            set_={"used_count": table.c.used_count + 1},
            where=table.c.used_count < limit,
        )
        .returning(AiGenerationQuota.used_count)
    )
    count: int | None = await db.scalar(statement)
    return count


async def refund(db: AsyncSession, user_id: UUID, day: date) -> None:
    """Trả lại lượt đã giữ, đúng ngày đã giữ (việc có thể chạy qua nửa đêm)."""
    await db.execute(
        update(AiGenerationQuota)
        .where(
            AiGenerationQuota.user_id == user_id,
            AiGenerationQuota.quota_date == day,
            AiGenerationQuota.used_count > 0,
        )
        .values(used_count=AiGenerationQuota.used_count - 1)
    )


async def delete_quotas(db: AsyncSession, user_id: UUID) -> None:
    await db.execute(delete(AiGenerationQuota).where(AiGenerationQuota.user_id == user_id))
