"""Cửa duy nhất của vòng đời an toàn: bộ lọc từ khóa và ca SOS."""

from app.modules.safety.block import build_block, hotline_briefs
from app.modules.safety.filter import Channel, Keyword, ScanResult, scan_text
from app.modules.safety.schemas import SosBlock, SosHotlineBrief
from app.modules.safety.service import scan, seed_keywords
from app.modules.safety.sos import (
    AI_CONFIRM_DEADLINE,
    OpenedSos,
    Resolution,
    SosNotRoutable,
    SosService,
    TickResult,
)
from app.modules.safety.subject import (
    SosContent,
    SosMessage,
    SosOpenAnswer,
    SosRef,
    SosSource,
    SosSubject,
    SubjectRegistry,
)

__all__ = [
    "AI_CONFIRM_DEADLINE",
    "Channel",
    "Keyword",
    "OpenedSos",
    "Resolution",
    "ScanResult",
    "SosBlock",
    "SosContent",
    "SosHotlineBrief",
    "SosMessage",
    "SosNotRoutable",
    "SosOpenAnswer",
    "SosRef",
    "SosService",
    "SosSource",
    "SosSubject",
    "SubjectRegistry",
    "TickResult",
    "build_block",
    "hotline_briefs",
    "scan",
    "scan_text",
    "seed_keywords",
]
