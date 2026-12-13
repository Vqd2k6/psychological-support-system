"""Tổng hợp số liệu ẩn danh cho Quản lý (docs/08 mục 4.1, FR-MGR-01).

Mỗi con số đi kèm số nhân viên duy nhất đứng sau nó; dưới ngưỡng k thì ẩn. Ô đã ẩn ở một tháng thì
ẩn cả quý và các tháng cùng quý, và được ghi lại để không bao giờ hiện ra lại.
"""

from dataclasses import dataclass
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.modules.analytics import periods, repository, suppression
from app.modules.analytics.codes import IssueCategory, ProgressStatus, SeverityLevel
from app.modules.analytics.periods import Period
from app.modules.analytics.repository import EventRow
from app.modules.analytics.schemas import (
    Comparison,
    DashboardCell,
    DashboardOverview,
    DashboardQuery,
    DashboardSummary,
    DepartmentOption,
    ExportRequest,
    ManagerScopeOptions,
    PeriodInfo,
    ScopeInfo,
    UnitOption,
    Wellness,
)
from app.modules.analytics.service import StatEventType
from app.modules.audit.public import AuditAction, record
from app.modules.configuration.public import k_anonymity_threshold
from app.modules.identity.public import Accounts
from app.modules.organization.public import OrgChart, ScopeType, org_chart, scopes_of

COMPANY_NAME = "Toàn công ty"
_DISTRIBUTIONS: dict[str, tuple[str, ...]] = {
    "issue": tuple(IssueCategory),
    "severity": tuple(SeverityLevel),
    "progress": tuple(ProgressStatus),
}
_SUMMARY = "summary"
# Mỗi số đếm: loại sự kiện tạo ra nó. Đếm số sự kiện; số người duy nhất dùng để quyết định ẩn.
_EVENT_COUNTS: dict[str, tuple[StatEventType, ...]] = {
    "total_ai_sessions": (StatEventType.AI_SESSION,),
    "submitted_chat_sessions": (StatEventType.CHAT_SUBMITTED,),
    "confirmed_sos_sessions": (StatEventType.SOS_CONFIRMED,),
    "structured_assessments": (StatEventType.ASSESSMENT_SUBMITTED,),
    "active_plans": (StatEventType.PLAN_ACTIVE,),
    "relax_completed": (StatEventType.RELAX_DONE,),
    "games_played": (StatEventType.GAME_PLAYED,),
}
# Số người duy nhất: chính số người là con số hiển thị.
_PEOPLE_COUNTS: dict[str, tuple[StatEventType, ...]] = {
    "unique_ai_employees": (StatEventType.AI_SESSION,),
    "unique_submitters": (StatEventType.CHAT_SUBMITTED, StatEventType.SOS_CONFIRMED),
}

# (dãy, mã) -> (con số, số nhân viên duy nhất)
type Figures = dict[tuple[str, str], tuple[int, int]]
type Cell = tuple[str, str]


@dataclass(frozen=True, slots=True)
class _Scope:
    type: ScopeType
    id: UUID | None
    name: str
    # None: mọi phòng ban.
    department_ids: list[UUID] | None

    @property
    def key(self) -> str:
        return self.type.value if self.id is None else f"{self.type.value}:{self.id}"


def figures(events: list[EventRow], period: Period) -> Figures:
    """Đếm số liệu của một kỳ từ các sự kiện đã xếp theo thứ tự ghi."""
    inside = [e for e in events if period.start <= e.day <= period.end]
    result: Figures = {}
    for name, types in _EVENT_COUNTS.items():
        rows = [e for e in inside if e.event_type in types]
        result[(_SUMMARY, name)] = (len(rows), len({e.employee for e in rows}))
    for name, types in _PEOPLE_COUNTS.items():
        people = len({e.employee for e in inside if e.event_type in types})
        result[(_SUMMARY, name)] = (people, people)
    # Phiếu mới nhất trong kỳ của mỗi hồ sơ (D20).
    latest = {e.case: e for e in inside if e.event_type == StatEventType.EVALUATION_SAVED}
    for dimension, codes in _DISTRIBUTIONS.items():
        for code in codes:
            people = len({e.employee for e in latest.values() if _has(e, dimension, code)})
            result[(dimension, code)] = (people, people)
    return result


def _has(event: EventRow, dimension: str, code: str) -> bool:
    if dimension == "issue":
        return code in event.codes.get("issue_category_codes", [])
    key = "severity_level" if dimension == "severity" else "progress_status"
    return bool(event.codes.get(key) == code)


def hidden_cells(found: list[Figures], k: int, already: set[Cell]) -> set[Cell]:
    """Ô phải ẩn chung cho cả họ kỳ: lặp tới khi không kỳ nào thêm ô mới."""
    hidden = set(already)
    while True:
        before = len(hidden)
        for period in found:
            for cell, (_, people) in period.items():
                if cell[0] == _SUMMARY and suppression.is_small(people, k):
                    hidden.add(cell)
            for dimension, codes in _DISTRIBUTIONS.items():
                counts = {code: period[(dimension, code)][1] for code in codes}
                marked = {code for d, code in hidden if d == dimension}
                hidden |= {
                    (dimension, code) for code in suppression.hidden_in_series(counts, k, marked)
                }
        if len(hidden) == before:
            return hidden


