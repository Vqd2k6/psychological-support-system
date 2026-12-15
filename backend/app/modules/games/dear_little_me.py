"""Dear Little Me: tạo ảnh "lúc nhỏ" bằng AI (FR-GAME-01, D7, D29, D30).

Ảnh gốc chỉ sống trong RAM của một request: không ghi đĩa, không ghi log, không ghi Redis. Ảnh kết
quả được mã hóa trong Redis tối đa 15 phút và chỉ chủ ảnh tải được, bằng URL ký.
"""

import asyncio
from collections.abc import Awaitable, Callable
from datetime import date, datetime, time, timedelta
from io import BytesIO
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from fastapi import Response
from PIL import Image, ImageOps
from python_multipart.exceptions import MultipartParseError
from python_multipart.multipart import MultipartParser, parse_options_header
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Principal
from app.core.clock import Clock
from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.core.idempotency import Idempotency
from app.core.logging import get_logger
from app.modules.ai.public import AiBlocked, ImageGenerationProvider
from app.modules.audit.public import AuditAction, record
from app.modules.configuration.public import dear_little_me_rules
from app.modules.games import dlm_repository as repo
from app.modules.games.dlm_store import ImageStore
from app.modules.games.schemas import DearLittleMeConsent, DearLittleMeQuota, DearLittleMeResult
from app.modules.identity.public import Accounts, ImageConsent

log = get_logger(__name__)

# Đổi nội dung 5 ý đồng thuận ở giao diện thì tăng số này: mọi người phải đồng ý lại.
CONSENT_VERSION = "v1"
MAX_IMAGE_BYTES = 10 * 1024 * 1024
# Cạnh dài nhất của ảnh kết quả: đủ cho bưu thiếp 1000×1100, nhẹ cho Redis.
MAX_SIDE = 1024
IMAGE_PATH = "/api/v1/games/dear-little-me/images"
_TIMEZONE = ZoneInfo("Asia/Ho_Chi_Minh")


class _ClientGone(Exception):
    """Người dùng đã đóng trang hoặc bấm Hủy trong lúc chờ AI."""


def _image_error(message: str, code: str) -> AppError:
    return AppError(ErrorCode.COMMON_422, [Detail(message, field="image", code=code)])


def read_upload(body: bytes, content_type: str | None) -> bytes:
    """Lấy phần `image` của thân multipart, hoàn toàn trong RAM.

    Không dùng `UploadFile`: Starlette ghi phần lớn hơn 1 MB ra tệp tạm trên đĩa.
    """
    kind, options = parse_options_header(content_type or "")
    boundary = options.get(b"boundary")
    if kind != b"multipart/form-data" or not boundary:
        raise _image_error("Vui lòng gửi ảnh dạng multipart/form-data.", "UNSUPPORTED_IMAGE")
    parts: list[tuple[dict[bytes, bytes], bytearray]] = []
    field, value = bytearray(), bytearray()

    def begin() -> None:
        parts.append(({}, bytearray()))

    def header_field(data: bytes, start: int, end: int) -> None:
        field.extend(data[start:end])

    def header_value(data: bytes, start: int, end: int) -> None:
        value.extend(data[start:end])

    def header_end() -> None:
        parts[-1][0][bytes(field).lower()] = bytes(value)
        field.clear()
        value.clear()

    def part_data(data: bytes, start: int, end: int) -> None:
        parts[-1][1].extend(data[start:end])

    parser = MultipartParser(
        boundary,
        {
            "on_part_begin": begin,
            "on_header_field": header_field,
            "on_header_value": header_value,
            "on_header_end": header_end,
            "on_part_data": part_data,
        },
    )
    try:
        parser.write(body)
        parser.finalize()
    except MultipartParseError:
        raise AppError(ErrorCode.COMMON_400, [Detail("Không đọc được tệp gửi lên.")]) from None
    for headers, data in parts:
        _, disposition = parse_options_header(headers.get(b"content-disposition", b""))
        if disposition.get(b"name") == b"image":
            return bytes(data)
    raise _image_error("Chưa có ảnh.", "UNSUPPORTED_IMAGE")


