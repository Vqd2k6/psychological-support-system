from functools import partial
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse

from app.core.auth import Authenticator, Principal, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.pagination import PageQuery
from app.core.schemas import Envelope, PageMeta
from app.modules.notifications import service, stream
from app.modules.notifications.schemas import (
    BatchResult,
    MarkBatchRead,
    NotificationList,
    NotificationOut,
    NotificationPage,
    SetRead,
)

router = APIRouter()
CurrentUser = Annotated[Principal, Depends(require())]


@router.get(
    "/notifications/stream",
    tags=["Notifications"],
    operation_id="getNotificationsStream",
    response_class=StreamingResponse,
    responses=error_responses(401, 403),
)
async def stream_notifications(user: CurrentUser, request: Request) -> StreamingResponse:
    # Không dùng DbSession: luồng mở lâu, chỉ giữ kết nối DB trong lúc đọc.
    state = request.app.state
    authenticator: Authenticator = state.authenticator
    events = stream.events(
        state.session_factory,
        state.notification_bus,
        user.user_id,
        partial(authenticator.is_active, user.session_id),
        state.settings.sse_heartbeat_seconds,
    )
    # Báo Nginx không gom bộ đệm; `no-store` do middleware thêm.
    return StreamingResponse(
        events, media_type="text/event-stream", headers={"X-Accel-Buffering": "no"}
    )


@router.get(
    "/notifications",
    tags=["Notifications"],
    operation_id="getNotifications",
    responses=error_responses(401, 403, 422),
)
async def get_notifications(
    user: CurrentUser, db: DbSession, query: Annotated[PageQuery, Query()]
) -> NotificationList:
    page, unread = await service.list_notifications(db, user.user_id, query)
    return NotificationList(
        data=NotificationPage(items=page.items, unread_count=unread),
        meta=PageMeta(page=query.page, limit=query.limit, total=page.total),
    )


# Phải khai báo trước `/notifications/{id}` để "batch" không bị đọc thành id.
@router.patch(
    "/notifications/batch",
    tags=["Notifications"],
    operation_id="patchNotificationsBatch",
    responses=error_responses(400, 401, 403, 422),
)
async def patch_notifications_batch(
    user: CurrentUser, db: DbSession, body: MarkBatchRead
) -> Envelope[BatchResult]:
    ids = body.ids if "ids" in body.model_fields_set else None
    updated = await service.mark_batch_read(db, user.user_id, ids)
    return Envelope(data=BatchResult(updated_count=updated))


@router.patch(
    "/notifications/{id}",
    tags=["Notifications"],
    operation_id="patchNotificationsById",
    responses=error_responses(400, 401, 403, 422),
)
async def patch_notification(
    user: CurrentUser, db: DbSession, id: UUID, body: SetRead
) -> Envelope[NotificationOut]:
    return Envelope(data=await service.set_read(db, user.user_id, id, body.is_read))
