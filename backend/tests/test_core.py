"""Cấu hình an toàn, mã hóa, log, và hành vi khi Redis hoặc PostgreSQL hỏng."""

import base64
import json
import logging
import time
from typing import Any

import httpx
import pytest
from pydantic import ValidationError

from app.container import build_container
from app.core.config import DEV_MASTER_KEY, DEV_STAT_SECRET, DEV_TOKEN_SECRET, Settings
from app.core.crypto import Cipher, DecryptionError
from app.core.logging import JsonFormatter
from app.main import create_app
from tests.support import ORIGIN, PASSWORD, Api, World

SAFE: dict[str, Any] = {
    "app_env": "production",
    "database_url": "postgresql+asyncpg://ww_app:k9f2@db/workwell",
    "redis_url": "redis://redis:6379",
    "app_master_keys": "1:" + base64.b64encode(bytes(range(32))).decode(),
    "token_hash_secret": "t" * 40,
    "public_base_url": "https://workwell.congty.vn",
    "smtp_host": "smtp.congty.vn",
    "smtp_from": "no-reply@congty.vn",
    "ai_backend": "vertex",
    "google_cloud_project": "workwell-prod",
    "google_cloud_location": "europe-west4",
    "ai_zero_retention_verified": True,
    "stat_hmac_secret": "s" * 40,
}


def test_production_accepts_safe_settings() -> None:
    assert Settings(**SAFE).cookie_secure


def test_staging_runs_real_ai_before_zero_retention_is_confirmed() -> None:
    staging = Settings(**SAFE | {"app_env": "staging", "ai_zero_retention_verified": False})
    assert staging.app_env.deployed
    with pytest.raises(ValidationError, match="AI_ZERO_RETENTION_VERIFIED"):
        Settings(**SAFE | {"ai_zero_retention_verified": False})


UNSAFE_EVERYWHERE: list[dict[str, Any]] = [
    {"app_master_keys": f"1:{DEV_MASTER_KEY}"},
    {"app_master_keys": f"{SAFE['app_master_keys']},2:{DEV_MASTER_KEY}"},
    {"app_master_keys": "1:" + base64.b64encode(b"ngan").decode()},
    {"app_master_keys": ""},
    {"token_hash_secret": DEV_TOKEN_SECRET},
    {"token_hash_secret": "ngan"},
    {"public_base_url": "http://workwell.congty.vn"},
    {"cookie_secure": False},
    {"smtp_starttls": False},
    {"database_url": "postgresql+asyncpg://ww_app:app-dev-password@db/workwell"},
    {"stat_hmac_secret": DEV_STAT_SECRET},
    {"stat_hmac_secret": "ngan"},
    {"ai_backend": "gemini_api"},
    {"ai_backend": "fake"},
    {"gemini_api_key": "AIza-khong-duoc-co-mat"},
    {"google_cloud_project": None},
    {"google_cloud_location": None},
    {"google_cloud_location": "global"},
    {"google_cloud_location": " Global "},
]


@pytest.mark.parametrize("env", ["production", "staging"])
@pytest.mark.parametrize("unsafe", UNSAFE_EVERYWHERE)
def test_deployed_servers_refuse_unsafe_settings(env: str, unsafe: dict[str, Any]) -> None:
    with pytest.raises(ValidationError) as caught:
        Settings(**SAFE | {"app_env": env} | unsafe)
    assert DEV_MASTER_KEY not in str(caught.value)


TRIAL_KEY: dict[str, Any] = {
    "ai_backend": "gemini_api",
    "allow_gemini_api_key": True,
    "gemini_api_key": "AIza-khoa-thu",
    "google_cloud_project": None,
    "google_cloud_location": None,
    "ai_zero_retention_verified": False,
}


@pytest.mark.parametrize("env", ["production", "staging"])
def test_trial_flag_lets_deployed_servers_use_an_api_key(env: str) -> None:
    base = SAFE | {"app_env": env} | TRIAL_KEY
    assert Settings(**base).app_env.deployed
    for missing in (None, "", "  "):
        with pytest.raises(ValidationError, match="GEMINI_API_KEY"):
            Settings(**base | {"gemini_api_key": missing})
    # Cờ chỉ nới phần AI, không nới các kiểm tra khác.
    for unsafe in ({"cookie_secure": False}, {"token_hash_secret": DEV_TOKEN_SECRET}):
        with pytest.raises(ValidationError):
            Settings(**base | unsafe)


@pytest.mark.parametrize("env", ["production", "staging"])
def test_trial_flag_keeps_vertex_rules_for_vertex(env: str) -> None:
    vertex = SAFE | {"app_env": env, "allow_gemini_api_key": True}
    assert Settings(**vertex)
    with pytest.raises(ValidationError, match="GEMINI_API_KEY"):
        Settings(**vertex | {"gemini_api_key": "AIza-con-sot"})


