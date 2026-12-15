"""Cửa duy nhất để module khác đọc cấu hình."""

from dataclasses import dataclass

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


@dataclass(frozen=True, slots=True)
class GardenRules:
    """Hạn mức và ngưỡng kiểm duyệt của Khu vườn bí mật (D15, D21, D24)."""

    daily_flowers: int
    daily_replies: int
    auto_hide_reports: int
    abuse_same_author_24h: int
    abuse_total_1h: int
    abuse_lock_days: int


async def garden_rules(db: AsyncSession) -> GardenRules:
    async def get(key: str) -> int:
        value: int = await service.get_value(db, f"secret_garden_{key}")
        return value

    return GardenRules(
        daily_flowers=await get("daily_flower_limit"),
        daily_replies=await get("daily_reply_limit"),
        auto_hide_reports=await get("auto_hide_reports"),
        abuse_same_author_24h=await get("abuse_same_author_24h"),
        abuse_total_1h=await get("abuse_total_1h"),
        abuse_lock_days=await get("abuse_lock_days"),
    )


@dataclass(frozen=True, slots=True)
class DearLittleMeRules:
    """Hạn mức tạo ảnh AI mỗi ngày và thời gian giữ ảnh kết quả (D29)."""

    daily_quota: int
    image_ttl_seconds: int


async def dear_little_me_rules(db: AsyncSession) -> DearLittleMeRules:
    quota: int = await service.get_value(db, "dear_little_me_daily_quota")
    ttl: int = await service.get_value(db, "dear_little_me_image_ttl_seconds")
    return DearLittleMeRules(daily_quota=quota, image_ttl_seconds=ttl)


__all__ = [
    "DearLittleMeRules",
    "GardenRules",
    "HotlinePublic",
    "PublicHotlines",
    "WorkingHours",
    "dear_little_me_rules",
    "email_digest_times",
    "erasure_due_hours",
    "erasure_legal_retention_months",
    "garden_rules",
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
