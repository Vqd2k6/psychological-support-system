"""Import nhân sự từ CSV và XLSX."""

import asyncio
import io
import zipfile
from typing import Any

import openpyxl
import pytest
from httpx import Response

from app.modules.identity.models import User
from app.modules.workforce.public import expire_imports
from tests.support import Api, World, detail_codes, error_code

HEADER = (
    "full_name,email,phone_number,personal_email,department_code,role,"
    "primary_psychologist_email,backup_psychologist_email,manager_scope_codes"
)


async def _upload(client: Api, content: bytes | str, name: str = "nhan-su.csv") -> Response:
    data = content.encode() if isinstance(content, str) else content
    return await client.create("/admin/user-imports", files={"file": (name, data)})


async def _setup(world: World) -> tuple[Api, User, User]:
    await world.department("IT")
    admin = await world.login_as(await world.admin())
    return admin, await world.psychologist(), await world.psychologist()


def _csv(*rows: str) -> str:
    return "\n".join([HEADER, *rows])


def _employee(a: User, b: User, email: str = "a@congty.vn") -> str:
    return f"Nguyễn Văn A,{email},0901234567,,IT,EMPLOYEE,{a.email},{b.email},"


async def test_upload_then_commit(world: World) -> None:
    admin, a, b = await _setup(world)
    text = "﻿" + _csv(_employee(a, b, "A@congty.vn"), "Sếp,ql@congty.vn,,,,manager,,,it")
    uploaded = await _upload(admin, text)
    item = uploaded.json()["data"]
    assert (item["status"], item["totalRows"], item["validRows"]) == ("READY", 2, 2)
    assert await world.database.value("SELECT count(*) FROM users WHERE status='PENDING'") == 0
    stored = await world.database.value("SELECT rows_encrypted FROM user_imports")
    assert "congty" not in stored

    url = uploaded.headers["location"].removeprefix("/api/v1")
    for _ in range(2):
        committed = await admin.post(f"{url}/commit")
        assert committed.json()["data"]["status"] == "COMMITTED"
    assert await world.database.value("SELECT count(*) FROM users WHERE status='PENDING'") == 2
    assert await world.database.value("SELECT rows_encrypted FROM user_imports") is None
    assert "WW-" in await world.last_email("a@congty.vn")
    assert len(world.mailbox.sent) == 2
    [manager] = (await admin.get("/admin/users?role=MANAGER")).json()["data"]
    assert manager["managerScopes"][0]["target"]["code"] == "IT"


async def test_one_bad_row_blocks_everything_and_lists_all_errors(world: World) -> None:
    admin, a, b = await _setup(world)
    closed = await world.psychologist(status="DEACTIVATED")
    text = _csv(
        _employee(a, b),
        "",
        _employee(a, b),
        f"X,khong-phai-email,abc,,SAI,BOSS,{closed.email},,",
        f"Y,{a.email},,,IT,EMPLOYEE,{a.email},{a.email},COMPANY",
    )
    item = (await _upload(admin, text)).json()["data"]
    assert (item["status"], item["validRows"]) == ("INVALID", 0)
    found = {(e["row"], e["field"]) for e in item["errors"]}
    assert found == {
        (2, "email"),
        (4, "email"),
        (5, "email"),
        (5, "phoneNumber"),
        (5, "departmentCode"),
        (5, "role"),
        (5, "primaryPsychologistEmail"),
        (6, "email"),
        (6, "backupPsychologistEmail"),
        (6, "managerScopeCodes"),
    }
    blocked = await admin.post(f"/admin/user-imports/{item['id']}/commit")
    assert (blocked.status_code, error_code(blocked)) == (409, "ERR-ADM-005")


async def test_commit_rechecks_current_data(world: World) -> None:
    admin, a, b = await _setup(world)
    item = (await _upload(admin, _csv(_employee(a, b), _employee(a, b, "b@congty.vn")))).json()
    url = f"/admin/user-imports/{item['data']['id']}/commit"
    body = {"fullName": "Trước", "email": "b@congty.vn", "role": "ADMIN"}
    await admin.create("/admin/users", json=body)
    response = await admin.post(url)
    assert (response.status_code, detail_codes(response)) == (409, {"EMAIL_TAKEN"})
    assert await world.database.value("SELECT count(*) FROM users WHERE email='a@congty.vn'") == 0