class Dashboard:
    def __init__(self, accounts: Accounts) -> None:
        self._accounts = accounts

    async def scopes(self, db: AsyncSession, manager_id: UUID) -> ManagerScopeOptions:
        company, groups, departments = await self._granted(db, manager_id)
        chart = await org_chart(db)
        return ManagerScopeOptions(
            company=company,
            groups=[
                UnitOption(id=g.id, name=g.name)
                for g in chart.groups
                if g.is_active and (company or g.id in groups)
            ],
            departments=[
                DepartmentOption(id=d.unit.id, name=d.unit.name, group_id=d.group_id)
                for d in chart.departments
                if d.unit.is_active and (company or d.unit.id in departments)
            ],
        )

    async def overview(
        self, db: AsyncSession, manager_id: UUID, query: DashboardQuery
    ) -> DashboardOverview:
        async with unit_of_work(db):
            result = await self._build(db, manager_id, query)
            self._audit(db, AuditAction.DASHBOARD_VIEWED, manager_id, query)
            return result

    async def export_data(
        self, db: AsyncSession, manager_id: UUID, body: ExportRequest
    ) -> DashboardOverview:
        """Cùng số liệu và cùng quyết định ẩn như màn hình (FR-MGR-02)."""
        async with unit_of_work(db):
            result = await self._build(db, manager_id, body)
            self._audit(db, AuditAction.DASHBOARD_EXPORTED, manager_id, body, body.format.value)
            return result

    async def _build(
        self, db: AsyncSession, manager_id: UUID, query: DashboardQuery | ExportRequest
    ) -> DashboardOverview:
        if (query.scope_type is ScopeType.COMPANY) != (query.scope_id is None):
            detail = Detail(
                "Cần chọn đúng một Phòng ban hoặc Khối; toàn công ty thì bỏ trống.",
                field="scopeId",
                code="INVALID_SCOPE",
            )
            raise AppError(ErrorCode.COMMON_422, [detail])
        period = Period(query.period_type, query.from_, query.to)
        periods.check(period, company=query.scope_type is ScopeType.COMPANY)
        scope = await self._scope(db, manager_id, query.scope_type, query.scope_id)
        k = await k_anonymity_threshold(db)
        values, hidden = await self._view(db, scope, period, k, remember=True)
        active = (
            await self._accounts.count_active_employees(db, scope.department_ids)
            if scope.department_ids is None or scope.department_ids
            else 0
        )

        def shown(name: str) -> suppression.Masked:
            value, people = values[(_SUMMARY, name)]
            return suppression.mask(value, people, (_SUMMARY, name) in hidden)

        def series(dimension: str) -> list[DashboardCell]:
            cells = []
            for code in _DISTRIBUTIONS[dimension]:
                value, people = values[(dimension, code)]
                is_hidden = (dimension, code) in hidden
                cells.append(
                    DashboardCell(
                        code=code,
                        count=suppression.mask(value, people, is_hidden),
                        suppressed=is_hidden,
                        reason=suppression.reason(people, k) if is_hidden else None,
                    )
                )
            return cells

        headcount = suppression.mask(active, active, suppression.is_small(active, k))
        total = shown("total_ai_sessions")
        submitted, confirmed = shown("submitted_chat_sessions"), shown("confirmed_sos_sessions")
        forwarded = (
            submitted + confirmed
            if isinstance(submitted, int) and isinstance(confirmed, int)
            else None
        )
        return DashboardOverview(
            scope=ScopeInfo(
                type=scope.type, id=scope.id, name=scope.name, active_employees=headcount
            ),
            period=PeriodInfo(type=period.type, to=period.end, **{"from": period.start}),
            k_threshold=k,
            summary=DashboardSummary(
                unique_ai_employees=shown("unique_ai_employees"),
                ai_adoption_rate_percent=_percent(shown("unique_ai_employees"), headcount, cap=100),
                total_ai_sessions=total,
                submitted_chat_sessions=submitted,
                confirmed_sos_sessions=confirmed,
                structured_assessments=shown("structured_assessments"),
                unique_submitters=shown("unique_submitters"),
                submission_rate_percent=_percent(forwarded, total),
                active_plans=shown("active_plans"),
            ),
            issue_category_distribution=series("issue"),
            severity_distribution_latest_per_case=series("severity"),
            progress_distribution_latest_per_case=series("progress"),
            wellness=Wellness(
                relax_completed=shown("relax_completed"), games_played=shown("games_played")
            ),
            comparison=await self._comparison(db, scope, period, k, values, hidden),
        )

    async def _view(
        self, db: AsyncSession, scope: _Scope, period: Period, k: int, *, remember: bool
    ) -> tuple[Figures, set[Cell]]:
        family = periods.family(period)
        events = await repository.events_between(
            db,
            min(p.start for p in family),
            max(p.end for p in family),
            department_id=scope.id if scope.type is ScopeType.DEPARTMENT else None,
            group_id=scope.id if scope.type is ScopeType.GROUP else None,
        )
        found = {p: figures(events, p) for p in {*family, period}}
        stored = await repository.suppressed(db, scope.key, [p.key for p in found])
        hidden = hidden_cells(list(found.values()), k, {(s.dimension, s.code) for s in stored})
        values = found[period]
        if remember:
            await repository.remember_suppressed(
                db,
                [
                    {
                        "id": str(uuid4()),
                        "scope_key": scope.key,
                        "period_key": period.key,
                        "dimension": dimension,
                        "code": code,
                        "reason": suppression.reason(values[(dimension, code)][1], k),
                    }
                    for dimension, code in sorted(hidden)
                ],
            )
        return values, hidden

    async def _comparison(
        self,
        db: AsyncSession,
        scope: _Scope,
        period: Period,
        k: int,
        values: Figures,
        hidden: set[Cell],
    ) -> Comparison | None:
        """Chỉ ở phạm vi toàn công ty: so với kỳ liền trước."""
        if scope.type is not ScopeType.COMPANY:
            return None
        before = periods.previous(period)
        old_values, old_hidden = await self._view(db, scope, before, k, remember=False)

        def change(name: str) -> float | None:
            cell = (_SUMMARY, name)
            if cell in hidden or cell in old_hidden or old_values[cell][0] == 0:
                return None
            return round((values[cell][0] - old_values[cell][0]) * 100 / old_values[cell][0], 1)

        return Comparison(
            previous_from=before.start,
            previous_to=before.end,
            unique_ai_employees_change_percent=change("unique_ai_employees"),
            total_ai_sessions_change_percent=change("total_ai_sessions"),
        )

    async def _granted(
        self, db: AsyncSession, manager_id: UUID
    ) -> tuple[bool, set[UUID], set[UUID]]:
        """(được xem toàn công ty, các Khối, các phòng ban kể cả phòng thuộc Khối được gán)."""
        scopes = (await scopes_of(db, [manager_id]))[manager_id]
        company = any(s.type is ScopeType.COMPANY for s in scopes)
        groups = {s.target.id for s in scopes if s.type is ScopeType.GROUP and s.target}
        departments = {s.target.id for s in scopes if s.type is ScopeType.DEPARTMENT and s.target}
        chart = await org_chart(db)
        departments |= {d.unit.id for d in chart.departments if d.group_id in groups}
        return company, groups, departments

    async def _scope(
        self, db: AsyncSession, manager_id: UUID, kind: ScopeType, target: UUID | None
    ) -> _Scope:
        company, groups, departments = await self._granted(db, manager_id)
        chart = await org_chart(db)
        found = _find(chart, kind, target)
        allowed = company or (
            (kind is ScopeType.GROUP and target in groups)
            or (kind is ScopeType.DEPARTMENT and target in departments)
        )
        # Ngoài quyền và không tồn tại trả cùng một lỗi.
        if not allowed or found is None:
            raise AppError(ErrorCode.COMMON_403)
        name, department_ids = found
        return _Scope(kind, target, name, department_ids)

    def _audit(
        self,
        db: AsyncSession,
        action: AuditAction,
        manager_id: UUID,
        query: DashboardQuery | ExportRequest,
        file_format: str | None = None,
    ) -> None:
        metadata = {
            "scopeType": query.scope_type.value,
            "scopeId": str(query.scope_id) if query.scope_id else None,
            "periodType": query.period_type.value,
            "from": query.from_.isoformat(),
            "to": query.to.isoformat(),
        }
        if file_format:
            metadata["format"] = file_format
        record(db, action, actor_id=manager_id, metadata=metadata)


def _find(
    chart: OrgChart, kind: ScopeType, target: UUID | None
) -> tuple[str, list[UUID] | None] | None:
    if kind is ScopeType.COMPANY:
        return COMPANY_NAME, None
    if kind is ScopeType.GROUP:
        for group in chart.groups:
            if group.id == target:
                return group.name, [d.unit.id for d in chart.departments if d.group_id == target]
        return None
    for department in chart.departments:
        if department.unit.id == target:
            return department.unit.name, [department.unit.id]
    return None


def _percent(
    part: suppression.Masked | None, whole: suppression.Masked, cap: float | None = None
) -> float | None:
    """None khi tử số hoặc mẫu số bị ẩn, hoặc mẫu số bằng 0."""
    if not isinstance(part, int) or not isinstance(whole, int) or whole == 0:
        return None
    value = round(part * 100 / whole, 1)
    return min(value, cap) if cap is not None else value
