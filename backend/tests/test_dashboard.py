"""Dashboard Quản lý: ẩn ô k-anonymity, ẩn bù, quyền phạm vi và tệp xuất (FR-MGR-01, FR-MGR-02)."""

import csv
import io
import json
from datetime import date
from typing import Any
from uuid import UUID, uuid4

from app.core.auth import Role
from app.modules.analytics.suppression import hidden_in_series, hidden_in_sum, pinned
from tests.support import Api, User, World, detail_codes, error_code

MARCH = {"periodType": "MONTH", "from": "2026-03-01", "to": "2026-03-31", "scopeType": "COMPANY"}
QUARTER = {**MARCH, "periodType": "QUARTER", "from": "2026-01-01"}
OVERVIEW = "/manager/dashboard/overview"
EXPORTS = "/manager/dashboard-exports"


def people(prefix: str, count: int) -> list[str]:
    return [f"{prefix}{index}".ljust(64, "0") for index in range(count)]


async def events(
    world: World,
    event_type: str,
    employees: list[str],
    *,
    day: str = "2026-03-10",
    department_id: UUID | None = None,
    group_id: UUID | None = None,
    codes: dict[str, Any] | None = None,
) -> None:
    """Ghi thẳng sự kiện vào DB; mỗi nhân viên một sự kiện, mã hồ sơ trùng mã nhân viên."""
    for employee in employees:
        await world.database.run(
            "INSERT INTO anonymized_stat_events (id, department_id, group_id, "
            "employee_anon_hash, case_anon_hash, event_type, metadata_codes, event_date) "
            "VALUES ($1, $2, $3, $4, $4, $5, $6::jsonb, $7)",
            uuid4(),
            department_id,
            group_id,
            employee,
            event_type,
            json.dumps(codes or {}),
            date.fromisoformat(day),
        )


async def evaluations(
    world: World,
    employees: list[str],
    severity: str,
    *,
    day: str = "2026-03-10",
    department_id: UUID | None = None,
    group_id: UUID | None = None,
    progress: str = "NEW",
) -> None:
    codes = {
        "severity_level": severity,
        "progress_status": progress,
        "issue_category_codes": ["WORKLOAD"],
    }
    await events(
        world,
        "EVALUATION_SAVED",
        employees,
        day=day,
        department_id=department_id,
        group_id=group_id,
        codes=codes,
    )


async def manager(world: World, *scopes: tuple[str, UUID]) -> Api:
    """Quản lý chỉ có đúng các phạm vi đã cho; không cho gì thì xem toàn công ty."""
    user: User = await world.user(Role.MANAGER)
    if scopes:
        await world.database.run("DELETE FROM manager_scopes WHERE manager_user_id = $1", user.id)
        for kind, target in scopes:
            column = "group_id" if kind == "GROUP" else "department_id"
            await world.database.run(
                f"INSERT INTO manager_scopes (id, manager_user_id, scope_type, {column}) "
                "VALUES ($1, $2, $3, $4)",
                uuid4(),
                user.id,
                kind,
                target,
            )
    return await world.login_as(user)


async def overview(client: Api, **params: Any) -> dict[str, Any]:
    response = await client.get(OVERVIEW, params={**MARCH, **params})
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()["data"]
    return data


def cells(data: dict[str, Any], name: str) -> dict[str, Any]:
    return {cell["code"]: cell["count"] for cell in data[name]}


def test_complementary_suppression() -> None:
    """Một ô ẩn thì ẩn thêm ô nhỏ nhất khác 0; hai ô ẩn hoặc không ô nào thì thôi."""
    assert hidden_in_series({"a": 3, "b": 9, "c": 7, "d": 0}, 5, ()) == {"a", "c"}
    assert hidden_in_series({"a": 3, "b": 4, "c": 7}, 5, ()) == {"a", "b"}
    assert hidden_in_series({"a": 6, "b": 9}, 5, ()) == set()
    assert hidden_in_series({"a": 3, "b": 0}, 5, ()) == {"a"}
    assert hidden_in_series({"a": 8, "b": 9, "c": 7}, 5, ("b",)) == {"b", "c"}


