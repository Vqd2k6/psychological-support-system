from collections.abc import Collection, Sequence
from typing import Any
from uuid import UUID

from sqlalchemy import Select, delete, func, or_, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import fetch_one
from app.core.errors import AppError, Detail, ErrorCode
from app.core.pagination import Page, PageQuery, contains, fetch_page, order_by
from app.modules.organization.models import Department, DepartmentGroup, ManagerScope

type Unit = type[Department] | type[DepartmentGroup]

# Số tùy chọn, chỉ cần không trùng với khóa khác trong hệ thống.
_CODE_LOCK = 7_310_001


async def lock_codes(db: AsyncSession) -> None:
    """Xếp hàng các thao tác đổi mã, vì DB không ràng buộc được mã giữa hai bảng."""
    await db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": _CODE_LOCK})


async def code_taken(db: AsyncSession, code: str, *, except_id: UUID | None = None) -> bool:
    for model in (Department, DepartmentGroup):
        found = await db.scalar(select(model.id).where(model.code == code))
        if found is not None and found != except_id:
            return True
    return False


async def save(db: AsyncSession, unit: Department | DepartmentGroup) -> None:
    db.add(unit)
    try:
        await db.flush()
    except IntegrityError as exc:
        if "department_groups_name_key" in str(exc.orig):
            detail = Detail("Tên Khối đã được sử dụng.", field="name", code="NAME_TAKEN")
            raise AppError(ErrorCode.COMMON_409, [detail]) from None
        raise


async def get_department(
    db: AsyncSession, department_id: UUID, *, for_update: bool = False
) -> Department | None:
    query = select(Department).where(Department.id == department_id)
    if for_update:
        query = query.with_for_update().execution_options(populate_existing=True)
    return await fetch_one(db, query)


async def get_group(
    db: AsyncSession, group_id: UUID, *, for_update: bool = False
) -> DepartmentGroup | None:
    query = select(DepartmentGroup).where(DepartmentGroup.id == group_id)
    if for_update:
        query = query.with_for_update().execution_options(populate_existing=True)
    return await fetch_one(db, query)


async def all_units(db: AsyncSession) -> tuple[list[DepartmentGroup], list[Department]]:
    groups = await db.scalars(select(DepartmentGroup).order_by(DepartmentGroup.name))
    departments = await db.scalars(select(Department).order_by(Department.name, Department.code))
    return list(groups), list(departments)


async def find_departments(
    db: AsyncSession, ids: Collection[UUID], *, share_lock: bool = False
) -> list[Department]:
    if not ids:
        return []
    query = select(Department).where(Department.id.in_(ids)).order_by(Department.id)
    if share_lock:
        query = query.with_for_update(read=True).execution_options(populate_existing=True)
    return list(await db.scalars(query))


async def find_groups(
    db: AsyncSession, ids: Collection[UUID], *, share_lock: bool = False
) -> list[DepartmentGroup]:
    if not ids:
        return []
    query = select(DepartmentGroup).where(DepartmentGroup.id.in_(ids)).order_by(DepartmentGroup.id)
    if share_lock:
        query = query.with_for_update(read=True).execution_options(populate_existing=True)
    return list(await db.scalars(query))


async def find_by_codes(
    db: AsyncSession, codes: Collection[str]
) -> tuple[list[Department], list[DepartmentGroup]]:
    departments = await db.scalars(select(Department).where(Department.code.in_(codes)))
    groups = await db.scalars(select(DepartmentGroup).where(DepartmentGroup.code.in_(codes)))
    return list(departments), list(groups)


async def search_departments(
    db: AsyncSession,
    page: PageQuery,
    *,
    sort: str,
    search: str | None,
    group_id: UUID | None,
    is_active: bool | None,
) -> Page[Department]:
    query = _filtered(Department, sort, search, is_active)
    if group_id:
        query = query.where(Department.group_id == group_id)
    return await fetch_page(db, query, page)


async def search_groups(
    db: AsyncSession, page: PageQuery, *, sort: str, search: str | None, is_active: bool | None
) -> Page[DepartmentGroup]:
    return await fetch_page(db, _filtered(DepartmentGroup, sort, search, is_active), page)


def _filtered(model: Unit, sort: str, search: str | None, is_active: bool | None) -> Select[Any]:
    columns = {"code": model.code, "name": model.name, "createdAt": model.created_at}
    query: Select[Any] = select(model).order_by(*order_by(sort, columns, model.id))
    if search:
        query = query.where(or_(contains(model.code, search), contains(model.name, search)))
    if is_active is not None:
        query = query.where(model.is_active == is_active)
    return query


async def count_active_departments(
    db: AsyncSession, group_ids: Collection[UUID]
) -> dict[UUID, int]:
    rows = await db.execute(
        select(Department.group_id, func.count())
        .where(Department.group_id.in_(group_ids), Department.is_active)
        .group_by(Department.group_id)
    )
    return {group_id: count for group_id, count in rows if group_id}


async def replace_scopes(
    db: AsyncSession, manager_id: UUID, scopes: Sequence[ManagerScope]
) -> None:
    await db.execute(delete(ManagerScope).where(ManagerScope.manager_user_id == manager_id))
    db.add_all(scopes)
    await db.flush()


async def scopes_of(db: AsyncSession, manager_ids: Collection[UUID]) -> list[ManagerScope]:
    if not manager_ids:
        return []
    query = (
        select(ManagerScope)
        .where(ManagerScope.manager_user_id.in_(manager_ids))
        .order_by(ManagerScope.scope_type, ManagerScope.id)
    )
    return list(await db.scalars(query))
