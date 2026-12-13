"""Tính giờ làm việc cho đồng hồ leo thang SOS (docs/08 mục 4.2). Hàm thuần, không đụng DB.

Giờ làm việc gồm các ca trong ngày làm việc, bỏ ngày lễ, theo múi giờ cấu hình. Ca không qua nửa
đêm (cấu hình đã kiểm).
"""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.modules.configuration.registry import WorkingHours

# Quét tối đa ngần này ngày: đủ vượt Tết dài, và không treo nếu cấu hình toàn ngày lễ.
_SEARCH_DAYS = 400


def _shifts_on(hours: WorkingHours, day: date, zone: ZoneInfo) -> list[tuple[datetime, datetime]]:
    if day.isoweekday() not in hours.days or day in hours.holidays:
        return []
    return [
        (
            datetime.combine(day, time.fromisoformat(start), tzinfo=zone),
            datetime.combine(day, time.fromisoformat(end), tzinfo=zone),
        )
        for start, end in hours.shifts
    ]


def working_minutes_between(hours: WorkingHours, start: datetime, end: datetime) -> int:
    """Số phút làm việc trọn vẹn nằm giữa `start` và `end`. Ngược chiều hoặc bằng nhau là 0."""
    if end <= start:
        return 0
    zone = ZoneInfo(hours.timezone)
    first, last = start.astimezone(zone), end.astimezone(zone)
    seconds = 0.0
    day = first.date()
    while day <= last.date():
        for opens, closes in _shifts_on(hours, day, zone):
            overlap = min(closes, last) - max(opens, first)
            if overlap > timedelta(0):
                seconds += overlap.total_seconds()
        day += timedelta(days=1)
    return int(seconds // 60)


def next_working_start(hours: WorkingHours, moment: datetime) -> datetime:
    """Lúc sớm nhất từ `moment` trở đi đang trong giờ làm việc (chính `moment` nếu đã trong ca)."""
    zone = ZoneInfo(hours.timezone)
    local = moment.astimezone(zone)
    day = local.date()
    for _ in range(_SEARCH_DAYS):
        for opens, closes in _shifts_on(hours, day, zone):
            if closes > local:
                return max(opens, local)
        day += timedelta(days=1)
    return local
