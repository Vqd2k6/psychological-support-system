"""Đăng nhập, phiên, kích hoạt, mật khẩu."""

import asyncio
import re
import unicodedata
from uuid import uuid4

import pytest
from httpx import Response

from app.core.auth import CSRF_HEADER, SESSION_COOKIE, Role
from tests.support import HOST, ORIGIN, PASSWORD, Api, World, error_code

NEW_PASSWORD = "mot-mat-khau-khac-2026"


async def _login(
    client: Api, email: str, password: str = PASSWORD, role: Role = Role.ADMIN
) -> Response:
    body = {"email": email, "password": password, "portalRole": role}
    return await client.post("/auth/login", json=body)


async def _activate(
    client: Api, email: str, code: str, password: str = PASSWORD, **extra: object
) -> Response:
    body = {
        "email": email,
        "inviteCode": code,
        "password": password,
        "consentAccepted": True,
        "consentVersion": "v1",
    }
    return await client.post("/auth/activate", json=body | extra)


# ---- đăng nhập ----


async def test_login_opens_a_session_and_logout_closes_it(world: World) -> None:
    admin = await world.admin()
    client = world.anonymous()
    response = await _login(client, admin.email.upper())
    assert response.status_code == 200
    assert response.json()["data"]["idleTimeoutSeconds"] == 1800
    cookies = response.headers.get_list("set-cookie")
    session = next(c for c in cookies if c.startswith(SESSION_COOKIE))
    assert "HttpOnly" in session
    assert "SameSite=lax" in session

    assert (await client.get("/me")).status_code == 200
    stolen = client.cookies[SESSION_COOKIE]
    assert (await client.post("/auth/logout")).status_code == 204
    client.cookies.set(SESSION_COOKIE, stolen, domain=HOST)
    assert (await client.get("/me")).status_code == 401


async def test_wrong_email_password_and_portal_look_identical(world: World) -> None:
    admin = await world.admin()
    pending = await world.user(Role.ADMIN, "PENDING")
    closed = await world.user(Role.ADMIN, "DEACTIVATED")
    client = world.anonymous()
    responses = [
        await _login(client, admin.email, "sai-mat-khau"),
        await _login(client, admin.email, role=Role.EMPLOYEE),
        await _login(client, "khong-co@congty.vn"),
        await _login(client, pending.email),
        await _login(client, closed.email),
    ]
    assert {r.status_code for r in responses} == {401}
    assert len({r.text for r in responses}) == 1


@pytest.mark.parametrize("known", [True, False])
async def test_five_failures_lock_the_email(world: World, known: bool) -> None:
    email = (await world.admin()).email if known else "khong-co@congty.vn"
    client = world.anonymous()
    codes = [(await _login(client, email, "sai")).status_code for _ in range(5)]
    assert codes == [401, 401, 401, 401, 423]
    locked = await _login(client, email)
    assert (locked.status_code, error_code(locked)) == (423, "ERR-AUTH-002")
    assert 0 < int(locked.headers["retry-after"]) <= 900
    assert len(await world.audit("LOGIN_LOCKED")) == (1 if known else 0)


async def test_parallel_guesses_cannot_pass_the_limit(world: World) -> None:
    """Gửi 30 lượt cùng lúc vẫn chỉ được thử 5 lần."""
    admin = await world.admin()
    guesses = [_login(world.anonymous(), admin.email, f"sai-{n}") for n in range(30)]
    codes = [r.status_code for r in await asyncio.gather(*guesses)]
    assert codes.count(401) == 4
    assert codes.count(423) == 26


async def test_success_resets_the_failure_count(world: World) -> None:
    admin = await world.admin()
    client = world.anonymous()
    for _ in range(3):
        for _ in range(4):
            assert (await _login(client, admin.email, "sai")).status_code == 401
        assert (await _login(client, admin.email)).status_code == 200


