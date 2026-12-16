from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response

from app.core.auth import Principal, Role, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.idempotency import IdempotencyHeader
from app.core.pagination import PageQuery, page_envelope
from app.core.schemas import Envelope, PageEnvelope
from app.modules.games.dear_little_me import DearLittleMe, read_upload
from app.modules.games.schemas import (
    AdminFortuneQuote,
    Certificate,
    CreateFortuneQuote,
    DearLittleMeConsent,
    DearLittleMeConsentRequest,
    DearLittleMeQuota,
    DearLittleMeResult,
    FlowerCreate,
    FortuneQuoteOut,
    FortuneQuoteQuery,
    GamePlayRequest,
    GardenFlower,
    GardenStats,
    Heart,
    InboxQuery,
    InboxReply,
    MyFlower,
    MyPick,
    Reef,
    RelaxCertificateRequest,
    ReplyCreate,
    ReportCreate,
    ReportReceipt,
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


def _dear_little_me(request: Request) -> DearLittleMe:
    service: GamesService = request.app.state.games
    return service.dear_little_me


Dlm = Annotated[DearLittleMe, Depends(_dear_little_me)]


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


# ---- Khu vườn bí mật (FR-GAME-04) ----

GARDEN = "/games/secret-garden"


@router.get(
    f"{GARDEN}/stats",
    tags=["Games"],
    operation_id="getGamesSecretGardenStats",
    responses=error_responses(401, 403),
)
async def garden_stats(actor: Employee, db: DbSession, games: Games) -> Envelope[GardenStats]:
    return Envelope(data=await games.garden.stats(db, actor.user_id))


@router.post(
    f"{GARDEN}/flowers",
    tags=["Games"],
    operation_id="postGamesSecretGardenFlowers",
    status_code=201,
    response_model=Envelope[MyFlower],
    responses=error_responses(400, 401, 403, 409, 422, 429),
)
async def plant_flower(
    actor: Employee,
    db: DbSession,
    games: Games,
    idempotency: IdempotencyHeader,
    body: FlowerCreate,
) -> Response:
    return await idempotency.create(
        db, actor, body, lambda: games.garden.plant(db, actor.user_id, body)
    )


@router.get(
    f"{GARDEN}/reef",
    tags=["Games"],
    operation_id="getGamesSecretGardenReef",
    responses=error_responses(401, 403),
)
async def garden_reef(actor: Employee, db: DbSession, games: Games) -> Envelope[Reef]:
    return Envelope(data=await games.garden.reef(db, actor.user_id))


@router.post(
    f"{GARDEN}/flowers/{{id}}/pick",
    tags=["Games"],
    operation_id="postGamesSecretGardenFlowersByIdPick",
    responses=error_responses(401, 403, 404, 422, 429),
)
async def pick_flower(
    actor: Employee, db: DbSession, games: Games, id: UUID
) -> Envelope[GardenFlower]:
    return Envelope(data=await games.garden.pick(db, actor.user_id, id))


@router.get(
    f"{GARDEN}/my-picks",
    tags=["Games"],
    operation_id="getGamesSecretGardenMyPicks",
    responses=error_responses(401, 403, 422),
)
async def my_picks(
    actor: Employee, db: DbSession, games: Games, query: Annotated[PageQuery, Query()]
) -> PageEnvelope[MyPick]:
    page = await games.garden.my_picks(db, actor.user_id, query)
    return page_envelope(page.items, page.total, query)


@router.get(
    f"{GARDEN}/my-flowers",
    tags=["Games"],
    operation_id="getGamesSecretGardenMyFlowers",
    responses=error_responses(401, 403, 422),
)
async def my_flowers(
    actor: Employee, db: DbSession, games: Games, query: Annotated[PageQuery, Query()]
) -> PageEnvelope[MyFlower]:
    page = await games.garden.my_flowers(db, actor.user_id, query)
    return page_envelope(page.items, page.total, query)


@router.get(
    f"{GARDEN}/my-inbox",
    tags=["Games"],
    operation_id="getGamesSecretGardenMyInbox",
    responses=error_responses(401, 403, 422),
)
async def my_inbox(
    actor: Employee, db: DbSession, games: Games, query: Annotated[InboxQuery, Query()]
) -> PageEnvelope[InboxReply]:
    page = await games.garden.inbox(db, actor.user_id, query)
    return page_envelope(page.items, page.total, query)


@router.delete(
    f"{GARDEN}/flowers/{{id}}",
    tags=["Games"],
    operation_id="deleteGamesSecretGardenFlowersById",
    status_code=204,
    responses=error_responses(401, 403, 404, 422),
)
async def delete_flower(actor: Employee, db: DbSession, games: Games, id: UUID) -> None:
    await games.garden.delete_flower(db, actor.user_id, id)


@router.put(
    f"{GARDEN}/flowers/{{id}}/heart",
    tags=["Games"],
    operation_id="putGamesSecretGardenFlowersByIdHeart",
    responses=error_responses(401, 403, 404, 422),
)
async def add_heart(actor: Employee, db: DbSession, games: Games, id: UUID) -> Envelope[Heart]:
    return Envelope(data=await games.garden.heart(db, actor.user_id, id, on=True))


@router.delete(
    f"{GARDEN}/flowers/{{id}}/heart",
    tags=["Games"],
    operation_id="deleteGamesSecretGardenFlowersByIdHeart",
    responses=error_responses(401, 403, 404, 422),
)
async def remove_heart(actor: Employee, db: DbSession, games: Games, id: UUID) -> Envelope[Heart]:
    return Envelope(data=await games.garden.heart(db, actor.user_id, id, on=False))


@router.post(
    f"{GARDEN}/flowers/{{id}}/replies",
    tags=["Games"],
    operation_id="postGamesSecretGardenFlowersByIdReplies",
    status_code=201,
    response_model=Envelope[InboxReply],
    responses=error_responses(400, 401, 403, 404, 409, 422, 429),
)
async def reply_to_flower(
    actor: Employee,
    db: DbSession,
    games: Games,
    idempotency: IdempotencyHeader,
    id: UUID,
    body: ReplyCreate,
) -> Response:
    return await idempotency.create(
        db, actor, body, lambda: games.garden.reply(db, actor.user_id, id, body)
    )


@router.post(
    f"{GARDEN}/reports",
    tags=["Games"],
    operation_id="postGamesSecretGardenReports",
    status_code=201,
    response_model=Envelope[ReportReceipt],
    responses={
        200: {"model": Envelope[ReportReceipt], "description": "Đã báo cáo mục này trước đó"},
        **error_responses(400, 401, 403, 404, 409, 422),
    },
)
async def report(
    actor: Employee,
    db: DbSession,
    games: Games,
    idempotency: IdempotencyHeader,
    body: ReportCreate,
) -> Response:
    created = False

    async def action() -> ReportReceipt:
        nonlocal created
        receipt, created = await games.garden.report(db, actor.user_id, body)
        return receipt

    return await idempotency.create(db, actor, body, action, status=lambda: 201 if created else 200)


# ---- Dear Little Me ----

DLM = "/games/dear-little-me"
# Thân request được đọc thẳng (xem `read_upload`), nên khai báo tay cho OpenAPI.
_UPLOAD: dict[str, Any] = {
    "requestBody": {
        "required": True,
        "content": {
            "multipart/form-data": {
                "schema": {
                    "type": "object",
                    "required": ["image"],
                    "properties": {"image": {"type": "string", "format": "binary"}},
                }
            }
        },
    }
}


@router.put(
    f"{DLM}/consent",
    tags=["Games"],
    operation_id="putGamesDearLittleMeConsent",
    responses=error_responses(400, 401, 403, 409, 422),
)
async def give_image_consent(
    actor: Employee, db: DbSession, dlm: Dlm, body: DearLittleMeConsentRequest
) -> Envelope[DearLittleMeConsent]:
    return Envelope(data=await dlm.give_consent(db, actor.user_id, body.version))


@router.delete(
    f"{DLM}/consent",
    tags=["Games"],
    operation_id="deleteGamesDearLittleMeConsent",
    status_code=204,
    responses=error_responses(401, 403),
)
async def withdraw_image_consent(actor: Employee, db: DbSession, dlm: Dlm) -> None:
    await dlm.withdraw_consent(db, actor.user_id)


@router.get(
    f"{DLM}/quota",
    tags=["Games"],
    operation_id="getGamesDearLittleMeQuota",
    responses=error_responses(401, 403),
)
async def image_quota(actor: Employee, db: DbSession, dlm: Dlm) -> Envelope[DearLittleMeQuota]:
    return Envelope(data=await dlm.quota(db, actor.user_id))


@router.post(
    f"{DLM}/images",
    tags=["Games"],
    operation_id="postGamesDearLittleMeImages",
    status_code=201,
    response_model=Envelope[DearLittleMeResult],
    responses=error_responses(400, 401, 403, 409, 413, 422, 429, 503),
    openapi_extra=_UPLOAD,
)
async def generate_image(
    actor: Employee,
    db: DbSession,
    dlm: Dlm,
    idempotency: IdempotencyHeader,
    request: Request,
) -> Response:
    image = read_upload(await request.body(), request.headers.get("content-type"))
    return await dlm.generate(db, actor, idempotency, image, request.is_disconnected)


@router.get(
    f"{DLM}/images/{{id}}",
    tags=["Games"],
    operation_id="getGamesDearLittleMeImagesById",
    response_class=Response,
    responses={
        200: {"content": {"image/png": {"schema": {"type": "string", "format": "binary"}}}},
        **error_responses(401, 403, 404, 422),
    },
)
async def download_image(
    actor: Employee,
    dlm: Dlm,
    id: UUID,
    exp: Annotated[int, Query()],
    sig: Annotated[str, Query(max_length=128)],
) -> Response:
    image = await dlm.image(actor.user_id, id, exp, sig)
    # `Cache-Control: no-store` do middleware gắn cho mọi phản hồi API.
    return Response(image, media_type="image/png")


@router.delete(
    f"{DLM}/images/{{id}}",
    tags=["Games"],
    operation_id="deleteGamesDearLittleMeImagesById",
    status_code=204,
    responses=error_responses(401, 403, 422),
)
async def discard_image(actor: Employee, dlm: Dlm, id: UUID) -> None:
    await dlm.discard(actor.user_id, id)
