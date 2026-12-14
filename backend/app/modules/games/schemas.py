from datetime import date
from enum import StrEnum
from uuid import UUID

from app.core.schemas import RequestModel, ResponseModel, UtcDatetime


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
