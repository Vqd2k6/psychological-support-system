"""Băm mật khẩu bằng Argon2id, chạy ngoài event loop."""

import asyncio
import unicodedata

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError


class Passwords:
    def __init__(self, *, max_parallel: int = 4) -> None:
        self._hasher = PasswordHasher()
        # Mỗi lần băm tốn 64 MB; chặn số lần chạy song song để máy chủ không hết bộ nhớ.
        self._slots = asyncio.Semaphore(max_parallel)
        self._decoy = self._hasher.hash("khong-bao-gio-dung-lam-mat-khau")

    async def hash(self, password: str) -> str:
        async with self._slots:
            return await asyncio.to_thread(self._hasher.hash, _normalize(password))

    async def verify(self, stored: str | None, password: str) -> bool:
        """So mật khẩu. Không có tài khoản thì vẫn băm giả, để thời gian phản hồi như nhau."""
        async with self._slots:
            matched = await asyncio.to_thread(
                self._verify, stored or self._decoy, _normalize(password)
            )
        return matched and stored is not None

    def needs_rehash(self, stored: str) -> bool:
        return self._hasher.check_needs_rehash(stored)

    def _verify(self, stored: str, password: str) -> bool:
        try:
            return self._hasher.verify(stored, password)
        except (VerificationError, InvalidHashError):
            return False


def _normalize(password: str) -> str:
    # Bộ gõ tiếng Việt trên các máy khác nhau tạo ra chuỗi Unicode khác nhau cho cùng một chữ.
    return unicodedata.normalize("NFC", password)