@pytest.mark.parametrize("env", ["production", "staging"])
async def test_deployed_servers_hide_api_docs(env: str) -> None:
    settings = Settings(**SAFE | {"app_env": env})
    container = build_container(settings, pooled=False)
    app = create_app(settings, container)
    paths = {getattr(route, "path", "") for route in app.routes}
    assert not {"/api/v1/docs", "/api/v1/openapi.json"} & paths
    await container.close()


def test_ciphertext_is_bound_to_its_row_and_survives_key_rotation() -> None:
    old, new = bytes(32), bytes([1]) * 32
    place = {"table": "cases", "column": "note", "record_id": "a"}
    sealed = Cipher({1: old}).encrypt("tâm sự", **place)
    rotated = Cipher({1: old, 2: new})
    assert rotated.decrypt(sealed, **place) == "tâm sự"
    assert rotated.encrypt("x", **place).startswith("v2:")
    for other in ({"record_id": "b"}, {"column": "khac"}, {"table": "khac"}):
        with pytest.raises(DecryptionError):
            rotated.decrypt(sealed, **place | other)
    with pytest.raises(DecryptionError):
        Cipher({1: new}).decrypt(sealed, **place)


async def test_logs_hold_no_secrets_or_personal_data(
    world: World, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    logging.getLogger("httpx").setLevel(logging.WARNING)  # client của test, không phải hệ thống
    logging.getLogger("asyncio").setLevel(logging.WARNING)
    admin = await world.login_as(await world.admin())
    email, name = "rieng-tu@congty.vn", "Lê Thị Riêng Tư"
    body = {"fullName": name, "email": email, "role": "PSYCHOLOGIST"}
    user = (await admin.create("/admin/users", json=body)).json()["data"]
    code = await world.invite_code(email)
    guest = world.anonymous()
    activation = {
        "email": email,
        "inviteCode": code,
        "password": PASSWORD,
        "consentAccepted": True,
        "consentVersion": "v1",
    }
    assert (await guest.post("/auth/activate", json=activation)).status_code == 200
    await guest.post("/auth/forgot-password", json={"email": email})
    reset = (await world.last_email(email)).split("#token=")[1].split()[0]
    await guest.post("/auth/login", json={"email": email, "password": PASSWORD, "portalRole": "X"})
    await admin.get(f"/admin/users/{user['id']}?q={email}")
    await admin.get(f"/admin/users?q={email}")
    await admin.create("/admin/users", json=body)

    output = "\n".join(JsonFormatter().format(r) for r in caplog.records if r.name != "httpx")
    assert "/admin/users/{id}" in output
    secrets = (email, name, code, PASSWORD, reset, user["id"], *guest.cookies.values())
    assert [s for s in secrets if s in output] == []
    audit = json.dumps(
        [dict(r) for r in await world.database.run("SELECT metadata FROM audit_logs")]
    )
    assert [s for s in (email, name, code, PASSWORD, reset) if s in audit] == []


async def test_unexpected_error_hides_details(
    world: World, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def broken(*_: object) -> None:
        raise RuntimeError("chi tiết nội bộ")

    admin = await world.login_as(await world.admin())
    monkeypatch.setattr(type(world.container.workforce), "get_user", broken)
    response = await admin.get("/admin/users/00000000-0000-0000-0000-000000000000")
    assert response.status_code == 500
    assert "nội bộ" not in response.text
    assert response.headers["x-request-id"]


@pytest.mark.parametrize("broken", ["redis_url", "database_url"])
async def test_dependency_outage(world: World, broken: str) -> None:
    down = {
        "redis_url": "redis://127.0.0.1:1",
        "database_url": "postgresql+asyncpg://ww_app:x@127.0.0.1:1/workwell",
    }
    settings = world.container.settings.model_copy(
        update={broken: type(world.container.settings.redis_url)(down[broken])}
    )
    container = build_container(settings, clock=world.clock)
    async with Api(create_app(settings, container)) as client:
        hotlines = await client.get("/public/sos-hotlines")
        assert hotlines.json()["data"]["hotlines"][0]["phone"] == "115"
        body = {"email": "a@congty.vn", "password": "x", "portalRole": "ADMIN"}
        started = time.monotonic()
        login = await client.post("/auth/login", json=body)
        assert (login.status_code, login.headers["retry-after"]) == (503, "5")
        assert time.monotonic() - started < 5
        transport = httpx.ASGITransport(client.app)
        async with httpx.AsyncClient(transport=transport, base_url=ORIGIN) as probe:
            ready = await probe.get("/readyz")
            assert (ready.status_code, "down" in ready.json().values()) == (503, True)
            assert (await probe.get("/healthz")).status_code == 200
    await container.close()


async def test_responses_are_never_cached(world: World) -> None:
    admin = await world.login_as(await world.admin())
    for path in ("/me", "/admin/users", "/khong-co"):
        admin.check = path != "/khong-co"
        assert (await admin.get(path)).headers["cache-control"] == "no-store"