async def test_admin_can_unlock(world: World) -> None:
    target, client = await world.psychologist(), world.anonymous()
    for _ in range(5):
        await _login(client, target.email, "sai", Role.PSYCHOLOGIST)
    admin = await world.login_as(await world.admin())
    before = await admin.get(f"/admin/users/{target.id}")
    assert before.json()["data"]["lockedUntil"] is not None
    for _ in range(2):
        response = await admin.post(f"/admin/users/{target.id}/unlock")
        assert response.json()["data"]["lockedUntil"] is None
    assert (await _login(client, target.email, role=Role.PSYCHOLOGIST)).status_code == 200
    assert len(await world.audit("LOGIN_UNLOCKED")) == 1


async def test_login_is_rate_limited_per_ip(world: World) -> None:
    client, other = world.anonymous("10.9.9.9"), world.anonymous("10.9.9.8")
    await world.container.limiter_redis.flushdb()
    for _ in range(300):
        await world.container.rate_limiter.hit("login", "10.9.9.9", limit=300, window=60)
    assert (await _login(client, "ai@congty.vn")).status_code == 429
    assert (await _login(other, "ai@congty.vn")).status_code == 401


# ---- CSRF, Origin, phiên ----


async def test_writes_need_the_csrf_token(world: World) -> None:
    client = await world.login_as(await world.admin())
    for token in (None, "", "sai"):
        response = await client.post("/auth/logout", headers={CSRF_HEADER: token})
        assert response.status_code == 403, token
    assert (await client.get("/me")).status_code == 200


async def test_other_origins_are_rejected(world: World) -> None:
    admin = await world.admin()
    client = world.anonymous()
    client.check = False  # 403 vì sai Origin không nằm trong hợp đồng của client hợp lệ
    body = {"email": admin.email, "password": PASSWORD, "portalRole": "ADMIN"}
    for headers in (
        {"Origin": "https://ke-xau.vn"},
        {"Origin": "null"},
        {"Origin": f"{ORIGIN}.ke-xau.vn"},
    ):
        response = await client.post("/auth/login", json=body, headers=headers)
        assert response.status_code == 403, headers
    del client.headers["Origin"]
    cross_site = await client.post(
        "/auth/login", json=body, headers={"Sec-Fetch-Site": "cross-site"}
    )
    assert cross_site.status_code == 403


async def test_session_expires_when_idle(world: World) -> None:
    redis = world.container.session_redis
    for user, idle in ((await world.admin(), 1800), (await world.employee(), 3600)):
        client = await world.login_as(user)
        [key] = [k async for k in redis.scan_iter("sess:*")]
        await redis.expire(key, 5)
        assert (await client.get("/me")).status_code == 200
        assert idle - 5 <= await redis.ttl(key) <= idle
        assert client.cookies[SESSION_COOKIE] not in key
        await redis.delete(key)
        assert (await client.get("/me")).status_code == 401


# ---- kích hoạt ----


async def _pending(world: World) -> tuple[str, str]:
    admin = await world.login_as(await world.admin())
    email = f"moi-{uuid4().hex[:8]}@congty.vn"
    body = {"fullName": "Người Mới", "email": email, "role": "PSYCHOLOGIST"}
    assert (await admin.create("/admin/users", json=body)).status_code == 201
    return email, await world.invite_code(email)


async def test_invite_code_works_once(world: World) -> None:
    email, code = await _pending(world)
    client = world.anonymous()
    # Người dùng hay gõ thường và thừa khoảng trắng.
    response = await _activate(client, email, f" {code.lower()} ")
    assert response.status_code == 200
    assert (await client.get("/me")).status_code == 200
    again = await _activate(world.anonymous(), email, code)
    assert (again.status_code, error_code(again)) == (400, "ERR-AUTH-003")
    assert len(await world.audit("CONSENT_ACCEPTED")) == 1


async def test_parallel_activation_succeeds_once(world: World) -> None:
    email, code = await _pending(world)
    attempts = [_activate(world.anonymous(), email, code) for _ in range(5)]
    codes = sorted(r.status_code for r in await asyncio.gather(*attempts))
    assert codes == [200, 400, 400, 400, 400]


async def test_invalid_invites_look_identical(world: World) -> None:
    email, code = await _pending(world)
    other_email, _ = await _pending(world)
    client = world.anonymous()
    responses = [
        await _activate(client, email, "WW-AAAAAAAAAA"),
        await _activate(client, other_email, code),
        await _activate(client, "khong-co@congty.vn", code),
    ]
    world.clock.advance(hours=72, seconds=1)
    responses.append(await _activate(client, email, code))
    assert {r.status_code for r in responses} == {400}
    assert len({r.text for r in responses}) == 1


