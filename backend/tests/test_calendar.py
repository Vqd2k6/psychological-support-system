"""Giờ làm việc cho đồng hồ SOS (docs/08 mục 4.2): hàm thuần, thử bằng ngày thật của lịch."""

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pytest

from app.modules.configuration.calendar import next_working_start, working_minutes_between
from app.modules.configuration.registry import REGISTRY, WorkingHours

VN = ZoneInfo("Asia/Ho_Chi_Minh")
HOURS: WorkingHours = REGISTRY["working_hours"].adapter.validate_python(
    REGISTRY["working_hours"].default
)


def at(day: str, clock: str) -> datetime:
    """Giờ Việt Nam. 2026-12-14 là thứ Hai."""
    return datetime.fromisoformat(f"{day}T{clock}").replace(tzinfo=VN)


@pytest.mark.parametrize(
    ("start", "end", "minutes"),
    [
        # Trong một ca.
        (("2026-12-14", "09:00"), ("2026-12-14", "09:30"), 30),
        (("2026-12-14", "09:00"), ("2026-12-14", "09:00"), 0),
        (("2026-12-14", "09:30"), ("2026-12-14", "09:00"), 0),
        # Qua nghỉ trưa 12:00-13:30: 11:45-12:00 và 13:30-13:45.
        (("2026-12-14", "11:45"), ("2026-12-14", "13:45"), 30),
        (("2026-12-14", "12:10"), ("2026-12-14", "13:20"), 0),
        # Ngoài giờ không tính.
        (("2026-12-14", "06:00"), ("2026-12-14", "08:10"), 10),
        (("2026-12-14", "17:20"), ("2026-12-14", "23:00"), 10),
        # Ca gửi 22:10 chỉ bắt đầu tính từ 08:00 sáng hôm sau.
        (("2026-12-14", "22:10"), ("2026-12-15", "08:30"), 30),
        # Một ngày làm việc đủ 480 phút.
        (("2026-12-14", "00:00"), ("2026-12-15", "00:00"), 480),
        # Cuối tuần (thứ Bảy 12-19, Chủ Nhật 12-20) không tính; thứ Sáu 17:00 → thứ Hai 08:30.
        (("2026-12-18", "17:00"), ("2026-12-21", "08:30"), 30 + 30),
        (("2026-12-19", "00:00"), ("2026-12-21", "00:00"), 0),
        # Ngày lễ 02/09/2026 (thứ Tư) bị bỏ qua.
        (("2026-09-01", "17:00"), ("2026-09-03", "08:30"), 30 + 30),
    ],
)
def test_working_minutes(start: tuple[str, str], end: tuple[str, str], minutes: int) -> None:
    assert working_minutes_between(HOURS, at(*start), at(*end)) == minutes


def test_only_whole_minutes_count_and_zone_does_not_matter() -> None:
    start = at("2026-12-14", "09:00:00")
    assert working_minutes_between(HOURS, start, at("2026-12-14", "09:01:59")) == 1
    utc_start, utc_end = start.astimezone(UTC), at("2026-12-14", "10:00").astimezone(UTC)
    assert working_minutes_between(HOURS, utc_start, utc_end) == 60


def test_a_long_gap_is_exact() -> None:
    # 4 tuần = 20 ngày làm việc × 480 phút (không có ngày lễ trong khoảng này).
    assert working_minutes_between(HOURS, at("2026-11-02", "00:00"), at("2026-11-30", "00:00")) == (
        20 * 480
    )


@pytest.mark.parametrize(
    ("moment", "expected"),
    [
        (("2026-12-14", "09:15"), ("2026-12-14", "09:15")),  # đang trong ca
        (("2026-12-14", "07:00"), ("2026-12-14", "08:00")),  # trước giờ mở cửa
        (("2026-12-14", "12:00"), ("2026-12-14", "13:30")),  # nghỉ trưa
        (("2026-12-14", "17:30"), ("2026-12-15", "08:00")),  # đúng giờ đóng cửa
        (("2026-12-14", "22:10"), ("2026-12-15", "08:00")),
        (("2026-12-18", "18:00"), ("2026-12-21", "08:00")),  # tối thứ Sáu → thứ Hai
        (("2026-12-20", "10:00"), ("2026-12-21", "08:00")),  # Chủ Nhật
        (("2026-09-02", "09:00"), ("2026-09-03", "08:00")),  # ngày lễ
    ],
)
def test_next_working_start(moment: tuple[str, str], expected: tuple[str, str]) -> None:
    assert next_working_start(HOURS, at(*moment)) == at(*expected)


def test_next_working_start_is_returned_in_the_configured_zone() -> None:
    result = next_working_start(HOURS, at("2026-12-14", "22:10").astimezone(UTC))
    assert result.utcoffset() == at("2026-12-15", "08:00").utcoffset()


def test_a_calendar_without_working_time_does_not_hang() -> None:
    every_monday = [f"2026-{month:02d}-{day:02d}" for month in range(1, 13) for day in range(1, 29)]
    closed = WorkingHours.model_validate(
        {**HOURS.model_dump(), "days": [1], "holidays": every_monday[:200]}
    )
    moment = at("2026-12-14", "09:00")
    assert next_working_start(closed, moment) >= moment
