from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.core.pagination import Page, PageQuery, fetch_page, order_by
from app.modules.configuration.models import QuickPrompt, SosHotline, SystemConfig

_CONFIG_SORT = {"key": SystemConfig.config_key, "updatedAt": SystemConfig.updated_at}
_HOTLINE_SORT = {"sortOrder": SosHotline.sort_order, "label": SosHotline.label}


async def list_quick_prompts(
    db: AsyncSession, page: PageQuery, *, is_active: bool | None
) -> Page[QuickPrompt]:
    query = select(QuickPrompt).order_by(QuickPrompt.sort_order, QuickPrompt.id)
    if is_active is not None:
        query = query.where(QuickPrompt.is_active == is_active)
    return await fetch_page(db, query, page)


async def get_quick_prompt(db: AsyncSession, prompt_id: UUID) -> QuickPrompt | None:
    query = select(QuickPrompt).where(QuickPrompt.id == prompt_id).with_for_update()
    return await fetch_one(db, query.execution_options(populate_existing=True))


async def has_quick_prompts(db: AsyncSession) -> bool:
    return bool(await db.scalar(select(func.count()).select_from(QuickPrompt)))


async def list_configs(db: AsyncSession, page: PageQuery, sort: str) -> Page[SystemConfig]:
    ordering = order_by(sort, _CONFIG_SORT, SystemConfig.config_key)
    return await fetch_page(db, select(SystemConfig).order_by(*ordering), page)


async def get_config(
    db: AsyncSession, key: str, *, for_update: bool = False
) -> SystemConfig | None:
    query = select(SystemConfig).where(SystemConfig.config_key == key)
    return await fetch_one(db, query.with_for_update() if for_update else query)


async def add_missing_config(db: AsyncSession, key: str, value: Any) -> None:
    await db.execute(
        insert(SystemConfig).values(config_key=key, config_value=value).on_conflict_do_nothing()
    )


async def list_hotlines(
    db: AsyncSession, page: PageQuery, *, sort: str, is_active: bool | None
) -> Page[SosHotline]:
    query = select(SosHotline).order_by(*order_by(sort, _HOTLINE_SORT, SosHotline.id))
    if is_active is not None:
        query = query.where(SosHotline.is_active == is_active)
    return await fetch_page(db, query, page)


async def active_hotlines(db: AsyncSession, *, for_update: bool = False) -> list[SosHotline]:
    query = (
        select(SosHotline)
        .where(SosHotline.is_active)
        .order_by(SosHotline.sort_order, SosHotline.label, SosHotline.id)
    )
    return list(await db.scalars(query.with_for_update() if for_update else query))


async def get_hotline(db: AsyncSession, hotline_id: UUID) -> SosHotline | None:
    query = select(SosHotline).where(SosHotline.id == hotline_id).with_for_update()
    return await fetch_one(db, query.execution_options(populate_existing=True))


async def has_hotlines(db: AsyncSession) -> bool:
    return bool(await db.scalar(select(func.count()).select_from(SosHotline)))


def add_hotline(db: AsyncSession, hotline: SosHotline) -> None:
    db.add(hotline)
