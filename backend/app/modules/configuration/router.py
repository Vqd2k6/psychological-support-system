from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query, Response

from app.core.auth import Principal, Role, public, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.idempotency import IdempotencyHeader
from app.core.pagination import PageQuery, page_envelope
from app.core.ratelimit import limit_by_ip
from app.core.schemas import Envelope, PageEnvelope
from app.modules.configuration import service
from app.modules.configuration.schemas import (
    ChatQuickPrompt,
    ConfigItem,
    ConfigQuery,
    CreateHotline,
    CreateQuickPrompt,
    Hotline,
    HotlineQuery,
    PublicHotlines,
    QuickPromptOut,
    QuickPromptQuery,
    ReplaceConfig,
    UpdateHotline,
    UpdateQuickPrompt,
)

router = APIRouter()
Admin = Annotated[Principal, Depends(require(Role.ADMIN))]
Employee = Annotated[Principal, Depends(require(Role.EMPLOYEE))]


@router.get(
    "/public/sos-hotlines",
    tags=["Public"],
    operation_id="getPublicSosHotlines",
    responses=error_responses(429),
    # Redis hỏng cũng không được chặn màn hình SOS.
    dependencies=[
        Depends(public()),
        Depends(limit_by_ip("hotlines", limit=600, window=60, fail_open=True)),
    ],
)
async def get_public_hotlines(db: DbSession) -> Envelope[PublicHotlines]:
    return Envelope(data=await service.public_hotlines(db))


@router.get(
    "/admin/system-configs",
    tags=["Admin"],
    operation_id="listSystemConfigs",
    responses=error_responses(401, 403, 422),
)
async def list_configs(
    _: Admin, db: DbSession, query: Annotated[ConfigQuery, Query()]
) -> PageEnvelope[ConfigItem]:
    page = await service.list_configs(db, query)
    return page_envelope(page.items, page.total, query)


@router.put(
    "/admin/system-configs/{key}",
    tags=["Admin"],
    operation_id="replaceSystemConfig",
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def replace_config(
    actor: Admin,
    db: DbSession,
    key: Annotated[str, Path(pattern=r"^[a-z0-9_]+$")],
    body: ReplaceConfig,
) -> Envelope[ConfigItem]:
    return Envelope(data=await service.replace_config(db, actor, key, body))


@router.get(
    "/admin/sos-hotlines",
    tags=["Admin"],
    operation_id="listSosHotlines",
    responses=error_responses(401, 403, 422),
)
async def list_hotlines(
    _: Admin, db: DbSession, query: Annotated[HotlineQuery, Query()]
) -> PageEnvelope[Hotline]:
    page = await service.list_hotlines(db, query)
    return page_envelope(page.items, page.total, query)


@router.post(
    "/admin/sos-hotlines",
    tags=["Admin"],
    operation_id="createSosHotline",
    status_code=201,
    response_model=Envelope[Hotline],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def create_hotline(
    actor: Admin, db: DbSession, idempotency: IdempotencyHeader, body: CreateHotline
) -> Response:
    return await idempotency.create(
        db, actor, body, lambda: service.create_hotline(db, actor, body)
    )


@router.patch(
    "/admin/sos-hotlines/{id}",
    tags=["Admin"],
    operation_id="updateSosHotline",
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def update_hotline(
    actor: Admin, db: DbSession, id: UUID, body: UpdateHotline
) -> Envelope[Hotline]:
    return Envelope(data=await service.update_hotline(db, actor, id, body))


@router.get(
    "/admin/quick-prompts",
    tags=["Admin"],
    operation_id="listQuickPrompts",
    responses=error_responses(401, 403, 422),
)
async def list_quick_prompts(
    _: Admin, db: DbSession, query: Annotated[QuickPromptQuery, Query()]
) -> PageEnvelope[QuickPromptOut]:
    page = await service.list_quick_prompts(db, query)
    return page_envelope(page.items, page.total, query)


@router.post(
    "/admin/quick-prompts",
    tags=["Admin"],
    operation_id="createQuickPrompt",
    status_code=201,
    response_model=Envelope[QuickPromptOut],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def create_quick_prompt(
    actor: Admin, db: DbSession, idempotency: IdempotencyHeader, body: CreateQuickPrompt
) -> Response:
    return await idempotency.create(
        db, actor, body, lambda: service.create_quick_prompt(db, actor, body)
    )


@router.patch(
    "/admin/quick-prompts/{id}",
    tags=["Admin"],
    operation_id="updateQuickPrompt",
    responses=error_responses(400, 401, 403, 404, 422),
)
async def update_quick_prompt(
    actor: Admin, db: DbSession, id: UUID, body: UpdateQuickPrompt
) -> Envelope[QuickPromptOut]:
    return Envelope(data=await service.update_quick_prompt(db, actor, id, body))


@router.get(
    "/chat/quick-prompts",
    tags=["Employee"],
    operation_id="getChatQuickPrompts",
    responses=error_responses(401, 403, 422),
)
async def get_chat_quick_prompts(
    _: Employee, db: DbSession, query: Annotated[PageQuery, Query()]
) -> PageEnvelope[ChatQuickPrompt]:
    page = await service.chat_quick_prompts(db, query)
    return page_envelope(page.items, page.total, query)
