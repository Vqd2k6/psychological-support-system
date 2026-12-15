from datetime import date
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import Field

from app.core.pagination import PageQuery
from app.core.schemas import CleanText, PatchModel, RequestModel, ResponseModel, UtcDatetime

GroupNumber = Annotated[int, Field(ge=1, le=4)]
QuoteText = Annotated[CleanText, Field(min_length=1, max_length=300)]


class RelaxActivity(StrEnum):
    BREATH = "BREATH"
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
