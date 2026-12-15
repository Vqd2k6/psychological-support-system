"""Ảnh kết quả của Dear Little Me trong Redis db2: mã hóa, có hạn, tải bằng URL ký (D29).

Ảnh gốc của người dùng không bao giờ tới đây. Ảnh kết quả được mã hóa AES-256-GCM bằng khóa suy từ
`APP_MASTER_KEYS` qua HKDF, với id ảnh và id chủ ảnh làm dữ liệu xác thực kèm: ai lấy được
khóa Redis mà không phải chủ ảnh cũng không mở được.
"""

import base64
import hashlib
import hmac
import secrets
from uuid import UUID

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from redis.asyncio import Redis

KEY_PREFIX = "dlm:"
_HKDF_INFO = b"workwell:dear-little-me:image:v1"
_FORMAT = 1
_NONCE = 12


class BudgetExceeded(Exception):
    """Lưu thêm ảnh sẽ làm Redis vượt hạn mức bộ nhớ: phiên đăng nhập dùng chung Redis này."""


def _derive(key: bytes) -> AESGCM:
    hkdf = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=_HKDF_INFO)
    return AESGCM(hkdf.derive(key))


class ImageStore:
    def __init__(
        self, redis: Redis, master_keys: dict[int, bytes], url_secret: str, budget_bytes: int
    ) -> None:
        self._redis = redis
        self._ciphers = {version: _derive(key) for version, key in master_keys.items()}
        self._current = max(master_keys)
        self._url_secret = url_secret.encode()
        self._budget = budget_bytes

    async def put(self, image_id: UUID, owner_id: UUID, image: bytes, ttl_seconds: int) -> None:
        blob = self._seal(image_id, owner_id, image)
        memory = await self._redis.info("memory")
        if int(memory["used_memory"]) + len(blob) > self._budget:
            raise BudgetExceeded
        await self._redis.set(_key(image_id), blob, ex=ttl_seconds)

    async def get(self, image_id: UUID, owner_id: UUID) -> bytes | None:
        """Ảnh đã giải mã; `None` khi không còn, hoặc không phải của `owner_id`."""
        blob = await self._redis.get(_key(image_id))
        # Client của db2 không giải mã chuỗi, nên giá trị luôn là byte.
        if not isinstance(blob, bytes):
            return None
        return self._open(image_id, owner_id, blob)

    async def delete(self, image_id: UUID, owner_id: UUID) -> None:
        """Chỉ chủ ảnh xóa được; ảnh của người khác hay đã hết hạn thì không làm gì."""
        if await self.get(image_id, owner_id) is not None:
            await self._redis.delete(_key(image_id))

    def signature(self, image_id: UUID, owner_id: UUID, expires: int) -> str:
        message = f"{image_id}:{owner_id}:{expires}".encode()
        digest = hmac.new(self._url_secret, message, hashlib.sha256).digest()
        return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()

    def verify(self, image_id: UUID, owner_id: UUID, expires: int, signature: str) -> bool:
        expected = self.signature(image_id, owner_id, expires)
        return hmac.compare_digest(expected.encode(), signature.encode())

    def _seal(self, image_id: UUID, owner_id: UUID, image: bytes) -> bytes:
        nonce = secrets.token_bytes(_NONCE)
        sealed = self._ciphers[self._current].encrypt(nonce, image, _aad(image_id, owner_id))
        return bytes([_FORMAT]) + self._current.to_bytes(2, "big") + nonce + sealed

    def _open(self, image_id: UUID, owner_id: UUID, blob: bytes) -> bytes | None:
        if len(blob) < 3 + _NONCE or blob[0] != _FORMAT:
            return None
        cipher = self._ciphers.get(int.from_bytes(blob[1:3], "big"))
        if cipher is None:
            return None
        nonce, sealed = blob[3 : 3 + _NONCE], blob[3 + _NONCE :]
        try:
            return cipher.decrypt(nonce, sealed, _aad(image_id, owner_id))
        except InvalidTag:
            return None


def _key(image_id: UUID) -> str:
    return f"{KEY_PREFIX}{image_id}"


def _aad(image_id: UUID, owner_id: UUID) -> bytes:
    return f"dear-little-me:{image_id}:{owner_id}".encode()
