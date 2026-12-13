"""Khối SOS hiện ngay cho nhân viên: đường dây nóng và lời hẹn phản hồi theo giờ làm việc."""

from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.configuration.public import (
    next_working_start,
    public_hotlines,
    working_hours,
)
from app.modules.safety.schemas import SosBlock, SosHotlineBrief

MESSAGE = (
    "Có vẻ bạn đang trải qua khoảng thời gian khó khăn. "
    "Hãy hít thở sâu và chia sẻ với người thân hoặc chuyên gia nhé!"
)


async def hotline_briefs(db: AsyncSession) -> list[SosHotlineBrief]:
    found = await public_hotlines(db)
    return [
        SosHotlineBrief(label=h.label, phone=h.phone, hours=h.hours_note) for h in found.hotlines
    ]


async def build_block(db: AsyncSession, now: datetime) -> SosBlock:
    hours = await working_hours(db)
    opening = next_working_start(hours, now)
    if opening <= now:
        notice = "Tâm lý viên sẽ phản hồi trong giờ làm việc hiện tại."
    else:
        local = opening.astimezone(ZoneInfo(hours.timezone))
        notice = (
            "Đội ngũ Tâm lý viên sẽ phản hồi trong giờ làm việc kế tiếp "
            f"(từ {local:%H:%M} ngày {local:%d/%m})."
        )
    return SosBlock(
        state="SOS_PENDING_CONFIRM",
        message=MESSAGE,
        hotlines=await hotline_briefs(db),
        response_notice=notice,
    )
