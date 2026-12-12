from datetime import datetime
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.modules.workforce.models import UserImport


def add_import(db: AsyncSession, item: UserImport) -> None:
    db.add(item)


async def get_import(
    db: AsyncSession, import_id: UUID, *, for_update: bool = False
) -> UserImport | None:
    query = select(UserImport).where(UserImport.id == import_id)
    if for_update:
        query = query.with_for_update().execution_options(populate_existing=True)
    return await fetch_one(db, query)


async def expire_imports(db: AsyncSession, now: datetime) -> int:
    result = await db.execute(
        update(UserImport)
        .where(UserImport.status == "READY", UserImport.expires_at <= now)
        .values(status="EXPIRED", rows_encrypted=None)
    )
    return result.rowcount  # type: ignore[attr-defined, no-any-return]