def test_suppression_across_scopes() -> None:
    parts = {"a": 3, "b": 8, "c": 9, "d": 0}
    # Chỉ một phạm vi con bị ẩn thì ẩn thêm con nhỏ nhất khác 0.
    assert hidden_in_sum(False, parts, {"a"}, 0, 5) == (False, "b")
    assert hidden_in_sum(False, parts, {"a", "b"}, 0, 5) == (False, None)
    assert hidden_in_sum(False, parts, set(), 0, 5) == (False, None)
    # Không còn con nào để ẩn thì ẩn cả tổng.
    assert hidden_in_sum(False, {"a": 3, "d": 0}, {"a"}, 0, 5) == (True, None)
    # Tổng đã ẩn thì các con không được cộng lại mà ra.
    assert hidden_in_sum(True, parts, set(), 0, 5) == (False, "a")
    assert hidden_in_sum(True, parts, {"c"}, 0, 5) == (False, None)
    # Phần không thuộc phạm vi nào: che được một con đã ẩn; nhỏ hơn k thì phải được che.
    assert hidden_in_sum(False, parts, {"a"}, 2, 5) == (False, None)
    assert hidden_in_sum(False, parts, set(), 2, 5) == (False, "a")
    assert hidden_in_sum(False, parts, set(), 12, 5) == (False, None)


def test_hidden_cells_pinned_by_their_sum() -> None:
    """Biết tổng các ô bị ẩn mà tổng ấy chỉ khớp một cách chia thì đoán ra từng ô."""
    few, hidden = "<5", "Ẩn bảo mật"
    assert pinned([few, few], [(2, 2)], capped=True)
    assert pinned([few, few], [(8, 8)], capped=True)
    assert not pinned([few, few], [(3, 3)], capped=True)
    assert pinned([few], [(3, 3)], capped=True)
    # "Ẩn bảo mật" là 0 hoặc từ 5 trở lên.
    assert pinned([few, hidden], [(6, 6)], capped=True)
    assert pinned([few, hidden], [(3, 3)], capped=True)
    assert not pinned([few, hidden], [(7, 7)], capped=True)
    assert pinned([few, hidden, hidden], [(6, 6)], capped=True)
    assert not pinned([few, hidden, hidden], [(9, 9)], capped=True)
    # Biết một ô bằng 0 thì không lộ ai.
    assert not pinned([hidden, hidden], [(0, 0)], capped=True)
    # Số lượt: "<5" nói về số người, nên chỉ chặn dưới.
    assert pinned([few, few], [(2, 2)], capped=False)
    assert not pinned([few, few], [(8, 8)], capped=False)
    # Chỉ biết khoảng của tổng.
    assert not pinned([few, few], [(2, 8)], capped=True)
    assert pinned([few, few], [(0, 2)], capped=True)


async def severity(client: Api, level: str = "L5_CRITICAL", **params: Any) -> Any:
    return cells(await overview(client, **params), "severityDistributionLatestPerCase")[level]


def department_scope(department_id: UUID) -> dict[str, str]:
    return {"scopeType": "DEPARTMENT", "scopeId": str(department_id)}


async def test_hidden_cell_cannot_be_subtracted_from_the_company(world: World) -> None:
    """Công ty trừ các phòng ban còn hiện không được ra số của phòng bị ẩn."""
    a, b, c = [await world.department(code) for code in ("AA", "BB", "CC")]
    await evaluations(world, people("a", 3), "L5_CRITICAL", department_id=a.id)
    await evaluations(world, people("b", 8), "L5_CRITICAL", department_id=b.id)
    await evaluations(world, people("c", 9), "L5_CRITICAL", department_id=c.id)
    client = await manager(world)

    # Xem phòng B trước: quyết định đã xét cả cây phạm vi, không phụ thuộc thứ tự xem.
    assert await severity(client, **department_scope(b.id)) == "Ẩn bảo mật"
    assert await severity(client) == 20
    assert await severity(client, **department_scope(a.id)) == "<5"
    assert await severity(client, **department_scope(c.id)) == 9

    await evaluations(world, people("d", 10), "L5_CRITICAL", department_id=a.id)
    assert await severity(client, **department_scope(a.id)) == "Ẩn bảo mật"
    assert await severity(client, **department_scope(b.id)) == "Ẩn bảo mật"


async def test_two_small_departments_with_a_known_sum_are_covered(world: World) -> None:
    """Công ty trừ phòng C ra 2, mà hai phòng còn lại đều "<5": cả hai là 1, nên ẩn thêm C."""
    a, b, c = [await world.department(code) for code in ("AA", "BB", "CC")]
    await evaluations(world, people("a", 1), "L5_CRITICAL", department_id=a.id)
    await evaluations(world, people("b", 1), "L5_CRITICAL", department_id=b.id)
    await evaluations(world, people("c", 10), "L5_CRITICAL", department_id=c.id)
    client = await manager(world)

    assert await severity(client) == 12
    assert await severity(client, **department_scope(a.id)) == "<5"
    assert await severity(client, **department_scope(b.id)) == "<5"
    assert await severity(client, **department_scope(c.id)) == "Ẩn bảo mật"


