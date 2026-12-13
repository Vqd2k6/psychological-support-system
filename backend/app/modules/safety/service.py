import unicodedata
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Principal
from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.core.pagination import Page
from app.modules.audit.public import AuditAction, record
from app.modules.safety import repository
from app.modules.safety.filter import Channel, Keyword, ScanResult, scan_text
from app.modules.safety.models import BannedKeyword
from app.modules.safety.schemas import (
    BannedKeywordOut,
    BannedKeywordQuery,
    CreateBannedKeyword,
    UpdateBannedKeyword,
)
from app.modules.safety.seed_keywords import (
    channels_for,
    default_keywords,
    default_match_undiacritized,
)


async def scan(db: AsyncSession, text: str, channel: Channel) -> ScanResult:
    """Đọc từ cấm thẳng từ CSDL mỗi lần, để Quản trị sửa là có hiệu lực ngay (docs/08 mục 4.3)."""
    rows = await repository.active_for_channel(db, channel.value)
    keywords = [
        Keyword(r.group_number, r.term, r.match_undiacritized, frozenset(r.channels)) for r in rows
    ]
    return scan_text(text, keywords, channel)


def _normalize(term: str) -> str:
    return " ".join(unicodedata.normalize("NFC", term).lower().split())


def _check_channels(group_number: int, channels: list[str]) -> list[str]:
    unique = sorted(set(channels))
    if group_number != 1 and unique != [Channel.SECRET_GARDEN.value]:
        detail = Detail(
            "Nhóm 2 đến 5 chỉ áp dụng cho Khu vườn bí mật.", field="channels", code="CHANNELS"
        )
        raise AppError(ErrorCode.COMMON_422, [detail])
    return unique


def _out(row: BannedKeyword) -> BannedKeywordOut:
    return BannedKeywordOut.model_validate(row)


async def list_keywords(db: AsyncSession, query: BannedKeywordQuery) -> Page[BannedKeywordOut]:
    page = await repository.list_keywords(
        db,
        query,
        sort=query.sort,
        group_number=query.group_number,
        is_active=query.is_active,
        q=query.q,
    )
    return Page([_out(row) for row in page.items], page.total)


async def create_keyword(
    db: AsyncSession, actor: Principal, body: CreateBannedKeyword
) -> BannedKeywordOut:
    term = _normalize(body.term)
    given = body.model_fields_set
    channels = (
        _check_channels(body.group_number, [c.value for c in body.channels])
        if "channels" in given
        else channels_for(body.group_number)
    )
    undiacritized = (
        body.match_undiacritized
        if "match_undiacritized" in given
        else default_match_undiacritized(body.group_number, term)
    )
    async with unit_of_work(db):
        row = BannedKeyword(
            id=uuid4(),
            group_number=body.group_number,
            term=term,
            match_undiacritized=undiacritized,
            channels=channels,
            is_active=True,
        )
        await repository.save(db, row)
        record(
            db,
            AuditAction.BANNED_KEYWORD_CREATED,
            actor_id=actor.user_id,
            metadata={"keywordId": str(row.id), "groupNumber": row.group_number},
        )
    return _out(row)


async def update_keyword(
    db: AsyncSession, actor: Principal, keyword_id: UUID, body: UpdateBannedKeyword
) -> BannedKeywordOut:
    async with unit_of_work(db):
        row = await repository.get_for_update(db, keyword_id)
        if row is None:
            raise AppError(ErrorCode.COMMON_404)
        requested = {**body.changes()}
        requested.pop("confirmed", None)
        if "term" in requested:
            requested["term"] = _normalize(requested["term"])
        if "channels" in requested:
            requested["channels"] = _check_channels(
                row.group_number, [c.value for c in requested["channels"]]
            )
        changes = {name: value for name, value in requested.items() if getattr(row, name) != value}
        # Bật lại từ Nhóm 1 chỉ làm hệ thống an toàn hơn nên không cần xác nhận.
        only_enabling = changes == {"is_active": True}
        if row.group_number == 1 and changes and not only_enabling and not body.confirmed:
            raise AppError(ErrorCode.ADM_011)
        for name, value in changes.items():
            setattr(row, name, value)
        if changes:
            await repository.save(db, row)
            record(
                db,
                AuditAction.BANNED_KEYWORD_UPDATED,
                actor_id=actor.user_id,
                metadata={
                    "keywordId": str(row.id),
                    "groupNumber": row.group_number,
                    "fields": sorted(changes),
                },
            )
    return _out(row)


async def seed_keywords(db: AsyncSession) -> None:
    """Chỉ thêm từ còn thiếu, không ghi đè gì Quản trị đã tắt hoặc sửa."""
    rows: list[dict[str, object]] = [
        {
            "id": uuid4(),
            "group_number": group,
            "term": term,
            "match_undiacritized": undiacritized,
            "channels": channels,
            "is_active": True,
        }
        for group, term, undiacritized, channels in default_keywords()
    ]
    async with unit_of_work(db):
        await repository.add_missing(db, rows)
