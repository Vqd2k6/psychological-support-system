from collections.abc import Collection, Mapping, Sequence
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Principal
from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.core.pagination import Page
from app.modules.audit.public import AuditAction, record
from app.modules.identity.public import Accounts
from app.modules.organization import repository
from app.modules.organization.models import Department, DepartmentGroup, ManagerScope
from app.modules.organization.schemas import (
    CreateDepartment,
    CreateDepartmentGroup,
    DepartmentGroupItem,
    DepartmentGroupQuery,
    DepartmentItem,
    DepartmentQuery,
    GroupRef,
    UpdateDepartment,
    UpdateDepartmentGroup,
)
from app.modules.organization.types import (
    DepartmentUnit,
    OrgChart,
    OrgUnit,
    Scope,
    ScopeSelection,
    ScopeType,
)


class OrganizationService:
    def __init__(self, accounts: Accounts) -> None:
        self._accounts = accounts

    # ---- phòng ban ----

    async def list_departments(
        self, db: AsyncSession, query: DepartmentQuery
    ) -> Page[DepartmentItem]:
        page = await repository.search_departments(
            db,
            query,
            sort=query.sort,
            search=query.q,
            group_id=query.group_id,
            is_active=query.is_active,
        )
        return Page(await self._department_items(db, page.items), page.total)

    async def create_department(
        self, db: AsyncSession, actor: Principal, body: CreateDepartment
    ) -> DepartmentItem:
        async with unit_of_work(db):
            await _require_free_code(db, body.code)
            await _require_active_group(db, body.group_id)
            department = Department(
                id=uuid4(), code=body.code, name=body.name, group_id=body.group_id
            )
            await repository.save(db, department)
            record(
                db,
                AuditAction.DEPARTMENT_CREATED,
                actor_id=actor.user_id,
                metadata={"departmentId": str(department.id), "code": body.code},
            )
            return (await self._department_items(db, [department]))[0]

    async def update_department(
        self, db: AsyncSession, actor: Principal, department_id: UUID, body: UpdateDepartment
    ) -> DepartmentItem:
        async with unit_of_work(db):
            if "code" in body.model_fields_set:
                await _require_free_code(db, body.code, except_id=department_id)
            department = await repository.get_department(db, department_id, for_update=True)
            if department is None:
                raise AppError(ErrorCode.COMMON_404)
            changes = {k: v for k, v in body.changes().items() if getattr(department, k) != v}
            if "group_id" in changes:
                await _require_active_group(db, body.group_id)
            if changes.get("is_active") is False:
                counts = await self._accounts.count_by_department(db, [department_id])
                if counts.get(department_id):
                    raise AppError(ErrorCode.ADM_008)
            for name, value in changes.items():
                setattr(department, name, value)
            if changes:
                await repository.save(db, department)
                record(
                    db,
                    AuditAction.DEPARTMENT_UPDATED,
                    actor_id=actor.user_id,
                    metadata={"departmentId": str(department_id), "fields": sorted(changes)},
                )
            return (await self._department_items(db, [department]))[0]

    async def _department_items(
        self, db: AsyncSession, departments: Sequence[Department]
    ) -> list[DepartmentItem]:
        counts = await self._accounts.count_by_department(db, [d.id for d in departments])
        group_ids = {d.group_id for d in departments if d.group_id}
        groups = {group.id: group for group in await repository.find_groups(db, group_ids)}
        return [
            DepartmentItem(
                id=d.id,
                code=d.code,
                name=d.name,
                group=GroupRef.model_validate(groups[d.group_id]) if d.group_id else None,
                is_active=d.is_active,
                active_user_count=counts.get(d.id, 0),
                created_at=d.created_at,
                updated_at=d.updated_at,
            )
            for d in departments
        ]

    # ---- Khối ----

    async def list_groups(
        self, db: AsyncSession, query: DepartmentGroupQuery
    ) -> Page[DepartmentGroupItem]:
        page = await repository.search_groups(
            db, query, sort=query.sort, search=query.q, is_active=query.is_active
        )
        return Page(await _group_items(db, page.items), page.total)

    async def create_group(
        self, db: AsyncSession, actor: Principal, body: CreateDepartmentGroup
    ) -> DepartmentGroupItem:
        async with unit_of_work(db):
            await _require_free_code(db, body.code)
            group = DepartmentGroup(id=uuid4(), code=body.code, name=body.name)
            await repository.save(db, group)
            record(
                db,
                AuditAction.DEPARTMENT_GROUP_CREATED,
                actor_id=actor.user_id,
                metadata={"groupId": str(group.id), "code": body.code},
            )
            return (await _group_items(db, [group]))[0]

    async def update_group(
        self, db: AsyncSession, actor: Principal, group_id: UUID, body: UpdateDepartmentGroup
    ) -> DepartmentGroupItem:
        async with unit_of_work(db):
            if "code" in body.model_fields_set:
                await _require_free_code(db, body.code, except_id=group_id)
            group = await repository.get_group(db, group_id, for_update=True)
            if group is None:
                raise AppError(ErrorCode.COMMON_404)
            changes = {k: v for k, v in body.changes().items() if getattr(group, k) != v}
            if changes.get("is_active") is False:
                counts = await repository.count_active_departments(db, [group_id])
                if counts.get(group_id):
                    raise AppError(ErrorCode.ADM_008)
            for name, value in changes.items():
                setattr(group, name, value)
            if changes:
                await repository.save(db, group)
                record(
                    db,
                    AuditAction.DEPARTMENT_GROUP_UPDATED,
                    actor_id=actor.user_id,
                    metadata={"groupId": str(group_id), "fields": sorted(changes)},
                )
            return (await _group_items(db, [group]))[0]


