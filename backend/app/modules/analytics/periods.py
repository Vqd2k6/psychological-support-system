"""Kỳ thống kê. Phòng ban và Khối chỉ xem được theo tháng, quý dương lịch (docs/08 mục 4.1)."""

from dataclasses import dataclass
from datetime import date, timedelta
from enum import StrEnum

from app.core.errors import AppError, ErrorCode

CUSTOM_MAX_DAYS = 366


class PeriodType(StrEnum):
    WEEK = "WEEK"
    MONTH = "MONTH"
    QUARTER = "QUARTER"
    CUSTOM = "CUSTOM"


@dataclass(frozen=True, slots=True)
class Period:
    type: PeriodType
    start: date
    end: date

    @property
    def key(self) -> str:
        if self.type is PeriodType.MONTH:
            return f"MONTH:{self.start:%Y-%m}"
        if self.type is PeriodType.QUARTER:
            return f"QUARTER:{self.start.year}-Q{(self.start.month - 1) // 3 + 1}"
        if self.type is PeriodType.WEEK:
            return f"WEEK:{self.start.isoformat()}"
        return f"CUSTOM:{self.start.isoformat()}:{self.end.isoformat()}"


def _month(year: int, month: int) -> Period:
    """Tháng thứ `month` kể từ tháng 1 của `year`; số âm hoặc quá 12 lăn sang năm khác."""
    year, month = year + (month - 1) // 12, (month - 1) % 12 + 1
    following = date(year + month // 12, month % 12 + 1, 1)
    return Period(PeriodType.MONTH, date(year, month, 1), following - timedelta(days=1))


def _quarter(year: int, first_month: int) -> Period:
    first, last = _month(year, first_month), _month(year, first_month + 2)
    return Period(PeriodType.QUARTER, first.start, last.end)


def check(period: Period, *, company: bool) -> None:
    """`ERR-MGR-001` khi kỳ sai, để không thể trừ các kỳ chồng lấn ra một cá nhân."""
    start, end = period.start, period.end
    if period.type is PeriodType.MONTH:
        valid = period == _month(start.year, start.month)
    elif period.type is PeriodType.QUARTER:
        valid = start.month in (1, 4, 7, 10) and period == _quarter(start.year, start.month)
    elif period.type is PeriodType.WEEK:
        valid = company and start.weekday() == 0 and end - start == timedelta(days=6)
    else:
        valid = company and 0 <= (end - start).days < CUSTOM_MAX_DAYS
    if not valid:
        raise AppError(ErrorCode.MGR_001)


def family(period: Period) -> list[Period]:
    """Các kỳ lồng vào nhau mà quyết định ẩn ô phải giống nhau: quý và ba tháng của nó."""
    if period.type not in (PeriodType.MONTH, PeriodType.QUARTER):
        return [period]
    first_month = (period.start.month - 1) // 3 * 3 + 1
    months = [_month(period.start.year, first_month + offset) for offset in range(3)]
    return [_quarter(period.start.year, first_month), *months]


def previous(period: Period) -> Period:
    """Kỳ liền trước cùng loại và cùng độ dài."""
    if period.type is PeriodType.MONTH:
        return _month(period.start.year, period.start.month - 1)
    if period.type is PeriodType.QUARTER:
        first = _month(period.start.year, period.start.month - 3)
        return _quarter(first.start.year, first.start.month)
    length = period.end - period.start + timedelta(days=1)
    return Period(period.type, period.start - length, period.end - length)