async def test_severity_total_cannot_pin_hidden_progress(world: World) -> None:
    """Hai dãy cùng tổng: dãy mức độ hiện đủ thì tổng hai ô tiến triển bị ẩn là 12 - 10 = 2."""
    await evaluations(world, people("a", 1), "L2_MILD")
    await evaluations(world, people("b", 1), "L2_MILD", progress="IN_PROGRESS")
    await evaluations(world, people("c", 10), "L2_MILD", progress="IMPROVING")

    data = await overview(await manager(world))

    assert cells(data, "severityDistributionLatestPerCase")["L2_MILD"] == 12
    progress = cells(data, "progressDistributionLatestPerCase")
    assert progress["NEW"] == "<5"
    assert progress["IN_PROGRESS"] == "<5"
    assert progress["IMPROVING"] == "Ẩn bảo mật"
    assert progress["STABILIZED"] == 0


async def test_hidden_group_hides_its_only_department(world: World) -> None:
    tech, sales = uuid4(), uuid4()
    for group_id, code in ((tech, "TECH"), (sales, "SALES")):
        await world.database.run(
            "INSERT INTO department_groups (id, code, name) VALUES ($1, $2, $2)", group_id, code
        )
    d = await world.department("DD", group_id=tech)
    f = await world.department("FF", group_id=sales)
    e = await world.department("EE")
    await evaluations(world, people("d", 3), "L5_CRITICAL", department_id=d.id, group_id=tech)
    await evaluations(world, people("f", 8), "L5_CRITICAL", department_id=f.id, group_id=sales)
    await evaluations(world, people("e", 10), "L5_CRITICAL", department_id=e.id)
    client = await manager(world)

    assert await severity(client) == 21
    assert await severity(client, scopeType="GROUP", scopeId=str(tech)) == "<5"
    assert await severity(client, **department_scope(d.id)) == "<5"
    # Khối Kinh doanh bị ẩn bù, nên phòng duy nhất của khối cũng phải ẩn.
    assert await severity(client, scopeType="GROUP", scopeId=str(sales)) == "Ẩn bảo mật"
    assert await severity(client, **department_scope(f.id)) == "Ẩn bảo mật"
    assert await severity(client, **department_scope(e.id)) == 10


async def test_small_groups_are_hidden(world: World) -> None:
    four = people("a", 4)
    await events(world, "AI_SESSION", four)
    await events(world, "AI_SESSION", four)
    await events(world, "CHAT_SUBMITTED", people("b", 6))
    await evaluations(world, people("c", 3), "L5_CRITICAL")
    await evaluations(world, people("d", 8), "L2_MILD")
    await evaluations(world, people("e", 6), "L1_STABLE")

    data = await overview(await manager(world))

    summary = data["summary"]
    # 8 phiên nhưng chỉ 4 người đứng sau.
    assert summary["uniqueAiEmployees"] == "<5"
    assert summary["totalAiSessions"] == "<5"
    assert summary["submissionRatePercent"] is None
    assert summary["aiAdoptionRatePercent"] is None
    assert summary["submittedChatSessions"] == 6
    assert summary["confirmedSosSessions"] == 0

    severity = {c["code"]: c for c in data["severityDistributionLatestPerCase"]}
    assert severity["L5_CRITICAL"] == {
        "code": "L5_CRITICAL",
        "count": "<5",
        "suppressed": True,
        "reason": "BELOW_K_THRESHOLD",
    }
    # Ẩn bù ô khác 0 nhỏ nhất, nên lấy tổng trừ ra không tính được L5.
    assert severity["L1_STABLE"]["count"] == "Ẩn bảo mật"
    assert severity["L1_STABLE"]["reason"] == "COMPLEMENTARY_SUPPRESSION"
    assert severity["L2_MILD"]["count"] == 8
    assert severity["L3_MODERATE"] == {
        "code": "L3_MODERATE",
        "count": 0,
        "suppressed": False,
        "reason": None,
    }
    assert cells(data, "issueCategoryDistribution")["WORKLOAD"] == 17
    assert len(data["issueCategoryDistribution"]) == 9
    assert data["wellness"] == {"relaxCompleted": 0, "gamesPlayed": 0}


async def test_latest_evaluation_of_each_case_counts(world: World) -> None:
    six = people("a", 6)
    await evaluations(world, six, "L4_HIGH")
    await evaluations(world, six, "L2_MILD", day="2026-03-20")
    severity = cells(await overview(await manager(world)), "severityDistributionLatestPerCase")
    assert severity["L4_HIGH"] == 0
    assert severity["L2_MILD"] == 6


