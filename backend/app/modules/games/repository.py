from datetime import date
from uuid import UUID, uuid4

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.core.pagination import Page, PageQuery, fetch_page
from app.modules.games.models import FortuneQuote, RelaxCertificate


async def add_missing_quotes(db: AsyncSession, rows: list[dict[str, object]]) -> None:
    await db.execute(insert(FortuneQuote).values(rows).on_conflict_do_nothing())


async def list_certificates(
    db: AsyncSession, user_id: UUID, page: PageQuery
) -> Page[RelaxCertificate]:
    query = (
        select(RelaxCertificate)
        .where(RelaxCertificate.user_id == user_id)
        .order_by(RelaxCertificate.created_at.desc(), RelaxCertificate.id)
    )
    return await fetch_page(db, query, page)


async def add_certificate(
    db: AsyncSession, user_id: UUID, activity: str, day: date
) -> RelaxCertificate | None:
    """`None` khi bài này trong ngày đã có chứng chỉ, kể cả do một request đến cùng lúc."""
    statement = (
        insert(RelaxCertificate)
        .values(id=uuid4(), user_id=user_id, activity_type=activity, completed_date=day)
        .on_conflict_do_nothing()
        .returning(RelaxCertificate)
    )
    certificate: RelaxCertificate | None = await db.scalar(statement)
    return certificate


async def get_certificate(
    db: AsyncSession, user_id: UUID, activity: str, day: date
) -> RelaxCertificate | None:
    query = select(RelaxCertificate).where(
        RelaxCertificate.user_id == user_id,
        RelaxCertificate.activity_type == activity,
        RelaxCertificate.completed_date == day,
    )
    return await fetch_one(db, query)


async def delete_certificates(db: AsyncSession, user_id: UUID) -> None:
    await db.execute(delete(RelaxCertificate).where(RelaxCertificate.user_id == user_id))