def image_type(image: bytes) -> str:
    """Loại ảnh theo byte đầu tệp, không tin tên tệp hay header của trình duyệt."""
    if image.startswith(b"\x89PNG\r\n\x1a\n"):
        mime = "image/png"
    elif image.startswith(b"\xff\xd8\xff"):
        mime = "image/jpeg"
    elif image[:4] == b"RIFF" and image[8:12] == b"WEBP":
        mime = "image/webp"
    else:
        raise _image_error("Chỉ nhận ảnh PNG, JPEG hoặc WebP.", "UNSUPPORTED_IMAGE")
    if len(image) > MAX_IMAGE_BYTES:
        raise _image_error("Ảnh tối đa 10 MB.", "IMAGE_TOO_LARGE")
    return mime


def shrink(image: bytes) -> bytes:
    """Ảnh PNG có cạnh dài tối đa `MAX_SIDE`. Ảnh hỏng thì Pillow báo `OSError`."""
    with Image.open(BytesIO(image)) as opened:
        picture = ImageOps.exif_transpose(opened)
        picture.thumbnail((MAX_SIDE, MAX_SIDE))
        if picture.mode not in {"RGB", "RGBA"}:
            picture = picture.convert("RGBA" if "A" in picture.getbands() else "RGB")
        output = BytesIO()
        picture.save(output, "PNG")
    return output.getvalue()


