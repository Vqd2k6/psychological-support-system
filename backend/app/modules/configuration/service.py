from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Principal
from app.core.db import unit_of_work
from app.core.errors import AppError, ErrorCode, detail_from_pydantic
from app.core.logging import get_logger
from app.core.pagination import Page, PageQuery
from app.modules.audit.public import AuditAction, record
from app.modules.configuration import repository
from app.modules.configuration.models import QuickPrompt, SosHotline, SystemConfig
from app.modules.configuration.registry import (
    DEFAULT_HOTLINES,
    DEFAULT_QUICK_PROMPTS,
    REGISTRY,
    WorkingHours,
)
from app.modules.configuration.schemas import (
    ChatQuickPrompt,
    ConfigItem,
    ConfigQuery,
    CreateHotline,
    CreateQuickPrompt,
    Hotline,
    HotlinePublic,
    HotlineQuery,
    PublicHotlines,
    QuickPromptOut,
    QuickPromptQuery,
    ReplaceConfig,
    UpdateHotline,
    UpdateQuickPrompt,
)

log = get_logger(__name__)

_DAY_NAMES = ("Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật")


async def get_value(db: AsyncSession, key: str) -> Any:
    """Giá trị đã kiểm tra kiểu. Thiếu dòng trong DB thì dùng mặc định của danh mục."""
    spec = REGISTRY[key]
    row = await repository.get_config(db, key)
    return spec.adapter.validate_python(row.config_value if row else spec.default)


async def public_hotlines(db: AsyncSession) -> PublicHotlines:
    """Màn hình SOS phải luôn có số để gọi, kể cả khi cơ sở dữ liệu đang hỏng."""
    try:
        rows = await repository.active_hotlines(db)
        hotlines = [HotlinePublic.model_validate(row) for row in rows]
        hours: WorkingHours = await get_value(db, "working_hours")
    except (SQLAlchemyError, OSError, ValidationError) as exc:
        log.error("sos_hotlines_fallback", extra={"error_type": type(exc).__name__})
        hotlines = []
        hours = REGISTRY["working_hours"].adapter.validate_python(REGISTRY["working_hours"].default)
    if not hotlines:
        hotlines = [HotlinePublic.model_validate(item) for item in DEFAULT_HOTLINES]
    return PublicHotlines(hotlines=hotlines, working_hours_notice=_notice(hours))


def _notice(hours: WorkingHours) -> str:
    days = sorted(hours.days)
    if len(days) > 2 and days[-1] - days[0] == len(days) - 1:
        day_text = f"{_DAY_NAMES[days[0] - 1]} đến {_DAY_NAMES[days[-1] - 1]}"
    else:
        day_text = ", ".join(_DAY_NAMES[day - 1] for day in days)
    shifts = " và ".join(f"{start}–{end}" for start, end in hours.shifts)
    return (
        f"Đội ngũ Tâm lý viên phản hồi trong giờ làm việc ({day_text}, {shifts}). "
        "Seahorses không theo dõi 24/7. Nếu bạn hoặc người khác đang gặp nguy hiểm, "
        "hãy gọi ngay các số bên dưới."
    )


async def list_configs(db: AsyncSession, query: ConfigQuery) -> Page[ConfigItem]:
    page = await repository.list_configs(db, query, query.sort)
    return Page([_config_item(row) for row in page.items], page.total)


async def replace_config(
    db: AsyncSession, actor: Principal, key: str, body: ReplaceConfig
) -> ConfigItem:
    spec = REGISTRY.get(key)
    async with unit_of_work(db):
        row = await repository.get_config(db, key, for_update=True)
        if row is None or spec is None:
            raise AppError(ErrorCode.COMMON_404)
        if not spec.editable:
            raise AppError(ErrorCode.ADM_009)
        try:
            parsed = spec.adapter.validate_python(body.value)
        except ValidationError as exc:
            details = [
                detail_from_pydantic({**error, "loc": ("value", *error["loc"])})
                for error in exc.errors()
            ]
            raise AppError(ErrorCode.COMMON_422, details) from None
        value = spec.adapter.dump_python(parsed, mode="json")
        if value != row.config_value:
            record(
                db,
                AuditAction.SYSTEM_CONFIG_CHANGED,
                actor_id=actor.user_id,
                metadata={"key": key, "oldValue": row.config_value, "newValue": value},
            )
            row.config_value = value
            row.updated_by = actor.user_id
            row.updated_at = datetime.now(UTC)
    return _config_item(row)


def _config_item(row: SystemConfig) -> ConfigItem:
    spec = REGISTRY.get(row.config_key)
    return ConfigItem(
        key=row.config_key,
        value=row.config_value,
        editable=spec is not None and spec.editable,
        updated_at=row.updated_at,
    )


