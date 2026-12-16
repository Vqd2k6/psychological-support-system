"""Khu vườn bí mật (FR-GAME-04): lời nhắn ẩn danh, lời đáp, tim và kiểm duyệt bằng báo cáo.

Hoa nằm đúng chỗ người trồng thả trên rạn. Mỗi bông chỉ một người hái và đọc (D51).
Không response nào cho biết tác giả, người hái hay người báo cáo (NFR-SEC-09). Nội dung bài không
bao giờ ghi vào log hay audit. Bài bị bộ lọc chặn làm cả transaction rollback, nên không để lại dòng
nào.
"""

from dataclasses import dataclass
from datetime import datetime, time, timedelta
from uuid import NAMESPACE_URL, UUID, uuid4, uuid5
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.core.pagination import Page, PageQuery
from app.modules.configuration.public import garden_rules
from app.modules.games import garden_repository as repo
from app.modules.games.models import GardenFlower as FlowerRow
from app.modules.games.models import GardenReply, GardenReport, ReportRestriction
from app.modules.games.schemas import (
    FlowerCreate,
    FlowerType,
    GardenFlower,
    GardenPostStatus,
    GardenStats,
    Heart,
    InboxBox,
    InboxQuery,
    InboxReply,
    MyFlower,
    MyPick,
    Reef,
    ReefItem,
    ReplyCreate,
    ReportCreate,
    ReportReceipt,
    ReportTarget,
)
from app.modules.safety.public import Channel, scan

_TIMEZONE = ZoneInfo("Asia/Ho_Chi_Minh")
_EXCERPT = 60
# Số bông tối đa trên rạn mỗi lần tải: hoa của người khác và hoa của chính mình.
_REEF_OTHERS = 60
_REEF_MINE = 20


@dataclass(frozen=True, slots=True)
class _Seed:
    id: UUID
    flower_type: FlowerType
    content: str
    sample_reply: str
    x: float
    y: float


# Hoa mầm của hệ thống (docs/09 mục 2.6): vườn không bao giờ trống. Không nằm trong CSDL nên mọi
# thao tác ghi lên chúng đều trả 404.
SEED_FLOWERS = tuple(
    _Seed(uuid5(NAMESPACE_URL, f"workwell:seed-flower:{index}"), kind, content, reply, x, y)
    for index, (kind, content, reply, x, y) in enumerate(
        (
            (
                FlowerType.DAISY,
                "Hôm nay, nếu mọi thứ hơi nhiều, bạn có thể làm từng việc một.",
                "Cảm ơn bạn đã ghé vườn 🌿",
                0.09,
                0.55,
            ),
            (
                FlowerType.TULIP,
                "Một khoảng nghỉ ngắn cũng có chỗ trong lịch của bạn.",
                "Chúc bạn có một khoảng nghỉ dễ chịu.",
                0.16,
                0.2,
            ),
            (
                FlowerType.SUNFLOWER,
                "Mình vừa nhớ ra là đã lâu chưa đi bộ chỉ để ngắm cây.",
                "Cảm ơn bạn đã để lại một lời nhắn.",
                0.21,
                0.75,
            ),
        ),
        start=1,
    )
)


_LIMIT_MESSAGES = {
    "DAILY_LIMIT": "Bạn đã dùng hết lượt hôm nay. Hẹn gặp lại bạn vào ngày mai nhé!",
    "DAILY_PICK_LIMIT": "Hôm nay bạn đã hái đủ số hoa. Hẹn gặp lại bạn vào ngày mai nhé!",
    "ALREADY_REPLIED": "Bạn đã gửi lời đáp cho bông hoa này rồi.",
}


def _limit_reached(code: str) -> AppError:
    return AppError(ErrorCode.GAME_004, [Detail(_LIMIT_MESSAGES[code], code=code)])


def _excerpt(text: str) -> str:
    return text if len(text) <= _EXCERPT else text[: _EXCERPT - 1].rstrip() + "…"