async def test_hidden_cell_stays_hidden_across_periods(world: World) -> None:
    """Ô ẩn ở một tháng thì ẩn cả quý, và đã ẩn thì không hiện lại dù dữ liệu đến thêm."""
    client = await manager(world)
    await evaluations(world, people("a", 2), "L5_CRITICAL", day="2026-02-10")
    await evaluations(world, people("b", 9), "L5_CRITICAL")

    quarter = await overview(client, **QUARTER)
    assert cells(quarter, "severityDistributionLatestPerCase")["L5_CRITICAL"] == "Ẩn bảo mật"
    march = await overview(client)
    assert cells(march, "severityDistributionLatestPerCase")["L5_CRITICAL"] == "Ẩn bảo mật"

    await evaluations(world, people("c", 20), "L5_CRITICAL", day="2026-02-12")
    february = await overview(client, **{"from": "2026-02-01", "to": "2026-02-28"})
    assert cells(february, "severityDistributionLatestPerCase")["L5_CRITICAL"] == "Ẩn bảo mật"
    stored = await world.database.run(
        "SELECT period_key FROM dashboard_suppressions WHERE dimension = 'severity' "
        "AND code = 'L5_CRITICAL' ORDER BY period_key"
    )
    assert [row["period_key"] for row in stored] == [
        "MONTH:2026-02",
        "MONTH:2026-03",
        "QUARTER:2026-Q1",
    ]


async def test_period_rules(world: World) -> None:
    department = await world.department()
    client = await manager(world)
    one = {"scopeType": "DEPARTMENT", "scopeId": str(department.id)}
    invalid: list[dict[str, str]] = [
        {"from": "2026-03-31", "to": "2026-03-01"},
        {"from": "2026-03-02"},
        {"periodType": "QUARTER", "from": "2026-02-01", "to": "2026-04-30"},
        {"periodType": "WEEK", "from": "2026-03-03", "to": "2026-03-09"},
        {"periodType": "WEEK", "from": "2026-03-02", "to": "2026-03-10"},
        {"periodType": "CUSTOM", "from": "2025-01-01", "to": "2026-03-31"},
        {"periodType": "WEEK", "from": "2026-03-02", "to": "2026-03-08", **one},
        {"periodType": "CUSTOM", "from": "2026-03-02", "to": "2026-03-20", **one},
    ]
    for params in invalid:
        response = await client.get(OVERVIEW, params={**MARCH, **params})
        assert response.status_code == 422, params
        assert error_code(response) == "ERR-MGR-001", params
    await overview(client, **{"periodType": "WEEK", "from": "2026-03-02", "to": "2026-03-08"})
    await overview(client, **{"periodType": "CUSTOM", "from": "2026-03-05", "to": "2026-03-20"})
    for params in ({"scopeId": str(department.id)}, {"scopeType": "DEPARTMENT"}):
        response = await client.get(OVERVIEW, params={**MARCH, **params})
        assert response.status_code == 422
        assert detail_codes(response) == {"INVALID_SCOPE"}


SENSITIVE = (
    "submittedChatSessions",
    "confirmedSosSessions",
    "structuredAssessments",
    "uniqueSubmitters",
    "submissionRatePercent",
    "activePlans",
)
WEEK = {"periodType": "WEEK", "from": "2026-03-09", "to": "2026-03-15"}
CUSTOM = {"periodType": "CUSTOM", "from": "2026-03-05", "to": "2026-03-20"}


async def test_company_week_and_custom_show_usage_only(world: World) -> None:
    """Kỳ Tuần và Tùy chọn chồng lấn được, nên số về hỗ trợ tâm lý chỉ xem theo Tháng, Quý."""
    await events(world, "AI_SESSION", people("a", 6))
    await events(world, "CHAT_SUBMITTED", people("b", 6))
    await events(world, "PLAN_ACTIVE", people("c", 6))
    await evaluations(world, people("d", 6), "L3_MODERATE")
    client = await manager(world)

    for period in (WEEK, CUSTOM):
        data = await overview(client, **period)
        assert data["sensitiveRestricted"] is True
        assert all(data["summary"][name] is None for name in SENSITIVE)
        assert data["summary"]["uniqueAiEmployees"] == 6
        assert data["summary"]["totalAiSessions"] == 6
        assert data["issueCategoryDistribution"] == []
        assert data["severityDistributionLatestPerCase"] == []
        assert data["progressDistributionLatestPerCase"] == []
        assert data["comparison"] is not None

    month = await overview(client)
    assert month["sensitiveRestricted"] is False
    assert month["summary"]["submittedChatSessions"] == 6
    assert month["summary"]["activePlans"] == 6
    assert cells(month, "severityDistributionLatestPerCase")["L3_MODERATE"] == 6

    exported = await client.post(EXPORTS, json={**MARCH, **WEEK, "format": "CSV"})
    assert exported.status_code == 200, exported.text
    text = exported.content.decode("utf-8-sig")
    assert "chỉ xem theo Tháng hoặc Quý" in text
    rows = list(csv.reader(io.StringIO(text)))
    values = {row[1]: row[2] for row in rows if len(row) == 3}
    assert values["Số nhân viên đã trò chuyện với AI"] == "6"
    for label in ("Phiên nhân viên chủ động gửi", "Kế hoạch hỗ trợ lập trong kỳ", "Mức 3 - Vừa"):
        assert label not in values
    pdf = await client.post(EXPORTS, json={**MARCH, **CUSTOM, "format": "PDF"})
    assert pdf.status_code == 200


