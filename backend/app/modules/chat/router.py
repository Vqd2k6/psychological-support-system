import json
from collections.abc import AsyncIterator
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import StreamingResponse

from app.core.auth import Principal, Role, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.idempotency import IdempotencyHeader
from app.core.pagination import page_envelope
from app.core.schemas import Envelope, PageEnvelope
from app.modules.chat.schemas import (
    ChatSessionDetail,
    ChatSessionOut,
    ChatSessionQuery,
    RenameChatSession,
    SendChatMessage,
    SubmitChatSession,
)
from app.modules.chat.service import ChatService, Event

router = APIRouter(prefix="/chat/sessions", tags=["Employee"])
Employee = Annotated[Principal, Depends(require(Role.EMPLOYEE))]


def _chat(request: Request) -> ChatService:
    service: ChatService = request.app.state.chat
    return service


Chat = Annotated[ChatService, Depends(_chat)]


async def _sse(events: AsyncIterator[Event]) -> AsyncIterator[str]:
    async for name, data in events:
        yield f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.get("", operation_id="getChatSessions", responses=error_responses(401, 403, 422))
async def list_sessions(
    actor: Employee, db: DbSession, chat: Chat, query: Annotated[ChatSessionQuery, Query()]
) -> PageEnvelope[ChatSessionOut]:
    page = await chat.list_sessions(db, actor.user_id, query)
    return page_envelope(page.items, page.total, query)


@router.post(
    "",
    operation_id="postChatSessions",
    status_code=201,
    response_model=Envelope[ChatSessionOut],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def create_session(
    actor: Employee, db: DbSession, chat: Chat, idempotency: IdempotencyHeader
) -> Response:
    return await idempotency.create(db, actor, None, lambda: chat.create_session(db, actor.user_id))


@router.get("/{id}", operation_id="getChatSessionsById", responses=error_responses(401, 403, 422))
async def get_session(
    actor: Employee, db: DbSession, chat: Chat, id: UUID
) -> Envelope[ChatSessionDetail]:
    return Envelope(data=await chat.get_session(db, actor.user_id, id))


@router.patch(
    "/{id}", operation_id="patchChatSessionsById", responses=error_responses(401, 403, 409, 422)
)
async def rename_session(
    actor: Employee, db: DbSession, chat: Chat, id: UUID, body: RenameChatSession
) -> Envelope[ChatSessionOut]:
    return Envelope(data=await chat.rename(db, actor.user_id, id, body.title))


@router.delete(
    "/{id}",
    operation_id="deleteChatSessionsById",
    status_code=204,
    responses=error_responses(401, 403, 409, 422),
)
async def delete_session(actor: Employee, db: DbSession, chat: Chat, id: UUID) -> Response:
    await chat.delete(db, actor.user_id, id)
    return Response(status_code=204)


@router.post(
    "/{id}/messages",
    operation_id="postChatSessionsByIdMessages",
    response_class=StreamingResponse,
    responses=error_responses(400, 401, 403, 409, 422, 429),
)
async def send_message(
    actor: Employee,
    db: DbSession,
    chat: Chat,
    id: UUID,
    body: SendChatMessage,
    idempotency: IdempotencyHeader,
) -> StreamingResponse:
    # Luồng SSE không dùng bảng idempotency: key là `client_key` của tin nhắn.
    events = await chat.send_message(db, actor.user_id, id, str(idempotency.key), body.content)
    return StreamingResponse(
        _sse(events),
        media_type="text/event-stream",
        # Báo Nginx không gom bộ đệm để chữ hiện dần.
        headers={"X-Accel-Buffering": "no"},  # `no-store` do middleware thêm cho mọi phản hồi
    )


@router.post(
    "/{id}/submit",
    operation_id="postChatSessionsByIdSubmit",
    responses=error_responses(400, 401, 403, 409, 422),
)
async def submit_session(
    actor: Employee, db: DbSession, chat: Chat, id: UUID, body: SubmitChatSession
) -> Envelope[ChatSessionOut]:
    return Envelope(data=await chat.submit(db, actor.user_id, id))


@router.post(
    "/{id}/retract",
    operation_id="postChatSessionsByIdRetract",
    responses=error_responses(401, 403, 409, 422),
)
async def retract_session(
    actor: Employee, db: DbSession, chat: Chat, id: UUID
) -> Envelope[ChatSessionOut]:
    return Envelope(data=await chat.retract(db, actor.user_id, id))