class Garden:
    def __init__(self, clock: Clock) -> None:
        self._clock = clock

    def _day_start(self, now: datetime) -> datetime:
        """00:00 giờ Việt Nam của hôm nay: hạn mức ngày đặt lại từ đây."""
        return datetime.combine(now.astimezone(_TIMEZONE).date(), time(), _TIMEZONE)

    # ---- đọc ----

    async def stats(self, db: AsyncSession, user_id: UUID) -> GardenStats:
        now = self._clock.now()
        since = self._day_start(now)
        rules = await garden_rules(db)
        flowers = await repo.flowers_since(db, user_id, since)
        picks = await repo.picks_since(db, user_id, since)
        replies = await repo.replies_since(db, user_id, since)
        return GardenStats(
            blooming_count=await repo.blooming_count(db),
            flowers_left_today=max(rules.daily_flowers - flowers, 0),
            picks_left_today=max(rules.daily_picks - picks, 0),
            replies_left_today=max(rules.daily_replies - replies, 0),
            can_report=await repo.blocked_until(db, user_id, now) is None,
        )

    async def reef(self, db: AsyncSession, user_id: UUID) -> Reef:
        """Hoa trên rạn, chưa kèm lời nhắn. Rạn không còn bông nào để hái thì có hoa mầm."""
        others, mine = await repo.reef(db, user_id, others=_REEF_OTHERS, mine=_REEF_MINE)
        items = [_reef_item(flower, mine=False) for flower in others]
        items += [_reef_item(flower, mine=True) for flower in mine]
        if not others:
            items += [
                ReefItem(
                    id=seed.id,
                    flower_type=seed.flower_type,
                    x=seed.x,
                    y=seed.y,
                    mine=False,
                    is_seed=True,
                )
                for seed in SEED_FLOWERS
            ]
        return Reef(flowers=items)

    async def pick(self, db: AsyncSession, user_id: UUID, flower_id: UUID) -> GardenFlower:
        """Hái một bông: bông rời rạn với mọi người, chỉ người hái đọc được (D51).

        Hái lại bông mình đã hái trả về bông đó, không tốn thêm lượt. Hoa mầm không tốn lượt.
        """
        seed = next((seed for seed in SEED_FLOWERS if seed.id == flower_id), None)
        if seed is not None:
            return GardenFlower(
                id=seed.id,
                flower_type=seed.flower_type,
                content=seed.content,
                heart_count=0,
                liked_by_me=False,
                replied_by_me=False,
                is_seed=True,
                sample_reply=seed.sample_reply,
            )
        now = self._clock.now()
        async with unit_of_work(db):
            flower = await repo.picked_flower(db, flower_id, user_id)
            if flower is None:
                await repo.lock_user(db, user_id, "pick")
                rules = await garden_rules(db)
                if await repo.picks_since(db, user_id, self._day_start(now)) >= rules.daily_picks:
                    raise _limit_reached("DAILY_PICK_LIMIT")
                if not await repo.claim(db, flower_id, user_id, now):
                    raise AppError(ErrorCode.COMMON_404)
                flower = await repo.picked_flower(db, flower_id, user_id)
                if flower is None:
                    raise AppError(ErrorCode.COMMON_404)
            return GardenFlower(
                id=flower.id,
                flower_type=FlowerType(flower.flower_type),
                content=flower.content,
                heart_count=flower.heart_count,
                liked_by_me=await repo.liked(db, flower.id, user_id),
                replied_by_me=await repo.replied(db, flower.id, user_id),
                is_seed=False,
                sample_reply=None,
            )

    async def my_picks(self, db: AsyncSession, user_id: UUID, page: PageQuery) -> Page[MyPick]:
        rows = await repo.my_picks(db, user_id, page)
        picks = [_my_pick(flower, liked, replied) for flower, liked, replied in rows.items]
        return Page(picks, rows.total)

    async def my_flowers(self, db: AsyncSession, user_id: UUID, page: PageQuery) -> Page[MyFlower]:
        rows = await repo.my_flowers(db, user_id, page)
        return Page([_my_flower(flower, replies) for flower, replies in rows.items], rows.total)

    async def inbox(self, db: AsyncSession, user_id: UUID, query: InboxQuery) -> Page[InboxReply]:
        if query.box is InboxBox.RECEIVED:
            rows = await repo.received(db, user_id, query)
        else:
            rows = await repo.sent(db, user_id, query)
        return Page([_inbox_reply(reply, flower) for reply, flower in rows.items], rows.total)

    # ---- ghi ----

    async def plant(self, db: AsyncSession, user_id: UUID, body: FlowerCreate) -> MyFlower:
        now = self._clock.now()
        async with unit_of_work(db):
            # Bộ lọc chạy trước hạn mức: bài bị chặn không tốn lượt.
            await _screen(db, body.content)
            await repo.lock_user(db, user_id, "flower")
            rules = await garden_rules(db)
            if await repo.flowers_since(db, user_id, self._day_start(now)) >= rules.daily_flowers:
                raise _limit_reached("DAILY_LIMIT")
            flower = FlowerRow(
                id=uuid4(),
                author_id=user_id,
                flower_type=body.flower_type.value,
                content=body.content,
                heart_count=0,
                report_count=0,
                status=repo.VISIBLE,
                created_at=now,
                pos_x=body.x,
                pos_y=body.y,
                picked_by=None,
                picked_at=None,
            )
            await repo.add_flower(db, flower)
        return _my_flower(flower, 0)

    async def delete_flower(self, db: AsyncSession, user_id: UUID, flower_id: UUID) -> None:
        async with unit_of_work(db):
            flower = await repo.own_flower(db, flower_id, user_id)
            if flower is None:
                raise AppError(ErrorCode.COMMON_404)
            flower.status = repo.DELETED

    async def heart(self, db: AsyncSession, user_id: UUID, flower_id: UUID, *, on: bool) -> Heart:
        async with unit_of_work(db):
            if await repo.picked_flower(db, flower_id, user_id) is None:
                raise AppError(ErrorCode.COMMON_404)
            if on:
                await repo.add_heart(db, flower_id, user_id, self._clock.now())
            else:
                await repo.remove_heart(db, flower_id, user_id)
            count = await repo.heart_count(db, flower_id)
        return Heart(heart_count=count, liked_by_me=on)

    async def reply(
        self, db: AsyncSession, user_id: UUID, flower_id: UUID, body: ReplyCreate
    ) -> InboxReply:
        now = self._clock.now()
        async with unit_of_work(db):
            flower = await repo.picked_flower(db, flower_id, user_id)
            if flower is None:
                raise AppError(ErrorCode.COMMON_404)
            await _screen(db, body.content)
            await repo.lock_user(db, user_id, "reply")
            if await repo.replied(db, flower_id, user_id):
                raise _limit_reached("ALREADY_REPLIED")
            rules = await garden_rules(db)
            if await repo.replies_since(db, user_id, self._day_start(now)) >= rules.daily_replies:
                raise _limit_reached("DAILY_LIMIT")
            reply = GardenReply(
                id=uuid4(),
                flower_id=flower_id,
                author_id=user_id,
                content=body.content,
                status=repo.VISIBLE,
                created_at=now,
            )
            if not await repo.add_reply(db, reply):
                raise _limit_reached("ALREADY_REPLIED")
        return _inbox_reply(reply, flower.content)

    async def report(
        self, db: AsyncSession, user_id: UUID, body: ReportCreate
    ) -> tuple[ReportReceipt, bool]:
        """Trả biên nhận và cho biết có phải báo cáo mới không (201) hay đã có từ trước (200)."""
        now = self._clock.now()
        kind = body.target_type.value
        async with unit_of_work(db):
            # Các báo cáo của một người chạy lần lượt, để ngưỡng lạm dụng đếm đúng.
            await repo.lock_user(db, user_id, "report")
            if await repo.blocked_until(db, user_id, now) is not None:
                raise AppError(ErrorCode.GAME_005)
            existing = await repo.find_report(db, kind, body.target_id, user_id)
            if existing is not None:
                return _receipt(existing), False
            target: FlowerRow | GardenReply | None
            if body.target_type is ReportTarget.FLOWER:
                target = await repo.picked_flower(db, body.target_id, user_id, lock=True)
            else:
                target = await repo.reply_to_me(db, body.target_id, user_id)
            if target is None:
                raise AppError(ErrorCode.COMMON_404)
            report = GardenReport(
                id=uuid4(),
                target_type=kind,
                target_id=target.id,
                target_author_id=target.author_id,
                reporter_id=user_id,
                reason=body.reason.value,
                created_at=now,
            )
            await repo.add_report(db, report)
            # Bông hoa chỉ người hái đọc (D51), lời đáp chỉ người nhận đọc (D48): một báo cáo
            # là đủ để ẩn.
            await repo.hide(db, target)
            await self._restrict_if_abusive(db, user_id, target.author_id, now)
        return _receipt(report), True

    async def _restrict_if_abusive(
        self, db: AsyncSession, user_id: UUID, author_id: UUID, now: datetime
    ) -> None:
        """D24: báo cáo vừa gửi vẫn được tính; từ lượt sau mới bị khóa. Không báo cho ai."""
        rules = await garden_rules(db)
        reason = None
        same_author = await repo.reports_since(
            db, user_id, now - timedelta(hours=24), target_author_id=author_id
        )
        if same_author >= rules.abuse_same_author_24h:
            reason = "SAME_AUTHOR_24H"
        else:
            last_hour = await repo.reports_since(db, user_id, now - timedelta(hours=1))
            if last_hour >= rules.abuse_total_1h:
                reason = "TOTAL_1H"
        if reason is not None:
            restriction = ReportRestriction(
                id=uuid4(),
                user_id=user_id,
                blocked_until=now + timedelta(days=rules.abuse_lock_days),
                reason_code=reason,
                created_at=now,
            )
            await repo.add_restriction(db, restriction)


