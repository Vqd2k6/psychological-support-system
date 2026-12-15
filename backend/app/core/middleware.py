"""Middleware ASGI: request-id, log truy cập, no-store, giới hạn kích thước body."""

import re
import time
from uuid import uuid4

from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import ErrorCode, error_json
from app.core.logging import get_logger, request_id_var

log = get_logger("app.access")

_REQUEST_ID = re.compile(rb"^[A-Za-z0-9-]{8,64}$")
MEBIBYTE = 1024 * 1024
DEFAULT_BODY_LIMIT = 1 * MEBIBYTE
# Dư 1 MB cho phần khung multipart; giới hạn 10 MB của chính tệp được kiểm ở service.
UPLOAD_BODY_LIMIT = 11 * MEBIBYTE
UPLOAD_PATHS = frozenset({"/api/v1/admin/user-imports", "/api/v1/games/dear-little-me/images"})


class RequestContextMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = dict(scope["headers"])
        incoming = headers.get(b"x-request-id", b"")
        request_id = incoming.decode() if _REQUEST_ID.match(incoming) else str(uuid4())
        token = request_id_var.set(request_id)
        started = time.perf_counter()
        status = 500
        response_started = False

        async def send_with_headers(message: Message) -> None:
            nonlocal status, response_started
            if message["type"] == "http.response.start":
                response_started = True
                status = message["status"]
                message["headers"] = [
                    *message.get("headers", []),
                    (b"x-request-id", request_id.encode()),
                    (b"cache-control", b"no-store"),
                ]
            await send(message)

        limited = _limit_body(scope, receive)
        try:
            await self.app(scope, limited, send_with_headers)
        except Exception as exc:
            log.exception("unhandled_error", extra={"error_type": type(exc).__name__})
            if response_started:
                raise
            await error_json(ErrorCode.COMMON_500)(scope, receive, send_with_headers)
        finally:
            route = scope.get("route")
            log.info(
                "request",
                extra={
                    "method": scope["method"],
                    # Chỉ ghi mẫu đường dẫn. Đường dẫn thật có id của người dùng.
                    "route": getattr(route, "path", "(không khớp)"),
                    "status": status,
                    "duration_ms": round((time.perf_counter() - started) * 1000, 1),
                },
            )
            request_id_var.reset(token)


def _limit_body(scope: Scope, receive: Receive) -> Receive:
    limit = UPLOAD_BODY_LIMIT if scope["path"] in UPLOAD_PATHS else DEFAULT_BODY_LIMIT
    received = 0

    async def wrapped() -> Message:
        nonlocal received
        message = await receive()
        if message["type"] == "http.request":
            received += len(message.get("body", b""))
            if received > limit:
                raise HTTPException(413)
        return message

    return wrapped
