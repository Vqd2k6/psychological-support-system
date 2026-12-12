"""Cửa duy nhất để module khác đọc cấu hình."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.configuration import service
from app.modules.configuration.service import seed_defaults


async def offboarding_retention_months(db: AsyncSession) -> int:
    value: int = await service.get_value(db, "offboarding_retention_months")
    return value


__all__ = ["offboarding_retention_months", "seed_defaults"]
