"""Tổng hợp số liệu ẩn danh cho Quản lý (docs/08 mục 4.1, FR-MGR-01).

Mỗi con số đi kèm số nhân viên duy nhất đứng sau nó; dưới ngưỡng k thì ẩn. Ô đã ẩn ở một tháng thì
ẩn cả quý và các tháng cùng quý. Công ty, Khối và phòng ban được xét cùng lúc để không lấy phạm vi
lớn trừ các phạm vi nhỏ mà ra một ô đã ẩn. Quyết định ẩn được ghi lại và không bao giờ bỏ.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.modules.analytics import periods, repository, suppression
from app.modules.analytics.codes import IssueCategory, ProgressStatus, SeverityLevel
from app.modules.analytics.periods import Period, PeriodType
from app.modules.analytics.repository import EventRow
from app.modules.analytics.schemas import (
    SENSITIVE_SUMMARY,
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
class Rollup:
    """Một phép cộng giữa các phạm vi: tổng = các phạm vi con + phần không thuộc phạm vi nào."""

    total: str
    parts: tuple[str, ...]
    # Số liệu của phần không thuộc phạm vi con nào, theo từng kỳ.
    rest: list[Figures]


@dataclass(frozen=True, slots=True)
class _Scope:
    type: ScopeType
    id: UUID | None
    name: str
    # None: mọi phòng ban.
    department_ids: list[UUID] | None

    @property
    def key(self) -> str:
        return _key(self.type, self.id)


def _key(kind: ScopeType, target: UUID | None) -> str:
    return kind.value if target is None else f"{kind.value}:{target}"


def tree(
    events: list[EventRow], found_periods: Sequence[Period]
) -> tuple[dict[str, list[Figures]], list[Rollup]]:
    """Số liệu của mọi phạm vi có sự kiện, và các phép cộng nối chúng với nhau.

    Phòng ban đổi Khối giữa chừng được tính là con của cả hai Khối.
    """
    company = _key(ScopeType.COMPANY, None)
    members: dict[str, list[EventRow]] = {company: events}
    parts: dict[str, set[str]] = {company: set()}
    rest: dict[str, list[EventRow]] = {company: []}
    for event in events:
        department = group = None
        if event.department_id is not None:
            department = _key(ScopeType.DEPARTMENT, event.department_id)
            members.setdefault(department, []).append(event)
        if event.group_id is not None:
            group = _key(ScopeType.GROUP, event.group_id)
            members.setdefault(group, []).append(event)
            parts[company].add(group)
            parts.setdefault(group, set())
        parent = group or company
        if department is not None:
            parts[parent].add(department)
        else:
            rest.setdefault(parent, []).append(event)

    def per_period(rows: list[EventRow]) -> list[Figures]:
        return [figures(rows, p) for p in found_periods]

    found = {node: per_period(rows) for node, rows in sorted(members.items())}
    # Khối trước, công ty sau: ẩn ở dưới rồi mới xét lên trên.
    totals = sorted(parts, key=lambda node: (node == company, node))
    rollups = [
        Rollup(node, tuple(sorted(parts[node])), per_period(rest.get(node, []))) for node in totals
    ]
    return found, rollups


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


def hidden_cells(
    found: Mapping[str, list[Figures]],
    rollups: Sequence[Rollup],
    k: int,
    already: Mapping[str, set[Cell]],
) -> dict[str, set[Cell]]:
    """Ô phải ẩn của mọi phạm vi, chung cho cả họ kỳ: lặp tới khi không còn thêm ô nào.

    Ba chiều ảnh hưởng lẫn nhau: trong một dãy phân bổ, giữa các kỳ lồng nhau và giữa các phạm vi.
    """
    hidden = {node: set(already.get(node, ())) for node in found}
    while True:
        before = sum(map(len, hidden.values()))
        for node, per_period in found.items():
            for values in per_period:
                _hide_within(values, k, hidden[node])
        for rollup in rollups:
            for index, rest in enumerate(rollup.rest):
                for cell, (_, rest_people) in rest.items():
                    total_hidden, part = suppression.hidden_in_sum(
                        cell in hidden[rollup.total],
                        {node: found[node][index][cell][1] for node in rollup.parts},
                        {node for node in rollup.parts if cell in hidden[node]},
                        rest_people,
                        k,
                    )
                    if total_hidden:
                        hidden[rollup.total].add(cell)
                    if part is not None:
                        hidden[part].add(cell)
                    _unpin_sum(found, rollup, index, cell, rest_people, hidden)
        if sum(map(len, hidden.values())) == before:
            return hidden


def _hide_within(values: Figures, k: int, hidden: set[Cell]) -> None:
    """Một phạm vi, một kỳ: ô tổng hợp dưới ngưỡng và ẩn bù trong từng dãy phân bổ."""
    for cell, (_, people) in values.items():
        if cell[0] == _SUMMARY and suppression.is_small(people, k):
            hidden.add(cell)
    for dimension, codes in _DISTRIBUTIONS.items():
        counts = {code: values[(dimension, code)][1] for code in codes}
        marked = {code for d, code in hidden if d == dimension}
        hidden |= {(dimension, code) for code in suppression.hidden_in_series(counts, k, marked)}
    _unpin_series(values, hidden)


def _capped(cell: Cell) -> bool:
    """Con số chính là số người (dãy phân bổ, số người duy nhất), không phải số lượt."""
    return cell[0] in _DISTRIBUTIONS or cell[1] in _PEOPLE_COUNTS


def _label(figure: tuple[int, int]) -> suppression.Masked:
    return suppression.mask(figure[0], figure[1], hidden=True)


def _unpin_sum(
    found: Mapping[str, list[Figures]],
    rollup: Rollup,
    index: int,
    cell: Cell,
    rest_people: int,
    hidden: dict[str, set[Cell]],
) -> None:
    """Tổng trừ các phạm vi con còn hiện ra tổng của các con bị ẩn; đoán ra một con thì ẩn bù.

    Phần không thuộc phạm vi nào khác 0 thì không ai biết được tổng của các con bị ẩn.
    """
    masked = [node for node in rollup.parts if cell in hidden[node]]
    if rest_people or not masked:
        return
    shown = sum(found[node][index][cell][0] for node in rollup.parts if cell not in hidden[node])
    total = found[rollup.total][index][cell]
    capped = _capped(cell)
    if cell in hidden[rollup.total]:
        spans = suppression.span_of([_label(total)], capped=capped)
    else:
        spans = [(total[0], total[0])]
    labels = [_label(found[node][index][cell]) for node in masked]
    if not suppression.pinned(labels, _shift(spans, -shown), capped=capped):
        return
    others = [
        (found[node][index][cell][1], node)
        for node in rollup.parts
        if cell not in hidden[node] and found[node][index][cell][1] > 0
    ]
    if others:
        hidden[min(others)[1]].add(cell)
    elif cell not in hidden[rollup.total]:
        hidden[rollup.total].add(cell)


def _unpin_series(values: Figures, hidden: set[Cell]) -> None:
    """Mỗi phiếu có đúng một mức độ và một trạng thái tiến triển, nên hai dãy cùng tổng.

    Phần của dãy này cho biết tổng các ô bị ẩn của dãy kia. Tổng ấy đoán ra được một ô thì ẩn bù
    thêm ở dãy bị đoán; dãy đó hết ô để ẩn thì ẩn ở dãy kia.
    """
    sides = []
    for dimension in ("severity", "progress"):
        cells = [(dimension, code) for code in _DISTRIBUTIONS[dimension]]
        labels = [_label(values[cell]) for cell in cells if cell in hidden]
        shown = sum(values[cell][0] for cell in cells if cell not in hidden)
        sides.append((cells, labels, shown))
    for (cells, labels, shown), (other_cells, other_labels, other_shown) in (sides, sides[::-1]):
        # shown + tổng ô ẩn của mình = other_shown + tổng ô ẩn của dãy kia.
        spans = _shift(suppression.span_of(other_labels, capped=True), other_shown - shown)
        if suppression.pinned(labels, spans, capped=True):
            if not _hide_smallest(values, hidden, cells):
                _hide_smallest(values, hidden, other_cells)
            return


def _shift(spans: list[suppression.Span], by: int) -> list[suppression.Span]:
    return [(low + by, high + by) for low, high in spans]


def _hide_smallest(values: Figures, hidden: set[Cell], cells: Sequence[Cell]) -> bool:
    shown = [
        (values[cell][1], position, cell)
        for position, cell in enumerate(cells)
        if cell not in hidden and values[cell][1] > 0
    ]
    if shown:
        hidden.add(min(shown)[2])
    return bool(shown)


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
        # Kỳ Tuần và Tùy chọn chồng lấn nhau được, nên trừ hai kỳ có thể lộ một người: chỉ hiện số
        # sử dụng, số liệu về hỗ trợ tâm lý xem theo Tháng hoặc Quý (NFR-SEC-04).
        restricted = scope.type is ScopeType.COMPANY and period.type in (
            PeriodType.WEEK,
            PeriodType.CUSTOM,
        )
        active = (
            await self._accounts.count_active_employees(db, scope.department_ids)
            if scope.department_ids is None or scope.department_ids
            else 0
        )

        def shown(name: str) -> suppression.Masked:
            value, people = values[(_SUMMARY, name)]
            return suppression.mask(value, people, (_SUMMARY, name) in hidden)

        def series(dimension: str) -> list[DashboardCell]:
            if restricted:
                return []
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
        summary = DashboardSummary(
            unique_ai_employees=shown("unique_ai_employees"),
            ai_adoption_rate_percent=_percent(shown("unique_ai_employees"), headcount, cap=100),
            total_ai_sessions=total,
            submitted_chat_sessions=submitted,
            confirmed_sos_sessions=confirmed,
            structured_assessments=shown("structured_assessments"),
            unique_submitters=shown("unique_submitters"),
            submission_rate_percent=_percent(forwarded, total),
            active_plans=shown("active_plans"),
        )
        if restricted:
            summary = summary.model_copy(update=dict.fromkeys(SENSITIVE_SUMMARY))
        return DashboardOverview(
            scope=ScopeInfo(
                type=scope.type, id=scope.id, name=scope.name, active_employees=headcount
            ),
            period=PeriodInfo(type=period.type, to=period.end, **{"from": period.start}),
            k_threshold=k,
            sensitive_restricted=restricted,
            summary=summary,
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
            db, min(p.start for p in family), max(p.end for p in family)
        )
        # Giữ thứ tự cố định để cùng dữ liệu cho cùng quyết định ẩn.
        found_periods = list(dict.fromkeys([*family, period]))
        found, rollups = tree(events, found_periods)
        if scope.key not in found:
            found[scope.key] = [figures([], p) for p in found_periods]
        stored: dict[str, set[Cell]] = {}
        for row in await repository.suppressed(db, list(found), [p.key for p in found_periods]):
            stored.setdefault(row.scope_key, set()).add((row.dimension, row.code))
        hidden = hidden_cells(found, rollups, k, stored)
        index = found_periods.index(period)
        if remember:
            # Ghi cho mọi phạm vi: ô ẩn bù ở phạm vi khác cũng không được hiện lại về sau.
            await repository.remember_suppressed(
                db,
                [
                    {
                        "id": str(uuid4()),
                        "scope_key": node,
                        "period_key": period.key,
                        "dimension": dimension,
                        "code": code,
                        "reason": suppression.reason(found[node][index][(dimension, code)][1], k),
                    }
                    for node, cells in sorted(hidden.items())
                    for dimension, code in sorted(cells)
                ],
            )
        return found[scope.key][index], hidden[scope.key]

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
