from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response

from app.core.auth import Principal, Role, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.idempotency import IdempotencyHeader
from app.core.pagination import PageQuery, page_envelope
from app.core.schemas import Envelope, PageEnvelope
from app.modules.games.schemas import (
    AdminFortuneQuote,
    Certificate,
    CreateFortuneQuote,
    FortuneQuoteOut,
    FortuneQuoteQuery,
    GamePlayRequest,
    RelaxCertificateRequest,
    UpdateFortuneQuote,
)
from app.modules.games.service import GamesService

router = APIRouter()
Employee = Annotated[Principal, Depends(require(Role.EMPLOYEE))]
Admin = Annotated[Principal, Depends(require(Role.ADMIN))]


def _games(request: Request) -> GamesService:
    service: GamesService = request.app.state.games
    return service


Games = Annotated[GamesService, Depends(_games)]


@router.get(
    "/relax/certificates",
    tags=["Games"],
    operation_id="getRelaxCertificates",
    responses=error_responses(401, 403, 422),
)
async def list_certificates(
    actor: Employee, db: DbSession, games: Games, query: Annotated[PageQuery, Query()]
) -> PageEnvelope[Certificate]:
    page = await games.certificates(db, actor.user_id, query)
    return page_envelope(page.items, page.total, query)


@router.post(
    "/relax/certificates",
    tags=["Games"],
    operation_id="postRelaxCertificates",
    status_code=201,
    response_model=Envelope[Certificate],
    responses={
        200: {"model": Envelope[Certificate], "description": "Đã có chứng chỉ trong hôm nay"},
        **error_responses(400, 401, 403, 409, 422),
    },
)
async def complete_relax(
    actor: Employee,
    db: DbSession,
    games: Games,
    idempotency: IdempotencyHeader,
    body: RelaxCertificateRequest,
) -> Response:
    created = False

    async def action() -> Certificate:
        nonlocal created
        certificate, created = await games.complete_relax(db, actor.user_id, body.activity_type)
        return certificate

    return await idempotency.create(db, actor, body, action, status=lambda: 201 if created else 200)


@router.delete(
    "/relax/certificates",
    tags=["Games"],
    operation_id="deleteRelaxCertificates",
    status_code=204,
    responses=error_responses(401, 403),
)
async def delete_certificates(actor: Employee, db: DbSession, games: Games) -> None:
    await games.delete_certificates(db, actor.user_id)


@router.post(
    "/games/plays",
    tags=["Games"],
    operation_id="postGamesPlays",
    status_code=204,
    responses=error_responses(400, 401, 403, 422),
)
async def record_play(actor: Employee, db: DbSession, games: Games, body: GamePlayRequest) -> None:
    await games.record_play(db, actor.user_id, body.game)


@router.get(
    "/games/fortune/quotes",
    tags=["Games"],
    operation_id="getGamesFortuneQuotes",
    responses=error_responses(401, 403),
)
async def fortune_quotes(
    _: Employee, db: DbSession, games: Games
) -> Envelope[list[FortuneQuoteOut]]:
    return Envelope(data=await games.fortune_quotes(db))


@router.get(
    "/admin/fortune-quotes",
    tags=["Admin"],
    operation_id="getAdminFortuneQuotes",
    responses=error_responses(401, 403, 422),
)
async def list_quotes(
    _: Admin, db: DbSession, games: Games, query: Annotated[FortuneQuoteQuery, Query()]
) -> PageEnvelope[AdminFortuneQuote]:
    page = await games.list_quotes(db, query)
    return page_envelope(page.items, page.total, query)


@router.post(
    "/admin/fortune-quotes",
    tags=["Admin"],
    operation_id="postAdminFortuneQuotes",
    status_code=201,
    response_model=Envelope[AdminFortuneQuote],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def create_quote(
    actor: Admin,
    db: DbSession,
    games: Games,
    idempotency: IdempotencyHeader,
    body: CreateFortuneQuote,
) -> Response:
    return await idempotency.create(db, actor, body, lambda: games.create_quote(db, actor, body))


@router.patch(
    "/admin/fortune-quotes/{id}",
    tags=["Admin"],
    operation_id="patchAdminFortuneQuotesById",
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def update_quote(
    actor: Admin, db: DbSession, games: Games, id: UUID, body: UpdateFortuneQuote
) -> Envelope[AdminFortuneQuote]:
    return Envelope(data=await games.update_quote(db, actor, id, body))
