"""Hợp đồng giữa nghiệp vụ và nhà cung cấp mô hình (docs/08 mục 5.1).

Payload gửi đi chỉ có `role` và `content`: không có chỗ nào để nhét id, họ tên, email hay phòng ban.
"""

from collections.abc import AsyncIterator, Sequence
from dataclasses import dataclass
from enum import StrEnum
from typing import Literal, Protocol


@dataclass(frozen=True, slots=True)
class AnonymizedMessage:
    role: Literal["user", "model"]
    content: str


class RiskLevel(StrEnum):
    HIGH_RISK = "HIGH_RISK"
    LOW_RISK = "LOW_RISK"
    UNCERTAIN = "UNCERTAIN"


# Mã lý do kỹ thuật, không phải văn bản tự do (docs/04 mục 6.4).
REASON_CODES = (
    "EXPLICIT_INTENT",
    "PLAN_OR_MEANS",
    "SELF_HARM_PAST_OR_ONGOING",
    "THREAT_TO_OTHERS",
    "UNDER_THREAT",
    "FIGURE_OF_SPEECH",
    "WORK_STRESS_ONLY",
    "THIRD_PARTY_OR_FICTION",
    "AMBIGUOUS",
)

# 9 nhóm tín hiệu của docs/04 mục 5.
SIGNAL_TOPICS = (
    "SAFETY",
    "OUTSIDE_WORK",
    "ROLE_CONTROL",
    "RELATIONSHIP",
    "RECOGNITION_FAIRNESS",
    "MOTIVATION_MEANING",
    "FATIGUE_HEALTH",
    "WORKLOAD_DEMANDS",
    "CHANGE_ONSET",
)

SUMMARY_DISCLAIMER = (
    "Bản tóm tắt do AI hỗ trợ tổng hợp nhằm giúp chuyên viên nắm nhanh mạch trao đổi, "
    "KHÔNG phải chẩn đoán hay kết luận chuyên môn."
)


@dataclass(frozen=True, slots=True)
class RiskClassification:
    level: RiskLevel
    reason_code: str


@dataclass(frozen=True, slots=True)
class SignalSummary:
    topics: tuple[str, ...]
    timeline: tuple[str, ...]
    safety_flag: bool

    def render(self) -> str:
        """Văn bản lưu vào hồ sơ, luôn kèm nhãn miễn trừ."""
        lines = ["Chủ đề chính: " + (", ".join(self.topics) or "Chưa rõ"), "", "Diễn biến:"]
        lines += [f"- {item}" for item in self.timeline] or ["- Chưa có"]
        lines += [
            "",
            "Cờ tín hiệu an toàn: " + ("Có" if self.safety_flag else "Không"),
            "",
            SUMMARY_DISCLAIMER,
        ]
        return "\n".join(lines)


class AiError(Exception):
    """Gốc của mọi lỗi từ nhà cung cấp. Bên gọi coi đây là "không có kết quả"."""


class AiUnavailable(AiError):
    """Lỗi mạng, quá hạn, quá tải hoặc trả lời sai định dạng."""


class AiBlocked(AiError):
    """Nhà cung cấp từ chối nội dung (an toàn, danh sách chặn...)."""


class ImageGenerationProvider(Protocol):
    """Tạo ảnh "lúc nhỏ" từ một ảnh khuôn mặt (FR-GAME-01). Chỉ gửi đi byte ảnh, không kèm gì khác.

    Lỗi kỹ thuật hoặc quá hạn là `AiUnavailable`; nhà cung cấp từ chối hay không trả ảnh là
    `AiBlocked`.
    """

    async def generate_childhood(self, image: bytes, mime: str) -> bytes: ...


class LLMProvider(Protocol):
    def stream_reply(self, messages: Sequence[AnonymizedMessage]) -> AsyncIterator[str]: ...

    async def classify_risk(self, messages: Sequence[AnonymizedMessage]) -> RiskClassification: ...

    async def summarize(self, messages: Sequence[AnonymizedMessage]) -> SignalSummary: ...