async def _group_items(
    db: AsyncSession, groups: Sequence[DepartmentGroup]
) -> list[DepartmentGroupItem]:
    counts = await repository.count_active_departments(db, [group.id for group in groups])
    return [
        DepartmentGroupItem(
            id=group.id,
            code=group.code,
            name=group.name,
            is_active=group.is_active,
            department_count=counts.get(group.id, 0),
            created_at=group.created_at,
            updated_at=group.updated_at,
        )
        for group in groups
    ]


async def _require_free_code(db: AsyncSession, code: str, *, except_id: UUID | None = None) -> None:
    await repository.lock_codes(db)
    if await repository.code_taken(db, code, except_id=except_id):
        raise AppError(ErrorCode.ADM_007)


async def _require_active_group(db: AsyncSession, group_id: UUID | None) -> None:
    if group_id is None:
        return
    groups = await repository.find_groups(db, [group_id], share_lock=True)
    if not groups or not groups[0].is_active:
        detail = Detail(
            "Khối không tồn tại hoặc đã ngừng hoạt động.", field="groupId", code="NOT_ACTIVE"
        )
        raise AppError(ErrorCode.COMMON_422, [detail])


# ---- phần dành cho module khác ----


async def org_chart(db: AsyncSession) -> OrgChart:
    """Mọi Khối và phòng ban, kể cả đã ngừng: số liệu cũ vẫn xem được."""
    groups, departments = await repository.all_units(db)
    return OrgChart(
        [_unit(g) for g in groups],
        [DepartmentUnit(_unit(d), d.group_id) for d in departments],
    )


async def departments_by_id(
    db: AsyncSession, ids: Collection[UUID], *, share_lock: bool = False
) -> dict[UUID, OrgUnit]:
    found = await repository.find_departments(db, ids, share_lock=share_lock)
    return {department.id: _unit(department) for department in found}


async def group_ids_of(
    db: AsyncSession, department_ids: Collection[UUID]
) -> dict[UUID, UUID | None]:
    """Khối của từng phòng ban (None nếu phòng ban chưa thuộc Khối nào)."""
    found = await repository.find_departments(db, department_ids)
    return {department.id: department.group_id for department in found}


