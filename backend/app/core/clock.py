"""Đồng hồ của hệ thống. Test thay bằng đồng hồ giả để không phải chờ thật."""

from datetime import UTC, datetime
from typing import Protocol


class Clock(Protocol):
    def now(self) -> datetime: ...


class SystemClock:
    def now(self) -> datetime:
        return datetime.now(UTC)
