"""Mã hóa dữ liệu nhạy cảm (AES-256-GCM, khóa có phiên bản) và băm token.

Định dạng lưu: ``v{phiên bản khóa}:{base64(nonce + bản mã + tag)}``.
AAD gắn bản mã với đúng bảng, cột và id, nên tráo dữ liệu giữa hai hàng thì giải mã thất bại.
"""

import base64
import binascii
import hashlib
import hmac
import json
import secrets
from typing import Any
from uuid import UUID

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

_NONCE_BYTES = 12


class DecryptionError(Exception):
    """Không giải mã được: sai khóa, dữ liệu hỏng hoặc bị tráo."""


class Cipher:
    def __init__(self, keys: dict[int, bytes]) -> None:
        self._ciphers = {version: AESGCM(key) for version, key in keys.items()}
        self._current = max(keys)

    def encrypt(self, plaintext: str, *, table: str, column: str, record_id: UUID | str) -> str:
        nonce = secrets.token_bytes(_NONCE_BYTES)
        aad = _aad(table, column, record_id)
        sealed = self._ciphers[self._current].encrypt(nonce, plaintext.encode(), aad)
        return f"v{self._current}:{base64.b64encode(nonce + sealed).decode()}"

    def decrypt(self, token: str, *, table: str, column: str, record_id: UUID | str) -> str:
        version, _, encoded = token.partition(":")
        try:
            cipher = self._ciphers[int(version.removeprefix("v"))]
            raw = base64.b64decode(encoded, validate=True)
            aad = _aad(table, column, record_id)
            return cipher.decrypt(raw[:_NONCE_BYTES], raw[_NONCE_BYTES:], aad).decode()
        except (KeyError, ValueError, binascii.Error, InvalidTag):
            raise DecryptionError(f"Không giải mã được {table}.{column}") from None

    def encrypt_json(self, value: Any, *, table: str, column: str, record_id: UUID | str) -> str:
        text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        return self.encrypt(text, table=table, column=column, record_id=record_id)

    def decrypt_json(self, token: str, *, table: str, column: str, record_id: UUID | str) -> Any:
        return json.loads(self.decrypt(token, table=table, column=column, record_id=record_id))


def _aad(table: str, column: str, record_id: UUID | str) -> bytes:
    return f"{table}:{column}:{record_id}".encode()


class TokenHasher:
    """Băm mã mời và token. Dùng HMAC để người chỉ có bản sao DB không dò ngược được mã mời."""

    def __init__(self, secret: str) -> None:
        self._secret = secret.encode()

    def hash(self, purpose: str, token: str) -> str:
        return hmac.new(self._secret, f"{purpose}:{token}".encode(), hashlib.sha256).hexdigest()
