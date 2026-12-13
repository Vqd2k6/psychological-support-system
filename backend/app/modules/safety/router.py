from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response

from app.core.auth import Principal, Role, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.idempotency import IdempotencyHeader
from app.core.pagination import PageQuery, page_envelope
from app.core.schemas import Envelope, PageEnvelope
from app.modules.safety import service
from app.modules.safety.schemas import (
    AdminSosEscalation,
    BannedKeywordOut,
    BannedKeywordQuery,
    CreateBannedKeyword,
    SosDetail,
    SosOutcomeRequest,
    SosQuery,
    SosSummary,
    UpdateBannedKeyword,
)
from app.modules.safety.sos import SosService

router = APIRouter()
Admin = Annotated[Principal, Depends(require(Role.ADMIN))]
Psychologist = Annotated[Principal, Depends(require(Role.PSYCHOLOGIST))]


def _sos(request: Request) -> SosService:
    service: SosService = request.app.state.sos
    return service


Sos = Annotated[SosService, Depends(_sos)]


@router.get(
    "/admin/banned-keywords",
    tags=["Admin"],
    operation_id="listBannedKeywords",
    responses=error_responses(401, 403, 422),
)
async def list_banned_keywords(
    _: Admin, db: DbSession, query: Annotated[BannedKeywordQuery, Query()]
) -> PageEnvelope[BannedKeywordOut]:
    page = await service.list_keywords(db, query)
    return page_envelope(page.items, page.total, query)


@router.post(
    "/admin/banned-keywords",
    tags=["Admin"],
    operation_id="createBannedKeyword",
    status_code=201,
    response_model=Envelope[BannedKeywordOut],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def create_banned_keyword(
    actor: Admin, db: DbSession, idempotency: IdempotencyHeader, body: CreateBannedKeyword
) -> Response:
    return await idempotency.create(
        db, actor, body, lambda: service.create_keyword(db, actor, body)
    )


@router.patch(
    "/admin/banned-keywords/{id}",
    tags=["Admin"],
    operation_id="updateBannedKeyword",
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def update_banned_keyword(
    actor: Admin, db: DbSession, id: UUID, body: UpdateBannedKeyword
) -> Envelope[BannedKeywordOut]:
    return Envelope(data=await service.update_keyword(db, actor, id, body))


@router.get(
    "/psychologist/sos-escalations",
    tags=["Psychologist"],
    operation_id="listPsychologistSosEscalations",
    responses=error_responses(401, 403, 422),
)
async def list_psychologist_escalations(
    actor: Psychologist, db: DbSession, sos: Sos, query: Annotated[SosQuery, Query()]
) -> PageEnvelope[SosSummary]:
    page = await sos.list_for(db, actor.user_id, query)
    return page_envelope(page.items, page.total, query)


@router.get(
    "/psychologist/sos-escalations/{id}",
    tags=["Psychologist"],
    operation_id="getPsychologistSosEscalationsById",
    responses=error_responses(401, 403, 422),
)
async def get_psychologist_escalation(
    actor: Psychologist, db: DbSession, sos: Sos, id: UUID
) -> Envelope[SosDetail]:
    return Envelope(data=await sos.detail(db, actor.user_id, id))


@router.post(
    "/psychologist/sos-escalations/{id}/accept",
    tags=["Psychologist"],
    operation_id="postPsychologistSosEscalationsByIdAccept",
    responses=error_responses(401, 403, 409, 422),
)
async def accept_escalation(
    actor: Psychologist, db: DbSession, sos: Sos, id: UUID
) -> Envelope[SosDetail]:
    return Envelope(data=await sos.accept(db, actor.user_id, id))


@router.put(
    "/psychologist/sos-escalations/{id}/outcome",
    tags=["Psychologist"],
    operation_id="putPsychologistSosEscalationsByIdOutcome",
    responses=error_responses(400, 401, 403, 409, 422),
)
async def conclude_escalation(
    actor: Psychologist, db: DbSession, sos: Sos, id: UUID, body: SosOutcomeRequest
) -> Envelope[SosDetail]:
    return Envelope(data=await sos.conclude(db, actor.user_id, id, body.outcome))


@router.get(
    "/admin/sos-escalations",
    tags=["Admin"],
    operation_id="listAdminSosEscalations",
    responses=error_responses(401, 403, 422),
)
async def list_admin_escalations(
    _: Admin, db: DbSession, sos: Sos, query: Annotated[PageQuery, Query()]
) -> PageEnvelope[AdminSosEscalation]:
    page = await sos.list_admin(db, query)
    return page_envelope(page.items, page.total, query)