async def units_by_code(
    db: AsyncSession, codes: Collection[str]
) -> tuple[dict[str, OrgUnit], dict[str, OrgUnit]]:
    """Trả (phòng ban, Khối) theo mã."""
    departments, groups = await repository.find_by_codes(db, codes)
    return {d.code: _unit(d) for d in departments}, {g.code: _unit(g) for g in groups}


def check_selection(selections: Sequence[ScopeSelection]) -> str | None:
    """Kiểm tra danh sách phạm vi tự thân nó. Trả câu báo lỗi, hoặc None nếu hợp lệ."""
    if not selections:
        return "Quản lý cần ít nhất một phạm vi xem."
    if len(set(selections)) != len(selections):
        return "Phạm vi bị trùng."
    if len(selections) > 1 and any(s.type is ScopeType.COMPANY for s in selections):
        return "Phạm vi toàn công ty đã bao gồm mọi phòng ban và Khối, không chọn kèm phạm vi khác."
    return None


async def replace_scopes(
    db: AsyncSession, manager_id: UUID, selections: Sequence[ScopeSelection], *, field: str
) -> None:
    """Thay toàn bộ phạm vi của một Quản lý, trong transaction của người gọi."""
    if problem := check_selection(selections):
        raise AppError(ErrorCode.COMMON_422, [Detail(problem, field=field, code="INVALID_SCOPE")])
    units = await _selected_units(db, selections)
    details = [
        Detail(
            "Phòng ban hoặc Khối không tồn tại hoặc đã ngừng hoạt động.",
            field=f"{field}.{index}",
            code="NOT_ACTIVE",
        )
        for index, item in enumerate(selections)
        if item.target_id is not None and not _is_active(units.get((item.type, item.target_id)))
    ]
    if details:
        raise AppError(ErrorCode.COMMON_422, details)
    rows = [
        ManagerScope(
            id=uuid4(),
            manager_user_id=manager_id,
            scope_type=item.type,
            department_id=item.target_id if item.type is ScopeType.DEPARTMENT else None,
            group_id=item.target_id if item.type is ScopeType.GROUP else None,
        )
        for item in selections
    ]
    await repository.replace_scopes(db, manager_id, rows)


async def clear_scopes(db: AsyncSession, manager_id: UUID) -> None:
    await repository.replace_scopes(db, manager_id, [])


async def scopes_of(db: AsyncSession, manager_ids: Collection[UUID]) -> Mapping[UUID, list[Scope]]:
    rows = await repository.scopes_of(db, manager_ids)
    selections = [ScopeSelection(ScopeType(r.scope_type), _target_id(r)) for r in rows]
    units = await _selected_units(db, selections)
    result: dict[UUID, list[Scope]] = {manager_id: [] for manager_id in manager_ids}
    for row, item in zip(rows, selections, strict=True):
        target = units[(item.type, item.target_id)] if item.target_id else None
        result[row.manager_user_id].append(Scope(item.type, target))
    return result


async def _selected_units(
    db: AsyncSession, selections: Sequence[ScopeSelection]
) -> dict[tuple[ScopeType, UUID], OrgUnit]:
    def ids(kind: ScopeType) -> set[UUID]:
        return {s.target_id for s in selections if s.type is kind and s.target_id}

    departments = await repository.find_departments(db, ids(ScopeType.DEPARTMENT))
    groups = await repository.find_groups(db, ids(ScopeType.GROUP))
    return {(ScopeType.DEPARTMENT, d.id): _unit(d) for d in departments} | {
        (ScopeType.GROUP, g.id): _unit(g) for g in groups
    }


def _target_id(row: ManagerScope) -> UUID | None:
    return row.department_id or row.group_id


def _is_active(unit: OrgUnit | None) -> bool:
    return unit is not None and unit.is_active


def _unit(row: Department | DepartmentGroup) -> OrgUnit:
    return OrgUnit(row.id, row.code, row.name, row.is_active)
