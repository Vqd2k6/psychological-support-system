from uuid import NAMESPACE_URL, uuid5

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import unit_of_work
from app.modules.games import repository
from app.modules.games.quotes import DEFAULT_QUOTES


async def seed_fortune_quotes(db: AsyncSession) -> None:
    """Chỉ thêm câu còn thiếu. Id suy từ câu gốc nên câu đã bị Quản trị sửa không bị nạp lại."""
    rows: list[dict[str, object]] = [
        {
            "id": uuid5(NAMESPACE_URL, f"workwell:fortune-quote:{group}:{content}"),
            "group_number": group,
            "content": content,
            "is_active": True,
        }
        for group, contents in DEFAULT_QUOTES.items()
        for content in contents
    ]
    async with unit_of_work(db):
        await repository.add_missing_quotes(db, rows)