async def wipe_garden(db: AsyncSession, user_id: UUID) -> None:
    await repo.wipe(db, user_id)


async def _screen(db: AsyncSession, text: str) -> None:
    """Bộ lọc 5 nhóm và thông tin liên hệ (FR-AI-06). Nhóm 1 không báo ai, không ghi gì."""
    found = await scan(db, text, Channel.SECRET_GARDEN)
    if found.group_number == 1:
        raise AppError(ErrorCode.GAME_007)
    if found.matched:
        raise AppError(ErrorCode.GAME_006)


def _my_flower(flower: FlowerRow, replies: int) -> MyFlower:
    return MyFlower(
        id=flower.id,
        flower_type=FlowerType(flower.flower_type),
        content=flower.content,
        heart_count=flower.heart_count,
        reply_count=replies,
        status=GardenPostStatus(flower.status),
        picked=flower.picked_at is not None,
        created_at=flower.created_at,
    )


def _reef_item(flower: FlowerRow, *, mine: bool) -> ReefItem:
    return ReefItem(
        id=flower.id,
        flower_type=FlowerType(flower.flower_type),
        x=flower.pos_x,
        y=flower.pos_y,
        mine=mine,
        is_seed=False,
    )


def _my_pick(flower: FlowerRow, liked: bool, replied: bool) -> MyPick:
    assert flower.picked_at is not None  # noqa: S101 - giỏ chỉ có hoa đã hái
    return MyPick(
        id=flower.id,
        flower_type=FlowerType(flower.flower_type),
        content=flower.content,
        heart_count=flower.heart_count,
        liked_by_me=liked,
        replied_by_me=replied,
        picked_at=flower.picked_at,
    )


def _inbox_reply(reply: GardenReply, flower_content: str) -> InboxReply:
    return InboxReply(
        id=reply.id,
        flower_id=reply.flower_id,
        flower_excerpt=_excerpt(flower_content),
        content=reply.content,
        status=GardenPostStatus(reply.status),
        created_at=reply.created_at,
    )


def _receipt(report: GardenReport) -> ReportReceipt:
    return ReportReceipt(
        target_type=ReportTarget(report.target_type),
        target_id=report.target_id,
        reported_at=report.created_at,
    )