async def list_hotlines(db: AsyncSession, query: HotlineQuery) -> Page[Hotline]:
    page = await repository.list_hotlines(db, query, sort=query.sort, is_active=query.is_active)
    return Page([Hotline.model_validate(row) for row in page.items], page.total)


async def create_hotline(db: AsyncSession, actor: Principal, body: CreateHotline) -> Hotline:
    async with unit_of_work(db):
        hotline = SosHotline(id=uuid4(), is_active=True, **body.model_dump())
        repository.add_hotline(db, hotline)
        record(
            db,
            AuditAction.SOS_HOTLINE_CREATED,
            actor_id=actor.user_id,
            metadata={"hotlineId": str(hotline.id)},
        )
    return Hotline.model_validate(hotline)


async def update_hotline(
    db: AsyncSession, actor: Principal, hotline_id: UUID, body: UpdateHotline
) -> Hotline:
    async with unit_of_work(db):
        # Khóa toàn bộ số đang bật trước, để hai Quản trị không cùng lúc tắt hai số cuối cùng.
        active = await repository.active_hotlines(db, for_update=True)
        hotline = await repository.get_hotline(db, hotline_id)
        if hotline is None:
            raise AppError(ErrorCode.COMMON_404)
        changes = {
            name: value for name, value in body.changes().items() if getattr(hotline, name) != value
        }
        if changes.get("is_active") is False and all(row.id == hotline_id for row in active):
            raise AppError(ErrorCode.ADM_010)
        for name, value in changes.items():
            setattr(hotline, name, value)
        if changes:
            record(
                db,
                AuditAction.SOS_HOTLINE_UPDATED,
                actor_id=actor.user_id,
                metadata={"hotlineId": str(hotline_id), "fields": sorted(changes)},
            )
    return Hotline.model_validate(hotline)


async def list_quick_prompts(db: AsyncSession, query: QuickPromptQuery) -> Page[QuickPromptOut]:
    page = await repository.list_quick_prompts(db, query, is_active=query.is_active)
    return Page([QuickPromptOut.model_validate(row) for row in page.items], page.total)


async def chat_quick_prompts(db: AsyncSession, query: PageQuery) -> Page[ChatQuickPrompt]:
    page = await repository.list_quick_prompts(db, query, is_active=True)
    return Page([ChatQuickPrompt.model_validate(row) for row in page.items], page.total)


async def create_quick_prompt(
    db: AsyncSession, actor: Principal, body: CreateQuickPrompt
) -> QuickPromptOut:
    async with unit_of_work(db):
        prompt = QuickPrompt(id=uuid4(), is_active=True, **body.model_dump())
        db.add(prompt)
        record(
            db,
            AuditAction.QUICK_PROMPT_CREATED,
            actor_id=actor.user_id,
            metadata={"promptId": str(prompt.id)},
        )
    return QuickPromptOut.model_validate(prompt)


async def update_quick_prompt(
    db: AsyncSession, actor: Principal, prompt_id: UUID, body: UpdateQuickPrompt
) -> QuickPromptOut:
    async with unit_of_work(db):
        prompt = await repository.get_quick_prompt(db, prompt_id)
        if prompt is None:
            raise AppError(ErrorCode.COMMON_404)
        changes = {
            name: value for name, value in body.changes().items() if getattr(prompt, name) != value
        }
        for name, value in changes.items():
            setattr(prompt, name, value)
        if changes:
            record(
                db,
                AuditAction.QUICK_PROMPT_UPDATED,
                actor_id=actor.user_id,
                metadata={"promptId": str(prompt_id), "fields": sorted(changes)},
            )
    return QuickPromptOut.model_validate(prompt)


async def seed_defaults(db: AsyncSession) -> None:
    """Nạp giá trị mặc định còn thiếu. Không ghi đè những gì Quản trị đã sửa."""
    async with unit_of_work(db):
        for key, spec in REGISTRY.items():
            await repository.add_missing_config(db, key, spec.default)
        if not await repository.has_hotlines(db):
            for order, item in enumerate(DEFAULT_HOTLINES, start=1):
                hotline = SosHotline(id=uuid4(), sort_order=order, is_active=True, **item)
                repository.add_hotline(db, hotline)
        if not await repository.has_quick_prompts(db):
            for order, (topic, text) in enumerate(DEFAULT_QUICK_PROMPTS, start=1):
                db.add(
                    QuickPrompt(id=uuid4(), topic_code=topic, prompt_text=text, sort_order=order)
                )
