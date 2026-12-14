from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.games.models import FortuneQuote


async def add_missing_quotes(db: AsyncSession, rows: list[dict[str, object]]) -> None:
    await db.execute(insert(FortuneQuote).values(rows).on_conflict_do_nothing())