class DearLittleMe:
    def __init__(
        self,
        *,
        accounts: Accounts,
        clock: Clock,
        provider: ImageGenerationProvider | None,
        store: ImageStore,
    ) -> None:
        self._accounts = accounts
        self._clock = clock
        self._provider = provider
        self._store = store

    @property
    def ai_enabled(self) -> bool:
        return self._provider is not None

    def _today(self) -> date:
        return self._clock.now().astimezone(_TIMEZONE).date()

    # ---- hạn mức và đồng thuận ----

    async def quota(self, db: AsyncSession, user_id: UUID) -> DearLittleMeQuota:
        today = self._today()
        rules = await dear_little_me_rules(db)
        used = await repo.used(db, user_id, today)
        consent = await self._accounts.image_consent(db, user_id)
        tomorrow = datetime.combine(today + timedelta(days=1), time(), _TIMEZONE)
        return DearLittleMeQuota(
            used=used,
            limit=rules.daily_quota,
            remaining=max(rules.daily_quota - used, 0),
            resets_at=tomorrow,
            consent_required=not _current(consent),
            consent_version=CONSENT_VERSION,
            ai_enabled=self.ai_enabled,
        )

    async def give_consent(
        self, db: AsyncSession, user_id: UUID, version: str
    ) -> DearLittleMeConsent:
        if version != CONSENT_VERSION:
            raise AppError(ErrorCode.GAME_009)
        async with unit_of_work(db):
            consent = await self._accounts.image_consent(db, user_id)
            if consent is None or not _current(consent):
                consent = ImageConsent(self._clock.now(), CONSENT_VERSION)
                await self._accounts.update(
                    db,
                    user_id,
                    {
                        "ai_image_consent_at": consent.given_at,
                        "ai_image_consent_version": consent.version,
                    },
                )
                record(
                    db,
                    AuditAction.AI_IMAGE_CONSENT_GIVEN,
                    actor_id=user_id,
                    metadata={"consentVersion": consent.version},
                )
        return DearLittleMeConsent(consented_at=consent.given_at, version=consent.version)

    async def withdraw_consent(self, db: AsyncSession, user_id: UUID) -> None:
        async with unit_of_work(db):
            if await self._accounts.image_consent(db, user_id) is None:
                return
            await self._accounts.update(
                db, user_id, {"ai_image_consent_at": None, "ai_image_consent_version": None}
            )
            record(db, AuditAction.AI_IMAGE_CONSENT_WITHDRAWN, actor_id=user_id)

    # ---- tạo ảnh ----

    async def generate(
        self,
        db: AsyncSession,
        actor: Principal,
        idempotency: Idempotency,
        image: bytes,
        disconnected: Callable[[], Awaitable[bool]],
    ) -> Response:
        """Thứ tự: tính năng bật, đồng thuận, loại và cỡ ảnh, giữ một lượt, gọi AI.

        Không giữ kết nối cơ sở dữ liệu trong lúc chờ AI. Lỗi ở bất kỳ bước nào sau khi giữ lượt
        đều hoàn lượt và nhả Idempotency-Key.
        """
        provider = self._provider
        if provider is None:
            raise AppError(ErrorCode.GAME_003)
        async with unit_of_work(db):
            consent = await self._accounts.image_consent(db, actor.user_id)
            rules = await dear_little_me_rules(db)
        if not _current(consent):
            raise AppError(ErrorCode.GAME_001)
        mime = image_type(image)
        today = self._today()
        used = 0

        async def reserve() -> None:
            nonlocal used
            count = await repo.reserve(db, actor.user_id, today, rules.daily_quota)
            if count is None:
                raise AppError(ErrorCode.GAME_002)
            used = count

        replay = await idempotency.begin(db, actor, image, reserve)
        if replay is not None:
            return replay
        image_id = uuid4()
        try:
            result = await provider.generate_childhood(image, mime)
            small = await asyncio.to_thread(shrink, result)
            if await disconnected():
                raise _ClientGone
            await self._store.put(image_id, actor.user_id, small, rules.image_ttl_seconds)
        except BaseException as exc:
            # Hoàn lượt cả khi request bị hủy giữa chừng.
            await asyncio.shield(
                idempotency.abandon(db, actor, lambda: repo.refund(db, actor.user_id, today))
            )
            if isinstance(exc, AiBlocked):
                raise AppError(ErrorCode.GAME_008) from None
            if isinstance(exc, Exception):
                # Chỉ ghi loại lỗi: không có byte ảnh hay nội dung nào trong log.
                log.warning("dlm_generate_failed", extra={"error_type": type(exc).__name__})
                raise AppError(ErrorCode.GAME_003) from None
            raise
        expires_at = self._clock.now().replace(microsecond=0) + timedelta(
            seconds=rules.image_ttl_seconds
        )
        expires = int(expires_at.timestamp())
        signature = self._store.signature(image_id, actor.user_id, expires)
        return await idempotency.finish(
            db,
            actor,
            DearLittleMeResult(
                image_id=image_id,
                image_url=f"{IMAGE_PATH}/{image_id}?exp={expires}&sig={signature}",
                expires_at=expires_at,
                remaining_quota=max(rules.daily_quota - used, 0),
            ),
        )

    # ---- tải và xóa ảnh ----

    async def image(self, user_id: UUID, image_id: UUID, expires: int, signature: str) -> bytes:
        """Sai chữ ký, hết hạn, không phải chủ ảnh hay ảnh đã xóa đều trả cùng một 404."""
        if not self._store.verify(image_id, user_id, expires, signature):
            raise AppError(ErrorCode.COMMON_404)
        if expires < self._clock.now().timestamp():
            raise AppError(ErrorCode.COMMON_404)
        try:
            data = await self._store.get(image_id, user_id)
        except RedisError:
            raise AppError(ErrorCode.COMMON_503) from None
        if data is None:
            raise AppError(ErrorCode.COMMON_404)
        return data

    async def discard(self, user_id: UUID, image_id: UUID) -> None:
        try:
            await self._store.delete(image_id, user_id)
        except RedisError:
            raise AppError(ErrorCode.COMMON_503) from None


def _current(consent: ImageConsent | None) -> bool:
    return consent is not None and consent.version == CONSENT_VERSION
