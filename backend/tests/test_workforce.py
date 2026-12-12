"""Tạo, sửa, khóa, mở lại tài khoản; mã mời; phạm vi Quản lý."""

import asyncio
from typing import Any
from uuid import uuid4

import pytest

from app.core.auth import Role
from tests.support import Api, World, detail_codes, error_code


async def _admin(world: World) -> Api:
    return await world.login_as(await world.admin())


async def _employee_body(world: World, **changes: Any) -> dict[str, Any]:
    body = {
        "fullName": "Nguyễn Văn A",
        "email": f"a-{uuid4().hex[:8]}@congty.vn",
        "role": "EMPLOYEE",
        "departmentId": str((await world.department()).id),
        "primaryPsychologistId": str((await world.psychologist()).id),
        "backupPsychologistId": str((await world.psychologist()).id),
    }
    return {k: v for k, v in (body | changes).items() if v is not ...}


# ---- tạo ----


async def test_create_employee(world: World) -> None:
    admin = await _admin(world)
    body = await _employee_body(world, email="A.Nguyen@CongTy.vn", phoneNumber=" 0901 234 567 ")
    response = await admin.create("/admin/users", json=body)
    assert response.status_code == 201
    user = response.json()["data"]
    assert (user["email"], user["status"]) == ("a.nguyen@congty.vn", "PENDING")
    assert user["inviteExpiresAt"] is not None
    located = await admin.get(response.headers["location"].removeprefix("/api/v1"))
    assert located.json()["data"] == user
    assert "WW-" in await world.last_email("a.nguyen@congty.vn")
    assert "WW-" not in response.text


async def test_create_reports_every_assignment_problem_at_once(world: World) -> None:
    admin = await _admin(world)
    busy = await world.user(Role.PSYCHOLOGIST, "PENDING")
    body = await _employee_body(
        world, departmentId=str(uuid4()), primaryPsychologistId=str(busy.id)
    )
    response = await admin.create("/admin/users", json=body)
    assert (response.status_code, error_code(response)) == (422, "ERR-AUTH-005")
    fields = {d["field"] for d in response.json()["error"]["details"]}
    assert fields == {"departmentId", "primaryPsychologistId"}

    same = str((await world.psychologist()).id)
    body = await _employee_body(world, primaryPsychologistId=same, backupPsychologistId=same)
    assert detail_codes(await admin.create("/admin/users", json=body)) == {"SAME_PERSON"}


@pytest.mark.parametrize(
    ("role", "extra"),
    [
        ("EMPLOYEE", {"primaryPsychologistId": ...}),
        ("EMPLOYEE", {"departmentId": ...}),
        ("PSYCHOLOGIST", {}),  # còn kèm Tâm lý viên phụ trách
        ("MANAGER", {"primaryPsychologistId": ..., "backupPsychologistId": ...}),  # thiếu phạm vi
    ],
)
async def test_assignment_must_fit_the_role(world: World, role: str, extra: dict[str, Any]) -> None:
    body = await _employee_body(world, role=role, **extra)
    response = await (await _admin(world)).create("/admin/users", json=body)
    assert (response.status_code, error_code(response)) == (422, "ERR-AUTH-005")
    assert await world.database.value("SELECT count(*) FROM email_outbox") == 0


async def test_duplicate_email(world: World) -> None:
    admin = await _admin(world)
    active, closed = await world.admin(), await world.user(Role.ADMIN, "DEACTIVATED")
    for user, codes in ((active, set()), (closed, {"REACTIVATE_INSTEAD"})):
        body = {"fullName": "X", "email": user.email.upper(), "role": "ADMIN"}
        response = await admin.create("/admin/users", json=body)
        assert (response.status_code, error_code(response)) == (409, "ERR-ADM-001")
        assert detail_codes(response) == codes


async def test_parallel_creates_with_one_email(world: World) -> None:
    admin = await _admin(world)
    body = {"fullName": "X", "email": "trung@congty.vn", "role": "ADMIN"}
    responses = await asyncio.gather(*(admin.create("/admin/users", json=body) for _ in range(5)))
    assert sorted(r.status_code for r in responses) == [201, 409, 409, 409, 409]


async def test_errors_never_echo_input(world: World) -> None:
    admin = await _admin(world)
    body = {"fullName": "X", "email": "bi-mat-khong-phai-email", "role": "ADMIN", "la": "bi-mat-2"}
    response = await admin.create("/admin/users", json=body)
    assert response.status_code == 422
    assert "bi-mat" not in response.text


# ---- tìm kiếm ----


