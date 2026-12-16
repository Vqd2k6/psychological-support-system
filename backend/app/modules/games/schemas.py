from datetime import date
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import ConfigDict, Field

from app.core.pagination import PageQuery
from app.core.schemas import CleanText, PatchModel, RequestModel, ResponseModel, UtcDatetime

GroupNumber = Annotated[int, Field(ge=1, le=4)]
QuoteText = Annotated[CleanText, Field(min_length=1, max_length=300)]
GardenText = Annotated[CleanText, Field(min_length=1, max_length=280)]
Count = Annotated[int, Field(ge=0)]
# Vị trí trên rạn của Khu vườn bí mật: phần của cả dải rạn (ngang) và của lớp đáy cát (dọc).
Fraction = Annotated[float, Field(ge=0, le=1)]


class RelaxActivity(StrEnum):
    WATER = "WATER"
    BREATH = "BREATH"
    MOVE = "MOVE"
    # Tạm ẩn trên UI; vẫn giữ trong enum và DB để đọc/tải chứng chỉ lịch sử.
    SENSES = "SENSES"
    WRITING = "WRITING"


class Game(StrEnum):
    DEAR_LITTLE_ME = "DEAR_LITTLE_ME"
    BLEND_YOUR_MOOD = "BLEND_YOUR_MOOD"
    FORTUNE = "FORTUNE"
    SECRET_GARDEN = "SECRET_GARDEN"  # noqa: S105 - tên trò chơi
    ENERGY_MAP = "ENERGY_MAP"
    MINI_GARDEN = "MINI_GARDEN"


class RelaxCertificateRequest(RequestModel):
    activity_type: RelaxActivity


class Certificate(ResponseModel):
    id: UUID
    activity_type: RelaxActivity
    completed_date: date
    created_at: UtcDatetime


class GamePlayRequest(RequestModel):
    game: Game


class FortuneQuoteOut(ResponseModel):
    id: UUID
    group_number: int
    content: str


class AdminFortuneQuote(FortuneQuoteOut):
    is_active: bool
    created_at: UtcDatetime
    updated_at: UtcDatetime


class CreateFortuneQuote(RequestModel):
    group_number: GroupNumber
    content: QuoteText


class UpdateFortuneQuote(PatchModel):
    group_number: GroupNumber = 1
    content: QuoteText = ""
    is_active: bool = True


class FortuneQuoteQuery(PageQuery):
    group_number: GroupNumber | None = None
    is_active: bool | None = None


# ---- Khu vườn bí mật ----


class FlowerType(StrEnum):
    DAISY = "DAISY"
    TULIP = "TULIP"
    SUNFLOWER = "SUNFLOWER"
    LAVENDER = "LAVENDER"
    CHERRY = "CHERRY"
    KELP = "KELP"
    SEA_FAN = "SEA_FAN"
    MUSHROOM = "MUSHROOM"
    SEA_LILY = "SEA_LILY"
    PEARL = "PEARL"


class GardenPostStatus(StrEnum):
    """Trạng thái người dùng thấy được. Hoa tự xóa (`DELETED_BY_AUTHOR`) không bao giờ được trả."""

    VISIBLE = "VISIBLE"
    AUTO_HIDDEN = "AUTO_HIDDEN"


class ReportTarget(StrEnum):
    FLOWER = "FLOWER"
    REPLY = "REPLY"


class ReportReason(StrEnum):
    NEGATIVE = "NEGATIVE"
    HARASSMENT = "HARASSMENT"
    SPAM = "SPAM"
    INAPPROPRIATE = "INAPPROPRIATE"


class InboxBox(StrEnum):
    RECEIVED = "RECEIVED"
    SENT = "SENT"


class FlowerCreate(RequestModel):
    flower_type: FlowerType
    content: GardenText
    x: Fraction
    y: Fraction


class ReplyCreate(RequestModel):
    content: GardenText


class ReportCreate(RequestModel):
    target_type: ReportTarget
    target_id: UUID
    reason: ReportReason


class InboxQuery(PageQuery):
    box: InboxBox = InboxBox.RECEIVED


class _Anonymous(ResponseModel):
    """Không trường nào cho biết tác giả hay người báo cáo (NFR-SEC-09): trường lạ là lỗi."""

    model_config = ConfigDict(extra="forbid")


class GardenStats(ResponseModel):
    blooming_count: Count
    flowers_left_today: Count
    picks_left_today: Count
    replies_left_today: Count
    can_report: bool


class MyFlower(_Anonymous):
    id: UUID
    flower_type: FlowerType
    content: str
    heart_count: Count
    reply_count: Count
    status: GardenPostStatus
    picked: bool
    created_at: UtcDatetime


class GardenFlower(_Anonymous):
    id: UUID
    flower_type: FlowerType
    content: str
    heart_count: Count
    liked_by_me: bool
    replied_by_me: bool
    is_seed: bool
    sample_reply: str | None


class ReefItem(_Anonymous):
    """Một bông trên rạn: chưa có lời nhắn, lời nhắn chỉ hiện khi hái."""

    id: UUID
    flower_type: FlowerType
    x: Fraction
    y: Fraction
    mine: bool
    is_seed: bool


class Reef(_Anonymous):
    flowers: list[ReefItem]


class MyPick(_Anonymous):
    """Bông hoa mình đã hái, còn trong giỏ để đọc lại và gửi lời đáp."""

    id: UUID
    flower_type: FlowerType
    content: str
    heart_count: Count
    liked_by_me: bool
    replied_by_me: bool
    picked_at: UtcDatetime


class InboxReply(_Anonymous):
    id: UUID
    flower_id: UUID
    flower_excerpt: Annotated[str, Field(max_length=60)]
    content: str
    status: GardenPostStatus
    created_at: UtcDatetime


class Heart(ResponseModel):
    heart_count: Count
    liked_by_me: bool


class ReportReceipt(_Anonymous):
    target_type: ReportTarget
    target_id: UUID
    reported_at: UtcDatetime


# ---- Dear Little Me ----


class DearLittleMeConsentRequest(RequestModel):
    version: Annotated[str, Field(min_length=1, max_length=32)]


class DearLittleMeConsent(ResponseModel):
    consented_at: UtcDatetime
    version: str


class DearLittleMeQuota(ResponseModel):
    used: Count
    limit: Count
    remaining: Count
    resets_at: UtcDatetime
    consent_required: bool
    consent_version: str
    ai_enabled: bool


class DearLittleMeResult(ResponseModel):
    image_id: UUID
    image_url: str
    expires_at: UtcDatetime
    remaining_quota: Count
