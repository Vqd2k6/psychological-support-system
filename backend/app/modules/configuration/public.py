"""Cửa duy nhất để module khác đọc cấu hình."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.configuration import service
from app.modules.configuration.calendar import next_working_start, working_minutes_between
from app.modules.configuration.registry import WorkingHours
from app.modules.configuration.schemas import HotlinePublic, PublicHotlines
from app.modules.configuration.service import public_hotlines, seed_defaults


async def offboarding_retention_months(db: AsyncSession) -> int:
    value: int = await service.get_value(db, "offboarding_retention_months")
    return value


async def k_anonymity_threshold(db: AsyncSession) -> int:
    value: int = await service.get_value(db, "k_anonymity_threshold")
    return value


async def erasure_due_hours(db: AsyncSession) -> int:
    value: int = await service.get_value(db, "erasure_due_hours")
    return value


async def erasure_legal_retention_months(db: AsyncSession) -> int:
    value: int = await service.get_value(db, "erasure_legal_retention_months")
    return value


async def email_digest_times(db: AsyncSession) -> list[str]:
    value: list[str] = await service.get_value(db, "email_digest_times")
    return value


async def working_hours(db: AsyncSession) -> WorkingHours:
    value: WorkingHours = await service.get_value(db, "working_hours")
    return value


async def sos_escalation_step_minutes(db: AsyncSession) -> int:
    value: int = await service.get_value(db, "sos_escalation_step_minutes")
    return value


async def max_chat_turns(db: AsyncSession) -> int:
    value: int = await service.get_value(db, "max_chat_turns_per_session")
    return value


__all__ = [
    "HotlinePublic",
    "PublicHotlines",
    "WorkingHours",
    "email_digest_times",
    "erasure_due_hours",
    "erasure_legal_retention_months",
    "k_anonymity_threshold",
    "max_chat_turns",
    "next_working_start",
    "offboarding_retention_months",
    "public_hotlines",
    "seed_defaults",
    "sos_escalation_step_minutes",
    "working_hours",
    "working_minutes_between",
]