async def test_activation_requires_consent_and_a_long_password(world: World) -> None:
    email, code = await _pending(world)
    client = world.anonymous()
    for extra in ({"password": "ngan"}, {"consentAccepted": False}):
        response = await _activate(client, email, code, **extra)
        assert (response.status_code, error_code(response)) == (422, "ERR-AUTH-004")
    assert (await _activate(client, email, code)).status_code == 200


async def test_code_guessing_is_limited_per_email(world: World) -> None:
    email, code = await _pending(world)
    client = world.anonymous()
    for _ in range(10):
        assert (await _activate(client, email, "WW-AAAAAAAAAA")).status_code == 400
    assert (await _activate(client, email, code)).status_code == 429


# ---- mật khẩu ----


async def test_password_reset(world: World) -> None:
    admin = await world.admin()
    old_session = await world.login_as(admin)
    client = world.anonymous()
    known, unknown = [
        await client.post("/auth/forgot-password", json={"email": email})
        for email in (admin.email, "khong-co@congty.vn")
    ]
    assert known.status_code == unknown.status_code == 200
    assert known.text == unknown.text

    text = await world.last_email(admin.email)
    assert len(world.mailbox.sent) == 1
    token = re.search(r"/reset-password#token=(\S+)", text)
    assert token is not None
    body = {"token": token[1], "newPassword": NEW_PASSWORD}
    assert (await client.post("/auth/reset-password", json=body)).status_code == 200
    again = await client.post("/auth/reset-password", json=body)
    assert (again.status_code, error_code(again)) == (400, "ERR-AUTH-007")

    assert (await old_session.get("/me")).status_code == 401
    assert (await _login(client, admin.email)).status_code == 401
    assert (await _login(client, admin.email, NEW_PASSWORD)).status_code == 200


async def test_reset_link_expires_and_newer_link_replaces_older(world: World) -> None:
    admin, client = await world.admin(), world.anonymous()
    tokens = []
    for _ in range(2):
        await client.post("/auth/forgot-password", json={"email": admin.email})
        text = await world.last_email(admin.email)
        tokens.append(text.split("#token=")[1].split()[0])
    old = {"token": tokens[0], "newPassword": NEW_PASSWORD}
    assert (await client.post("/auth/reset-password", json=old)).status_code == 400
    world.clock.advance(minutes=30, seconds=1)
    expired = {"token": tokens[1], "newPassword": NEW_PASSWORD}
    assert (await client.post("/auth/reset-password", json=expired)).status_code == 400


async def test_reset_emails_are_limited_silently(world: World) -> None:
    admin, client = await world.admin(), world.anonymous()
    for _ in range(5):
        response = await client.post("/auth/forgot-password", json={"email": admin.email})
        assert response.status_code == 200
        await world.deliver()
    assert len(world.mailbox.sent) == 3


async def test_change_password_signs_out_other_devices(world: World) -> None:
    admin = await world.admin()
    here, elsewhere = await world.login_as(admin), await world.login_as(admin)
    wrong = await here.put(
        "/me/password", json={"currentPassword": "sai", "newPassword": NEW_PASSWORD}
    )
    assert (wrong.status_code, error_code(wrong)) == (422, "ERR-AUTH-008")
    body = {"currentPassword": PASSWORD, "newPassword": NEW_PASSWORD}
    assert (await here.put("/me/password", json=body)).status_code == 204
    assert (await here.get("/me")).status_code == 200
    assert (await elsewhere.get("/me")).status_code == 401


async def test_vietnamese_password_typed_on_another_keyboard(world: World) -> None:
    """Cùng một chữ có dấu, hai máy có thể gửi hai chuỗi Unicode khác nhau."""
    email, code = await _pending(world)
    assert (await _activate(world.anonymous(), email, code, "mật-khẩu-tiếng-việt")).is_success
    decomposed = unicodedata.normalize("NFD", "mật-khẩu-tiếng-việt")
    response = await _login(world.anonymous(), email, decomposed, Role.PSYCHOLOGIST)
    assert response.status_code == 200
