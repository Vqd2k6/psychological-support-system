"""Cửa duy nhất của thống kê ẩn danh: ghi sự kiện và Dashboard."""

from app.modules.analytics.codes import IssueCategory, ProgressStatus, SeverityLevel
from app.modules.analytics.dashboard import Dashboard
from app.modules.analytics.service import Analytics, AnonHasher, StatEventType

__all__ = [
    "Analytics",
    "AnonHasher",
    "Dashboard",
    "IssueCategory",
    "ProgressStatus",
    "SeverityLevel",
    "StatEventType",
]