async def test_list_filters_sorting_and_paging(world: World) -> None:
    client = await world.login_as(await world.admin(full_name="Z"))
    first = await world.psychologist(full_name="An 100%_A")
    second = await world.psychologist(full_name="Bình")
    employee = await world.employee(primary=first, backup=second, full_name="Chi")

    async def names(query: str) -> list[str]:
        response = await client.get(f"/admin/users?{query}")
        assert response.status_code == 200, response.text
        return [u["fullName"] for u in response.json()["data"]]

    assert await names("sort=-fullName&role=PSYCHOLOGIST") == ["Bình", "An 100%_A"]
    assert await names("q=%25_a") == ["An 100%_A"]  # ký tự đặc biệt của LIKE được hiểu đúng nghĩa
    assert await names(f"psychologistId={second.id}") == ["Chi"]
    assert await names(f"departmentId={employee.department_id}") == ["Chi"]
    assert await names("limit=1&page=2&sort=fullName&role=PSYCHOLOGIST") == ["Bình"]
    for bad in ("sort=passwordHash", "limit=101", "page=0", "khongco=1", "q=", "role=BOSS"):
        assert (await client.get(f"/admin/users?{bad}")).status_code == 422, bad


# ---- sửa ----


async def test_patch_changes_only_sent_fields(world: World) -> None:
    admin = await _admin(world)
    user = await world.psychologist(phone_number="0901234567", personal_email="x@y.vn")
    url = f"/admin/users/{user.id}"
    response = await admin.patch(url, json={"phoneNumber": None, "isAbsent": True})
    data = response.json()["data"]
    assert (data["phoneNumber"], data["personalEmail"], data["isAbsent"]) == (None, "x@y.vn", True)
    [entry] = await world.audit("USER_UPDATED")
    assert "x@y.vn" not in entry["metadata"]
    # Gửi lại y hệt thì không có gì đổi và không ghi thêm nhật ký.
    assert (await admin.patch(url, json={"phoneNumber": None})).status_code == 200
    assert len(await world.audit("USER_UPDATED")) == 1
    assert (await admin.patch(url, json={})).status_code == 422
    assert (await admin.patch(url, json={"fullName": None})).status_code == 422


async def test_role_and_psychologists_are_fixed_after_activation(world: World) -> None:
    admin = await _admin(world)
    employee, other = await world.employee(), await world.psychologist()
    for body in ({"role": "MANAGER"}, {"primaryPsychologistId": str(other.id)}):
        response = await admin.patch(f"/admin/users/{employee.id}", json=body)
        assert (response.status_code, error_code(response)) == (409, "ERR-ADM-002"), body


async def test_pending_employee_can_become_manager_and_back(world: World) -> None:
    admin = await _admin(world)
    employee = await world.employee(status="PENDING")
    url = f"/admin/users/{employee.id}"
    missing = await admin.patch(url, json={"role": "MANAGER"})
    assert (missing.status_code, error_code(missing)) == (422, "ERR-AUTH-005")
    body = {"role": "MANAGER", "managerScopes": [{"scopeType": "COMPANY"}]}
    manager = (await admin.patch(url, json=body)).json()["data"]
    assert manager["primaryPsychologist"] is None
    assert manager["managerScopes"] == [{"scopeType": "COMPANY", "target": None}]
    body = {
        "role": "EMPLOYEE",
        "primaryPsychologistId": str(employee.primary_psychologist_id),
        "backupPsychologistId": str(employee.backup_psychologist_id),
    }
    back = (await admin.patch(url, json=body)).json()["data"]
    assert (back["role"], back["managerScopes"]) == ("EMPLOYEE", [])


async def test_employee_edits_own_contact_only(world: World) -> None:
    client = await world.login_as(await world.employee())
    response = await client.patch("/me/contact", json={"phoneNumber": "+84 901 234 567"})
    assert response.json()["data"]["phoneNumber"] == "+84 901 234 567"
    for body in ({"fullName": "X"}, {"phoneNumber": "<script>"}, {"personalEmail": "x"}):
        assert (await client.patch("/me/contact", json=body)).status_code == 422, body


# ---- khóa & mở lại ----


async def test_deactivate_takes_effect_immediately_and_freezes_cases(world: World) -> None:
    employee = await world.employee()
    psychologist = await world.psychologist()
    case_id = await world.case(employee, psychologist)
    session, admin = await world.login_as(employee), await _admin(world)
    for _ in range(2):
        response = await admin.post(f"/admin/users/{employee.id}/deactivate")
        assert response.json()["data"]["status"] == "DEACTIVATED"
    assert (await session.get("/me")).status_code == 401
    assert len(await world.audit("USER_DEACTIVATED")) == 1
    [case] = await world.database.run(
        "SELECT status, purge_scheduled_at BETWEEN now() + interval '364 days' "
        "AND now() + interval '367 days' AS in_a_year FROM psychology_cases WHERE id = $1",
        case_id,
    )
    assert (case["status"], case["in_a_year"]) == ("FROZEN_OFFBOARDED", True)


async def test_psychologist_with_work_cannot_be_deactivated(world: World) -> None:
    admin = await _admin(world)
    with_employee, with_case, free = [await world.psychologist() for _ in range(3)]
    await world.employee(backup=with_employee, status="DEACTIVATED")
    await world.case(None, with_case)
    for user, status in ((with_employee, 409), (with_case, 409), (free, 200)):
        response = await admin.post(f"/admin/users/{user.id}/deactivate")
        assert response.status_code == status
        if status == 409:
            assert error_code(response) == "ERR-AUTH-006"


