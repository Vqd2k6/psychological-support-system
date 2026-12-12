"""Phân trang, sắp xếp, tìm kiếm (docs/10 mục 2.4)."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Annotated, Any

from pydantic import AfterValidator, BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel
from sqlalchemy import ColumnElement, Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.schemas import PageEnvelope, PageMeta, invalid


class QueryModel(BaseModel):
    """Tham số truy vấn. Tham số lạ bị từ chối thay vì âm thầm bỏ qua."""

    model_config = ConfigDict(alias_generator=to_camel, extra="forbid", frozen=True)


class PageQuery(QueryModel):
    page: int = Field(1, ge=1, le=1_000_000)
    limit: int = Field(20, ge=1, le=100)


SearchText = Annotated[str | None, Field(min_length=1, max_length=100)]


@dataclass(frozen=True, slots=True)
class SortKey:
    name: str
    descending: bool


def sort_field(*allowed: str) -> AfterValidator:
    """Kiểm tra `sort=-createdAt,fullName` theo danh sách trường cho phép."""

    def check(value: str) -> str:
        names = [item.removeprefix("-") for item in value.split(",")]
        if not set(names) <= set(allowed) or len(set(names)) != len(names):
            raise invalid("Chỉ sắp xếp được theo: " + ", ".join(allowed) + ".")
        return value

    return AfterValidator(check)


def parse_sort(value: str) -> list[SortKey]:
    return [SortKey(item.removeprefix("-"), item.startswith("-")) for item in value.split(",")]


def order_by(
    sort: str, columns: Mapping[str, Any], tie_breaker: Any
) -> Sequence[ColumnElement[Any]]:
    keys = [
        columns[key.name].desc() if key.descending else columns[key.name].asc()
        for key in parse_sort(sort)
    ]
    # Luôn thêm khóa duy nhất ở cuối để các trang không trùng hay sót dòng.
    return [*keys, tie_breaker.asc()]


def contains(column: Any, text: str) -> ColumnElement[bool]:
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    condition: ColumnElement[bool] = column.ilike(f"%{escaped}%", escape="\\")
    return condition


@dataclass(frozen=True, slots=True)
class Page[T]:
    items: list[T]
    total: int


async def fetch_page(db: AsyncSession, query: Select[Any], page: PageQuery) -> Page[Any]:
    total = await db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    rows = await db.scalars(query.limit(page.limit).offset((page.page - 1) * page.limit))
    return Page(list(rows), total or 0)


def page_envelope[T](items: list[T], total: int, page: PageQuery) -> PageEnvelope[T]:
    return PageEnvelope(data=items, meta=PageMeta(page=page.page, limit=page.limit, total=total))
