"""Chống tạo trùng bằng header Idempotency-Key (docs/10 mục 2.1).

Key được ghi trong cùng transaction với nghiệp vụ. Hai request cùng key đến cùng lúc thì request sau
chờ ở ràng buộc khóa chính, rồi nhận lại đúng kết quả của request trước.

Việc dài (gọi AI tạo ảnh) dùng ba pha `begin`, `finish`, `abandon`: key được giữ trong một
transaction ngắn, không giữ kết nối cơ sở dữ liệu trong lúc chờ. Request cùng key đến khi việc đang
chạy nhận 409.
"""

import hashlib
import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import timedelta
from typing import Annotated, Any
from uuid import UUID

from fastapi import Depends, Header, Request, Response
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Principal
from app.core.crypto import Cipher
from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.core.models import IdempotencyKey

RETENTION = timedelta(hours=24)
_TABLE = "idempotency_keys"
_COLUMN = "response_body_encrypted"


@dataclass(frozen=True, slots=True)
class Idempotency:
    key: UUID
    endpoint: str
    path_params: dict[str, Any]
    cipher: Cipher

    async def create[T](
        self,
        db: AsyncSession,
        principal: Principal,
        payload: BaseModel | bytes | None,
        action: Callable[[], Awaitable[T]],
        *,
        location: Callable[[T], str] | None = None,
        status: Callable[[], int] | None = None,
    ) -> Response:
        """Chạy `action` đúng một lần cho mỗi key, hoặc trả lại kết quả đã lưu.

        `status` được hỏi sau `action`, để trả 200 khi tài nguyên đã có sẵn (mặc định 201).
        """
        request_hash = self._hash(payload)
        async with unit_of_work(db):
            if not await self._claim(db, principal.user_id, request_hash):
                return await self._replay(db, principal, request_hash)
            result = await action()
            code = status() if status else 201
            headers = {"Location": location(result)} if location else {}
            return await self._save(db, principal, code, result, headers)

    async def begin(
        self,
        db: AsyncSession,
        principal: Principal,
        payload: bytes,
        reserve: Callable[[], Awaitable[None]],
    ) -> Response | None:
        """Pha 1: giữ key và chạy `reserve` trong cùng một transaction ngắn.

        Key đã xong thì trả lại kết quả cũ (không chạy `reserve`); key đang chạy dở trả 409.
        `None` là đã giữ được key: bên gọi phải gọi `finish` hoặc `abandon`.
        """
        request_hash = self._hash(payload)
        async with unit_of_work(db):
            if not await self._claim(db, principal.user_id, request_hash):
                return await self._replay(db, principal, request_hash)
            await reserve()
        return None

    async def finish[T](
        self, db: AsyncSession, principal: Principal, result: T, *, status: int = 201
    ) -> Response:
        """Pha 2 khi thành công: lưu kết quả để request gửi lại nhận đúng kết quả này."""
        async with unit_of_work(db):
            return await self._save(db, principal, status, result, {})

    async def abandon(
        self, db: AsyncSession, principal: Principal, undo: Callable[[], Awaitable[None]]
    ) -> None:
        """Pha 2 khi thất bại: chạy `undo` (hoàn lượt) và nhả key để có thể thử lại."""
        async with unit_of_work(db):
            await undo()
            await db.execute(delete(IdempotencyKey).where(*self._match(principal.user_id)))

    def _record(self, principal: Principal) -> str:
        return f"{principal.user_id}:{self.endpoint}:{self.key}"

    async def _save(
        self,
        db: AsyncSession,
        principal: Principal,
        code: int,
        result: object,
        headers: dict[str, str],
    ) -> Response:
        body = json.dumps({"data": jsonable_encoder(result)}, ensure_ascii=False)
        sealed = self.cipher.encrypt_json(
            {"headers": headers, "body": body},
            table=_TABLE,
            column=_COLUMN,
            record_id=self._record(principal),
        )
        await db.execute(
            update(IdempotencyKey)
            .where(*self._match(principal.user_id))
            .values(response_status=code, response_body_encrypted=sealed)
        )
        return _json(code, body, headers)

    def _hash(self, payload: BaseModel | bytes | None) -> str:
        if isinstance(payload, BaseModel):
            payload = payload.model_dump_json(exclude_unset=True).encode()
        digest = hashlib.sha256(json.dumps(self.path_params, sort_keys=True, default=str).encode())
        digest.update(b"\0" + (payload or b""))
        return digest.hexdigest()

    def _match(self, user_id: UUID) -> tuple[Any, ...]:
        return (
            IdempotencyKey.user_id == user_id,
            IdempotencyKey.endpoint == self.endpoint,
            IdempotencyKey.idempotency_key == self.key,
        )

    async def _claim(self, db: AsyncSession, user_id: UUID, request_hash: str) -> bool:
        expired = IdempotencyKey.created_at < func.now() - RETENTION
        await db.execute(delete(IdempotencyKey).where(*self._match(user_id), expired))
        inserted = await db.scalar(
            insert(IdempotencyKey)
            .values(
                user_id=user_id,
                endpoint=self.endpoint,
                idempotency_key=self.key,
                request_hash=request_hash,
            )
            .on_conflict_do_nothing()
            .returning(IdempotencyKey.idempotency_key)
        )
        return inserted is not None

    async def _replay(self, db: AsyncSession, principal: Principal, request_hash: str) -> Response:
        row = await db.scalar(select(IdempotencyKey).where(*self._match(principal.user_id)))
        if row is None or row.response_status is None or row.response_body_encrypted is None:
            raise AppError(ErrorCode.COMMON_409)
        if row.request_hash != request_hash:
            detail = Detail(
                "Idempotency-Key này đã dùng cho một nội dung khác.",
                field="Idempotency-Key",
                code="KEY_REUSED",
            )
            raise AppError(ErrorCode.COMMON_409, [detail])
        saved = self.cipher.decrypt_json(
            row.response_body_encrypted,
            table=_TABLE,
            column=_COLUMN,
            record_id=self._record(principal),
        )
        return _json(row.response_status, saved["body"], saved["headers"])


def _json(status: int, body: str, headers: dict[str, str]) -> Response:
    return Response(body, status, headers=headers, media_type="application/json")


def _idempotency(
    request: Request, idempotency_key: Annotated[UUID, Header(alias="Idempotency-Key")]
) -> Idempotency:
    route = request.scope["route"]
    return Idempotency(
        key=idempotency_key,
        endpoint=f"{request.method} {route.path}"[:120],
        path_params=dict(request.path_params),
        cipher=request.app.state.cipher,
    )


IdempotencyHeader = Annotated[Idempotency, Depends(_idempotency)]


async def purge_expired(db: AsyncSession) -> int:
    async with unit_of_work(db):
        result = await db.execute(
            delete(IdempotencyKey).where(IdempotencyKey.created_at < func.now() - RETENTION)
        )
    return result.rowcount  # type: ignore[attr-defined, no-any-return]