async def test_last_admin_is_protected(world: World) -> None:
    one, two = await world.admin(), await world.admin()
    first, second = await world.login_as(one), await world.login_as(two)
    own = await first.post(f"/admin/users/{one.id}/deactivate")
    assert (own.status_code, error_code(own)) == (409, "ERR-ADM-003")
    # Hai Quản trị khóa nhau cùng lúc: luôn còn đúng một người.
    responses = await asyncio.gather(
        first.post(f"/admin/users/{two.id}/deactivate"),
        second.post(f"/admin/users/{one.id}/deactivate"),
    )
    assert sorted(r.status_code for r in responses) in ([200, 409], [200, 401])
    active = "SELECT count(*) FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE'"
    assert await world.database.value(active) == 1


async def test_returning_employee_starts_over(world: World) -> None:
    """D35: tài khoản cũ mở lại với mã mời và đồng thuận mới; hồ sơ cũ vẫn đóng băng."""
    employee = await world.employee()
    case_id = await world.case(employee, await world.psychologist())
    old_session, admin = await world.login_as(employee), await _admin(world)
    await admin.post(f"/admin/users/{employee.id}/deactivate")
    url = f"/admin/users/{employee.id}/reactivate"
    missing = await admin.post(url, json={})
    assert (missing.status_code, error_code(missing)) == (422, "ERR-AUTH-005")
    body = {
        "primaryPsychologistId": str((await world.psychologist()).id),
        "backupPsychologistId": str((await world.psychologist()).id),
    }
    for _ in range(2):
        response = await admin.post(url, json=body)
        assert response.json()["data"]["status"] == "PENDING"
    assert len(await world.audit("INVITATION_ISSUED")) == 1
    assert (await old_session.get("/me")).status_code == 401

    code = await world.invite_code(employee.email)
    client = world.anonymous()
    activated = await client.post(
        "/auth/activate",
        json={
            "email": employee.email,
            "inviteCode": code,
            "password": "mat-khau-moi-2026",
            "consentAccepted": True,
            "consentVersion": "v2",
        },
    )
    assert activated.json()["data"]["id"] == str(employee.id)
    assert (await old_session.get("/me")).status_code == 401
    status = await world.database.value("SELECT status FROM psychology_cases WHERE id=$1", case_id)
    assert status == "FROZEN_OFFBOARDED"
    active = await admin.post(url, json=body)
    assert (active.status_code, error_code(active)) == (409, "ERR-ADM-002")


# ---- mã mời ----


async def test_new_invitation_voids_the_old_one(world: World) -> None:
    admin = await _admin(world)
    user = await world.user(Role.ADMIN, "PENDING")
    codes = []
    for _ in range(2):
        response = await admin.create(f"/admin/users/{user.id}/invitations")
        assert response.status_code == 201
        assert "WW-" not in response.text
        codes.append(await world.invite_code(user.email))
    for code, status in zip(codes, (400, 200), strict=True):
        body = {
            "email": user.email,
            "inviteCode": code,
            "password": "mat-khau-moi-2026",
            "consentAccepted": True,
            "consentVersion": "v1",
        }
        assert (await world.anonymous().post("/auth/activate", json=body)).status_code == status
    late = await admin.create(f"/admin/users/{user.id}/invitations")
    assert (late.status_code, error_code(late)) == (409, "ERR-ADM-004")


async def test_psychologist_invites_only_own_primary_employees(world: World) -> None:
    primary, backup, stranger = [await world.psychologist() for _ in range(3)]
    employee = await world.employee(primary=primary, backup=backup, status="PENDING")
    url = f"/psychologist/employees/{employee.id}/invitations"
    assert (await (await world.login_as(primary)).create(url)).status_code == 201
    denied = [await (await world.login_as(p)).create(url) for p in (backup, stranger)]
    missing = f"/psychologist/employees/{uuid4()}/invitations"
    denied.append(await (await world.login_as(primary)).create(missing))
    assert {r.status_code for r in denied} == {403}
    assert len({r.text for r in denied}) == 1


# ---- phạm vi Quản lý ----


async def test_manager_scopes(world: World) -> None:
    admin, manager = await _admin(world), await world.user(Role.MANAGER)
    department = await world.department()
    url = f"/admin/users/{manager.id}/manager-scopes"
    scope = {"scopeType": "DEPARTMENT", "departmentId": str(department.id)}
    for _ in range(2):
        response = await admin.put(url, json={"scopes": [scope]})
        assert [s["target"]["code"] for s in response.json()["data"]] == ["IT"]
    assert len(await world.audit("MANAGER_SCOPES_REPLACED")) == 1
    for scopes in (
        [],
        [scope, scope],
        [scope, {"scopeType": "COMPANY"}],
        [{"scopeType": "GROUP", "groupId": str(uuid4())}],
        [{"scopeType": "GROUP", "departmentId": str(department.id)}],
    ):
        assert (await admin.put(url, json={"scopes": scopes})).status_code == 422, scopes
    other = f"/admin/users/{(await world.psychologist()).id}/manager-scopes"
    wrong = await admin.put(other, json={"scopes": [scope]})
    assert (wrong.status_code, error_code(wrong)) == (409, "ERR-ADM-002")