async def test_scope_permissions(world: World) -> None:
    group_id = uuid4()
    await world.database.run(
        "INSERT INTO department_groups (id, code, name) VALUES ($1, 'TECH', 'Khối Công nghệ')",
        group_id,
    )
    inside = await world.department("IT", group_id=group_id)
    outside = await world.department("HR")
    await events(world, "AI_SESSION", people("a", 6), department_id=inside.id)
    await events(world, "AI_SESSION", people("b", 7), department_id=outside.id)
    client = await manager(world, ("GROUP", group_id))

    options = (await client.get("/manager/scopes")).json()["data"]
    assert options["company"] is False
    assert [g["id"] for g in options["groups"]] == [str(group_id)]
    assert [d["id"] for d in options["departments"]] == [str(inside.id)]

    data = await overview(client, scopeType="DEPARTMENT", scopeId=str(inside.id))
    assert data["summary"]["uniqueAiEmployees"] == 6
    assert data["scope"]["name"] == "Phòng IT"
    assert data["comparison"] is None

    for params in (
        {},
        {"scopeType": "DEPARTMENT", "scopeId": str(outside.id)},
        {"scopeType": "DEPARTMENT", "scopeId": str(uuid4())},
        {"scopeType": "GROUP", "scopeId": str(uuid4())},
    ):
        response = await client.get(OVERVIEW, params={**MARCH, **params})
        assert response.status_code == 403, params

    everything = (await (await manager(world)).get("/manager/scopes")).json()["data"]
    assert everything["company"] is True
    assert len(everything["departments"]) == 2


async def test_adoption_and_comparison(world: World) -> None:
    primary, backup = await world.psychologist(), await world.psychologist()
    for _ in range(10):
        await world.employee(primary, backup)
    await events(world, "AI_SESSION", people("a", 5), day="2026-02-10")
    await events(world, "AI_SESSION", people("a", 8))

    data = await overview(await manager(world))

    assert data["scope"]["activeEmployees"] == 10
    assert data["summary"]["aiAdoptionRatePercent"] == 80.0
    assert data["comparison"] == {
        "previousFrom": "2026-02-01",
        "previousTo": "2026-02-28",
        "uniqueAiEmployeesChangePercent": 60.0,
        "totalAiSessionsChangePercent": 60.0,
    }


async def test_exports_match_the_screen(world: World) -> None:
    await events(world, "AI_SESSION", people("a", 4))
    await events(world, "CHAT_SUBMITTED", people("b", 6))
    client = await manager(world)

    exported = await client.post(EXPORTS, json={**MARCH, "format": "CSV"})
    assert exported.status_code == 200, exported.text
    assert "attachment" in exported.headers["content-disposition"]
    rows = list(csv.reader(io.StringIO(exported.content.decode("utf-8-sig"))))
    values = {row[1]: row[2] for row in rows if len(row) == 3}
    assert values["Số nhân viên đã trò chuyện với AI"] == "<5"
    assert values["Phiên nhân viên chủ động gửi"] == "6"

    pdf = await client.post(EXPORTS, json={**MARCH, "format": "PDF"})
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF")

    await overview(client)
    [viewed] = await world.audit("DASHBOARD_VIEWED")
    assert json.loads(viewed["metadata"]) == {
        "scopeType": "COMPANY",
        "scopeId": None,
        "periodType": "MONTH",
        "from": "2026-03-01",
        "to": "2026-03-31",
    }
    assert [
        json.loads(e["metadata"])["format"] for e in await world.audit("DASHBOARD_EXPORTED")
    ] == [
        "CSV",
        "PDF",
    ]
