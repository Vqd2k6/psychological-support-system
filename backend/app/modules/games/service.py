from datetime import date
from uuid import NAMESPACE_URL, UUID, uuid4, uuid5
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Principal
from app.core.clock import Clock
from app.core.db import unit_of_work
from app.core.errors import AppError, ErrorCode
from app.core.pagination import Page, PageQuery
from app.modules.analytics.public import Analytics, StatEventType
from app.modules.audit.public import AuditAction, record
from app.modules.games import dlm_repository, repository
from app.modules.games.dear_little_me import DearLittleMe
from app.modules.games.garden import Garden, wipe_garden
from app.modules.games.models import FortuneQuote
from app.modules.games.quotes import DEFAULT_QUOTES
from app.modules.games.schemas import (
    AdminFortuneQuote,
    Certificate,
    CreateFortuneQuote,
    FortuneQuoteOut,
    FortuneQuoteQuery,
    Game,
    RelaxActivity,
    UpdateFortuneQuote,
)
from app.modules.identity.public import Accounts

_TIMEZONE = ZoneInfo("Asia/Ho_Chi_Minh")


class GamesService:
    def __init__(
        self,
        *,
        accounts: Accounts,
        analytics: Analytics,
        clock: Clock,
        dear_little_me: DearLittleMe,
    ) -> None:
        self._accounts = accounts
        self._analytics = analytics
        self._clock = clock
        self.garden = Garden(clock)
        self.dear_little_me = dear_little_me

    def _today(self) -> date:
        return self._clock.now().astimezone(_TIMEZONE).date()

    async def certificates(
        self, db: AsyncSession, user_id: UUID, page: PageQuery
    ) -> Page[Certificate]:
        rows = await repository.list_certificates(db, user_id, page)
        return Page([Certificate.model_validate(row) for row in rows.items], rows.total)

    async def complete_relax(
        self, db: AsyncSession, user_id: UUID, activity: RelaxActivity
    ) -> tuple[Certificate, bool]:
        """Trả chứng chỉ của bài này trong hôm nay và cho biết có phải vừa cấp không."""
        today = self._today()
        async with unit_of_work(db):
            row = await repository.add_certificate(db, user_id, activity, today)
            created = row is not None
            if row is None:
                row = await repository.get_certificate(db, user_id, activity, today)
            else:
                await self._count(
                    db, user_id, StatEventType.RELAX_DONE, {"activityType": activity.value}
                )
            if row is None:
                raise AppError(ErrorCode.COMMON_409)
        return Certificate.model_validate(row), created

    async def delete_certificates(self, db: AsyncSession, user_id: UUID) -> None:
        async with unit_of_work(db):
            await repository.delete_certificates(db, user_id)

    async def record_play(self, db: AsyncSession, user_id: UUID, game: Game) -> None:
        async with unit_of_work(db):
            await self._count(db, user_id, StatEventType.GAME_PLAYED, {"gameCode": game.value})

    # ---- câu luận quẻ ----

    async def fortune_quotes(self, db: AsyncSession) -> list[FortuneQuoteOut]:
        return [FortuneQuoteOut.model_validate(row) for row in await repository.active_quotes(db)]

    async def list_quotes(
        self, db: AsyncSession, query: FortuneQuoteQuery
    ) -> Page[AdminFortuneQuote]:
        page = await repository.list_quotes(
            db, query, group_number=query.group_number, is_active=query.is_active
        )
        return Page([AdminFortuneQuote.model_validate(row) for row in page.items], page.total)

    async def create_quote(
        self, db: AsyncSession, actor: Principal, body: CreateFortuneQuote
    ) -> AdminFortuneQuote:
        now = self._clock.now()
        async with unit_of_work(db):
            quote = FortuneQuote(
                id=uuid4(), is_active=True, created_at=now, updated_at=now, **body.model_dump()
            )
            db.add(quote)
            record(
                db,
                AuditAction.FORTUNE_QUOTE_CREATED,
                actor_id=actor.user_id,
                metadata={"quoteId": str(quote.id), "groupNumber": quote.group_number},
            )
        return AdminFortuneQuote.model_validate(quote)

    async def update_quote(
        self, db: AsyncSession, actor: Principal, quote_id: UUID, body: UpdateFortuneQuote
    ) -> AdminFortuneQuote:
        async with unit_of_work(db):
            # Khóa mọi câu đang bật trước, để hai Quản trị không cùng lúc tắt hai câu cuối của nhóm.
            active = await repository.active_quotes(db, for_update=True)
            quote = await repository.get_quote(db, quote_id)
            if quote is None:
                raise AppError(ErrorCode.COMMON_404)
            changes = {
                name: value
                for name, value in body.changes().items()
                if getattr(quote, name) != value
            }
            leaves_group = changes.get("is_active") is False or "group_number" in changes
            others = any(
                row.group_number == quote.group_number and row.id != quote_id for row in active
            )
            if quote.is_active and leaves_group and not others:
                raise AppError(ErrorCode.GAME_010)
            for name, value in changes.items():
                setattr(quote, name, value)
            if changes:
                quote.updated_at = self._clock.now()
                record(
                    db,
                    AuditAction.FORTUNE_QUOTE_UPDATED,
                    actor_id=actor.user_id,
                    metadata={
                        "quoteId": str(quote_id),
                        "groupNumber": quote.group_number,
                        "fields": sorted(changes),
                    },
                )
        return AdminFortuneQuote.model_validate(quote)

    async def _count(
        self, db: AsyncSession, user_id: UUID, event: StatEventType, codes: dict[str, str]
    ) -> None:
        account = await self._accounts.find(db, user_id)
        if account is None:
            raise AppError(ErrorCode.COMMON_404)
        await self._analytics.record_once_today(
            db, event, employee_id=user_id, department_id=account.department_id, codes=codes
        )


async def wipe_user(db: AsyncSession, user_id: UUID) -> None:
    """Xóa dữ liệu thư giãn và trò chơi của người đã nghỉ việc (D13, D25)."""
    await repository.delete_certificates(db, user_id)
    await wipe_garden(db, user_id)
    await dlm_repository.delete_quotas(db, user_id)


async def seed_fortune_quotes(db: AsyncSession) -> None:
    """Chỉ thêm câu còn thiếu. Id suy từ câu gốc nên câu đã bị Quản trị sửa không bị nạp lại."""
    rows: list[dict[str, object]] = [
        {
            "id": uuid5(NAMESPACE_URL, f"workwell:fortune-quote:{group}:{content}"),
            "group_number": group,
            "content": content,
            "is_active": True,
        }
        for group, contents in DEFAULT_QUOTES.items()
        for content in contents
    ]
    async with unit_of_work(db):
        await repository.add_missing_quotes(db, rows)