async def test_import_expires_after_30_minutes(world: World) -> None:
    admin, a, b = await _setup(world)
    item = (await _upload(admin, _csv(_employee(a, b)))).json()["data"]
    world.clock.advance(minutes=30, seconds=1)
    url = f"/admin/user-imports/{item['id']}"
    assert (await admin.get(url)).json()["data"]["status"] == "EXPIRED"
    assert (await admin.post(f"{url}/commit")).status_code == 409
    async with world.container.session_factory() as db:
        assert await expire_imports(db, world.clock.now()) == 1
    assert await world.database.value("SELECT rows_encrypted FROM user_imports") is None


async def test_parallel_commits_create_once(world: World) -> None:
    admin, a, b = await _setup(world)
    item = (await _upload(admin, _csv(_employee(a, b)))).json()["data"]
    url = f"/admin/user-imports/{item['id']}/commit"
    responses = await asyncio.gather(*(admin.post(url) for _ in range(4)))
    assert {r.status_code for r in responses} == {200}
    assert await world.database.value("SELECT count(*) FROM email_outbox") == 1


async def test_500_rows_is_the_limit(world: World) -> None:
    admin, a, b = await _setup(world)
    rows = [_employee(a, b, f"nv{n}@congty.vn") for n in range(501)]
    too_many = await _upload(admin, _csv(*rows))
    assert (too_many.status_code, detail_codes(too_many)) == (422, {"TOO_MANY_ROWS"})
    item = (await _upload(admin, _csv(*rows[:500]))).json()["data"]
    assert item["validRows"] == 500
    assert (await admin.post(f"/admin/user-imports/{item['id']}/commit")).status_code == 200


def _xlsx(*rows: list[Any]) -> bytes:
    book, buffer = openpyxl.Workbook(), io.BytesIO()
    for row in rows:
        book.active.append(row)
    book.save(buffer)
    return buffer.getvalue()


async def test_xlsx_and_semicolon_csv(world: World) -> None:
    admin, a, b = await _setup(world)
    row = _employee(a, b).split(",")
    row[2] = 84901234567  # type: ignore[call-overload]  # Excel hay đổi số điện thoại thành số
    for content, name in (
        (_xlsx(HEADER.split(","), row), "ns.xlsx"),
        (_csv(_employee(a, b)).replace(",", ";").encode(), "ns.csv"),
    ):
        item = (await _upload(admin, content, name)).json()["data"]
        assert item["status"] == "READY", item


def _zip_bomb() -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("xl/worksheets/sheet1.xml", b"\0" * (51 * 1024 * 1024))
    return buffer.getvalue()


@pytest.mark.parametrize(
    ("content", "name", "status"),
    [
        (b"", "a.csv", 422),
        (HEADER.encode(), "a.csv", 422),
        (b"full_name,email\nA,b@c.vn", "a.csv", 422),
        (f"{HEADER},la\nA".encode(), "a.csv", 422),
        ("Họ tên".encode("utf-16"), "a.csv", 422),
        (b"%PDF-1.4", "a.pdf", 415),
        (b"khong phai zip", "a.xlsx", 415),
        (b"PK\x03\x04hong", "a.xlsx", 422),
        (_zip_bomb(), "a.xlsx", 413),
        (b"x" * (10 * 1024 * 1024 + 1), "a.csv", 413),
        (b"x" * (12 * 1024 * 1024), "a.csv", 413),
    ],
    ids=[
        "trong",
        "chi-tieu-de",
        "thieu-cot",
        "cot-la",
        "utf16",
        "pdf",
        "gia-xlsx",
        "xlsx-hong",
        "bom-nen",
        "qua-10mb",
        "body-qua-lon",
    ],
)
async def test_bad_files(world: World, content: bytes, name: str, status: int) -> None:
    admin = await world.login_as(await world.admin())
    response = await _upload(admin, content, name)
    assert response.status_code == status, response.text
    assert await world.database.value("SELECT count(*) FROM user_imports") == 0
