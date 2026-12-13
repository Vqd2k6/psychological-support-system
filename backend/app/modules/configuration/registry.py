"""Danh mục tham số vận hành: kiểu dữ liệu, giới hạn, giá trị mặc định (docs/09 mục 2.1)."""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, time
from itertools import pairwise
from typing import Annotated, Any, Literal, Self
from zoneinfo import available_timezones

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    TypeAdapter,
    model_validator,
)

from app.core.schemas import invalid

ClockTime = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]


def _known_timezone(value: str) -> str:
    if value not in available_timezones():
        raise invalid("Múi giờ không tồn tại.")
    return value


class WorkingHours(BaseModel):
    """Giờ làm việc dùng cho đồng hồ leo thang SOS và câu thông báo ở màn hình SOS."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    timezone: Annotated[str, AfterValidator(_known_timezone)]
    days: Annotated[list[Annotated[int, Field(ge=1, le=7)]], Field(min_length=1, max_length=7)]
    shifts: Annotated[list[tuple[ClockTime, ClockTime]], Field(min_length=1, max_length=4)]
    holidays: Annotated[list[date], Field(max_length=200)]

    @model_validator(mode="after")
    def _ordered(self) -> Self:
        if len(set(self.days)) != len(self.days):
            raise invalid("Ngày làm việc bị trùng.")
        spans = [(time.fromisoformat(start), time.fromisoformat(end)) for start, end in self.shifts]
        if any(start >= end for start, end in spans):
            raise invalid("Mỗi ca phải có giờ bắt đầu trước giờ kết thúc.")
        if any(left[1] > right[0] for left, right in pairwise(spans)):
            raise invalid("Các ca phải theo thứ tự trong ngày và không chồng nhau.")
        return self


def _sorted_unique(value: list[str]) -> list[str]:
    if sorted(set(value)) != value:
        raise invalid("Các mốc giờ phải tăng dần và không trùng.")
    return value


@dataclass(frozen=True, slots=True)
class ConfigSpec:
    adapter: TypeAdapter[Any]
    default: Any
    # False: chỉ đội kỹ thuật đổi khi triển khai.
    editable: bool = True


def _spec(kind: Any, default: Any, *, editable: bool = True) -> ConfigSpec:
    return ConfigSpec(TypeAdapter(kind), default, editable)


def _int(default: int, low: int, high: int) -> ConfigSpec:
    return _spec(Annotated[int, Field(strict=True, ge=low, le=high)], default)


_DEFAULT_WORKING_HOURS = {
    "timezone": "Asia/Ho_Chi_Minh",
    "days": [1, 2, 3, 4, 5],
    "shifts": [["08:00", "12:00"], ["13:30", "17:30"]],
    "holidays": [
        "2026-01-01",
        "2026-04-30",
        "2026-05-01",
        "2026-09-02",
        "2027-01-01",
        "2027-04-30",
        "2027-05-01",
        "2027-09-02",
    ],
}

# Cấu hình AI (backend, model, khóa) là biến môi trường, không nằm ở đây (D46).
REGISTRY: Mapping[str, ConfigSpec] = {
    "working_hours": _spec(WorkingHours, _DEFAULT_WORKING_HOURS),
    "sos_escalation_step_minutes": _int(30, 5, 240),
    "sos_ai_confirm_timeout_action": _spec(
        Literal["SEND_TO_PSYCHOLOGIST"], "SEND_TO_PSYCHOLOGIST", editable=False
    ),
    "email_digest_times": _spec(
        Annotated[
            list[ClockTime], Field(min_length=1, max_length=6), AfterValidator(_sorted_unique)
        ],
        ["08:00", "13:30"],
    ),
    # Dưới 5 người thì số liệu có thể chỉ ra một cá nhân (D6).
    "k_anonymity_threshold": _int(5, 5, 100),
    "offboarding_retention_months": _int(12, 1, 120),
    "erasure_legal_retention_months": _int(24, 24, 120),
    "erasure_due_hours": _int(72, 24, 720),
    "max_chat_turns_per_session": _int(50, 1, 200),
    "dear_little_me_daily_quota": _int(3, 0, 20),
    # Ảnh khuôn mặt không được giữ quá 15 phút (D29).
    "dear_little_me_image_ttl_seconds": _int(900, 60, 900),
    "secret_garden_daily_flower_limit": _int(3, 1, 50),
    "secret_garden_daily_reply_limit": _int(10, 1, 100),
    "secret_garden_auto_hide_reports": _int(3, 1, 50),
    "secret_garden_abuse_same_author_24h": _int(3, 1, 50),
    "secret_garden_abuse_total_1h": _int(5, 1, 50),
    "secret_garden_abuse_lock_days": _int(7, 1, 90),
}

# Câu hỏi gợi mở nhanh ở khung chat AI (docs/09 mục 2.4).
DEFAULT_QUICK_PROMPTS: tuple[tuple[str, str], ...] = (
    ("WORKLOAD", "Gần đây khối lượng công việc và deadline khiến mình thấy khá áp lực."),
    ("FATIGUE_HEALTH", "Mình thường xuyên cảm thấy mệt mỏi, khó tập trung hoặc thiếu ngủ."),
    ("MOTIVATION", "Dạo này mình thấy giảm hứng thú và chưa tìm lại được động lực làm việc."),
    (
        "ROLE_AUTONOMY",
        "Mình đang bị chồng chéo đầu việc hoặc chưa rõ mức độ ưu tiên cần làm trước.",
    ),
    (
        "RELATIONSHIP_ENV",
        "Mình gặp khó khăn khi trao đổi hoặc tìm sự hỗ trợ từ nhóm/quản lý.",
    ),
)

DEFAULT_HOTLINES: tuple[dict[str, str | None], ...] = (
    {
        "label": "Gọi cấp cứu y tế 115",
        "phone": "115",
        "hours_note": "24/7",
        "info_url": None,
    },
    {
        "label": "Đường dây nóng Ngày Mai",
        "phone": "+84963061414",
        "hours_note": "13:00–20:30, Thứ Tư đến Chủ Nhật",
        "info_url": "https://duongdaynongngaymai.vn/",
    },
)
