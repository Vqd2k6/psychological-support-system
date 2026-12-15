"""Dear Little Me (FR-GAME-01): đồng thuận, hạn mức, ảnh chỉ ở RAM, URL ký, Redis có hạn (D29)."""

import asyncio
import json
import secrets
import tempfile
from datetime import UTC, datetime
from io import BytesIO
from typing import Any
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import httpx
import pytest
from PIL import Image
from starlette.requests import Request

from app.core.config import AiBackend, AppEnv, Settings
from app.core.redis import DLM_DB, create_redis
from app.modules.ai.public import (
    AiBlocked,
    AiUnavailable,
    FakeImageProvider,
    build_image_provider,
)
from app.modules.games.public import wipe_user
from tests.support import Api, World, detail_codes, error_code

DLM = "/games/dear-little-me"


def _png(width: int = 320, height: int = 400, marker: bytes = b"") -> bytes:
    """Ảnh PNG thật; `marker` nằm trong khối chữ để tìm lại được byte của ảnh gốc."""
    from PIL.PngImagePlugin import PngInfo

    info = PngInfo()
    if marker:
        info.add_text("marker", marker.decode())
    buffer = BytesIO()
    Image.new("RGB", (width, height), (200, 160, 140)).save(buffer, "PNG", pnginfo=info)
    return buffer.getvalue()


@pytest.fixture
def fake(world: World) -> FakeImageProvider:
    provider = world.container.image_ai
    assert isinstance(provider, FakeImageProvider)
    return provider


async def _employee(world: World) -> Api:
    return await world.login_as(await world.employee())


async def _consent(api: Api) -> None:
    response = await api.put(f"{DLM}/consent", json={"version": "v1"})
    assert response.status_code == 200, response.text


async def _quota(api: Api) -> dict[str, Any]:
    response = await api.get(f"{DLM}/quota")
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()["data"]
    return data


async def _generate(
    api: Api, image: bytes | None = None, key: Any = None, mime: str = "image/png"
) -> httpx.Response:
    files = {"image": ("anh.png", image if image is not None else _png(), mime)}
    return await api.create(f"{DLM}/images", key=key, files=files)


async def _set_config(world: World, key: str, value: int) -> None:
    await world.database.run(
        "INSERT INTO system_configs (config_key, config_value) VALUES ($1, $2::jsonb) "
        "ON CONFLICT (config_key) DO UPDATE SET config_value = EXCLUDED.config_value",
        key,
        json.dumps(value),
    )


def _query(url: str) -> dict[str, str]:
    return {name: values[0] for name, values in parse_qs(urlsplit(url).query).items()}


# ---- hạn mức và đồng thuận ----


async def test_quota_starts_full_and_asks_for_consent(world: World) -> None:
    world.clock.freeze(datetime(2026, 12, 15, 20, 0, tzinfo=UTC))  # 03:00 ngày 16 giờ Việt Nam
    quota = await _quota(await _employee(world))
    assert quota == {
        "used": 0,
        "limit": 3,
        "remaining": 3,
        "resetsAt": "2026-12-16T17:00:00Z",
        "consentRequired": True,
        "consentVersion": "v1",
        "aiEnabled": True,
    }


async def test_consent_is_versioned_audited_once_and_withdrawable(world: World) -> None:
    api = await _employee(world)

    stale = await api.put(f"{DLM}/consent", json={"version": "v0"})
    assert (stale.status_code, error_code(stale)) == (409, "ERR-GAME-009")

    first = await api.put(f"{DLM}/consent", json={"version": "v1"})
    again = await api.put(f"{DLM}/consent", json={"version": "v1"})
    assert first.status_code == again.status_code == 200
    assert first.json() == again.json()
    assert first.json()["data"]["version"] == "v1"
    assert (await _quota(api))["consentRequired"] is False
    given = await world.audit("AI_IMAGE_CONSENT_GIVEN")
    assert [json.loads(row["metadata"]) for row in given] == [{"consentVersion": "v1"}]

    for _ in range(2):
        assert (await api.delete(f"{DLM}/consent")).status_code == 204
    assert (await _quota(api))["consentRequired"] is True
    assert len(await world.audit("AI_IMAGE_CONSENT_WITHDRAWN")) == 1


async def test_no_call_without_current_consent(world: World, fake: FakeImageProvider) -> None:
    api = await _employee(world)
    missing = await _generate(api)
    assert (missing.status_code, error_code(missing)) == (403, "ERR-GAME-001")

    await _consent(api)
    # Nội dung đồng thuận đổi phiên bản: đồng thuận cũ không còn giá trị.
    await world.database.run("UPDATE users SET ai_image_consent_version = 'v0'")
    stale = await _generate(api)
    assert (stale.status_code, error_code(stale)) == (403, "ERR-GAME-001")
    assert (await _quota(api))["consentRequired"] is True
    assert fake.calls == 0


@pytest.mark.parametrize(
    ("image", "code"),
    [
        (b"day khong phai anh", "UNSUPPORTED_IMAGE"),
        (b"GIF89a" + b"\0" * 64, "UNSUPPORTED_IMAGE"),
        (b"\x89PNG\r\n\x1a\n" + b"\0" * (10 * 1024 * 1024), "IMAGE_TOO_LARGE"),
    ],
)
async def test_image_type_and_size_are_checked_before_spending(
    world: World, fake: FakeImageProvider, image: bytes, code: str
) -> None:
    api = await _employee(world)
    await _consent(api)
    response = await _generate(api, image)
    assert response.status_code == 422
    assert detail_codes(response) == {code}
    assert fake.calls == 0
    assert (await _quota(api))["used"] == 0


async def test_a_body_that_is_not_multipart_is_refused(world: World) -> None:
    api = await _employee(world)
    await _consent(api)
    response = await api.create(f"{DLM}/images", json={"image": "abc"})
    assert response.status_code == 422
    assert detail_codes(response) == {"UNSUPPORTED_IMAGE"}


# ---- tạo ảnh ----


async def test_generate_then_download_with_the_signed_url(
    world: World, fake: FakeImageProvider
) -> None:
    api = await _employee(world)
    await _consent(api)
    fake.result = _png(2048, 1536)

    created = await _generate(api)
    assert created.status_code == 201, created.text
    data = created.json()["data"]
    assert data["remainingQuota"] == 2
    assert data["imageUrl"].startswith(f"/api/v1{DLM}/images/{data['imageId']}?")

    image = await api.get(data["imageUrl"].removeprefix("/api/v1"))
    assert image.status_code == 200
    assert image.headers["content-type"] == "image/png"
    assert image.headers["cache-control"] == "no-store"
    # Ảnh kết quả được thu về cạnh dài 1024 px.
    assert Image.open(BytesIO(image.content)).size == (1024, 768)
    assert (await _quota(api))["used"] == 1


async def test_the_original_photo_never_reaches_redis(
    world: World, fake: FakeImageProvider, settings: Settings
) -> None:
    api = await _employee(world)
    await _consent(api)
    marker = secrets.token_hex(16).encode()
    created = await _generate(api, _png(marker=marker))
    image_id = created.json()["data"]["imageId"]

    redis = create_redis(settings, DLM_DB, text=False)
    try:
        assert 0 < await redis.ttl(f"dlm:{image_id}") <= 900
        stored = await redis.get(f"dlm:{image_id}")
        assert stored is not None
        # Mã hóa: không thấy được ảnh kết quả, càng không có ảnh gốc.
        assert fake.result not in stored
        for db in range(4):
            client = create_redis(settings, db, text=False)
            try:
                for key in await client.keys("*"):
                    if await client.type(key) == b"string":
                        assert marker not in (await client.get(key) or b""), (db, key)
            finally:
                await client.aclose()
    finally:
        await redis.aclose()


async def test_short_ttl_from_configuration(world: World, settings: Settings) -> None:
    await _set_config(world, "dear_little_me_image_ttl_seconds", 60)
    api = await _employee(world)
    await _consent(api)
    data = (await _generate(api)).json()["data"]
    redis = create_redis(settings, DLM_DB, text=False)
    try:
        assert 0 < await redis.ttl(f"dlm:{data['imageId']}") <= 60
    finally:
        await redis.aclose()
    expires = datetime.fromisoformat(data["expiresAt"])
    assert int(_query(data["imageUrl"])["exp"]) == int(expires.timestamp())


async def test_same_key_returns_the_same_result_without_spending(
    world: World, fake: FakeImageProvider
) -> None:
    api = await _employee(world)
    await _consent(api)
    key = uuid4()
    first = await _generate(api, key=key)
    again = await _generate(api, key=key)
    assert first.status_code == again.status_code == 201
    assert first.json() == again.json()
    assert fake.calls == 1
    assert (await _quota(api))["used"] == 1


async def test_same_key_while_waiting_for_ai_is_a_conflict(
    world: World, fake: FakeImageProvider
) -> None:
    api = await _employee(world)
    await _consent(api)
    fake.gate = asyncio.Event()
    key = uuid4()
    first = asyncio.create_task(_generate(api, key=key))
    await fake.called.wait()
    duplicate = await _generate(api, key=key)
    assert duplicate.status_code == 409
    fake.gate.set()
    assert (await first).status_code == 201


@pytest.mark.parametrize(
    ("error", "status", "code"),
    [
        (AiUnavailable("down"), 503, "ERR-GAME-003"),
        (AiBlocked("no face"), 422, "ERR-GAME-008"),
    ],
)
async def test_failures_refund_and_release_the_key(
    world: World, fake: FakeImageProvider, error: Exception, status: int, code: str
) -> None:
    api = await _employee(world)
    await _consent(api)
    fake.error = error
    key = uuid4()
    failed = await _generate(api, key=key)
    assert (failed.status_code, error_code(failed)) == (status, code)
    assert (await _quota(api))["used"] == 0

    # Key đã được nhả: thử lại đúng key đó chạy thật, không trả lại lỗi cũ.
    fake.error = None
    retried = await _generate(api, key=key)
    assert retried.status_code == 201
    assert retried.json()["data"]["remainingQuota"] == 2


async def test_a_broken_result_image_is_a_technical_error(
    world: World, fake: FakeImageProvider
) -> None:
    api = await _employee(world)
    await _consent(api)
    fake.result = b"\x89PNG\r\n\x1a\nhong"
    failed = await _generate(api)
    assert (failed.status_code, error_code(failed)) == (503, "ERR-GAME-003")
    assert (await _quota(api))["used"] == 0


async def test_redis_memory_budget_refunds(world: World, fake: FakeImageProvider) -> None:
    store = world.container.games.dear_little_me._store
    budget = store._budget
    store._budget = 1
    try:
        api = await _employee(world)
        await _consent(api)
        failed = await _generate(api)
    finally:
        store._budget = budget
    assert (failed.status_code, error_code(failed)) == (503, "ERR-GAME-003")
    assert (await _quota(api))["used"] == 0


async def test_leaving_the_page_while_waiting_refunds_and_keeps_nothing(
    world: World, fake: FakeImageProvider, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    api = await _employee(world)
    await _consent(api)

    async def gone(self: Request) -> bool:
        return True

    monkeypatch.setattr(Request, "is_disconnected", gone)
    response = await _generate(api)
    assert response.status_code == 503
    assert fake.calls == 1
    assert (await _quota(api))["used"] == 0
    redis = create_redis(settings, DLM_DB, text=False)
    try:
        assert await redis.keys("dlm:*") == []
    finally:
        await redis.aclose()


async def test_daily_limit(world: World, fake: FakeImageProvider) -> None:
    api = await _employee(world)
    await _consent(api)
    for remaining in (2, 1, 0):
        created = await _generate(api)
        assert created.json()["data"]["remainingQuota"] == remaining
    over = await _generate(api)
    assert (over.status_code, error_code(over)) == (429, "ERR-GAME-002")
    assert fake.calls == 3
    assert (await _quota(api))["remaining"] == 0


async def test_two_requests_for_the_last_turn(world: World, fake: FakeImageProvider) -> None:
    await _set_config(world, "dear_little_me_daily_quota", 1)
    api = await _employee(world)
    await _consent(api)
    fake.gate = asyncio.Event()
    first = asyncio.create_task(_generate(api))
    await fake.called.wait()
    second = await _generate(api)
    assert (second.status_code, error_code(second)) == (429, "ERR-GAME-002")
    fake.gate.set()
    assert (await first).status_code == 201
    assert fake.calls == 1


async def test_quota_zero_means_no_ai_today(world: World, fake: FakeImageProvider) -> None:
    await _set_config(world, "dear_little_me_daily_quota", 0)
    api = await _employee(world)
    await _consent(api)
    over = await _generate(api)
    assert (over.status_code, error_code(over)) == (429, "ERR-GAME-002")
    assert fake.calls == 0


async def test_upload_stays_in_memory(
    world: World, fake: FakeImageProvider, monkeypatch: pytest.MonkeyPatch
) -> None:
    api = await _employee(world)
    await _consent(api)
    opened: list[str] = []
    for name in ("SpooledTemporaryFile", "TemporaryFile", "NamedTemporaryFile", "mkstemp"):
        original = getattr(tempfile, name)

        def spy(*args: Any, _name: str = name, _original: Any = original, **kwargs: Any) -> Any:
            opened.append(_name)
            return _original(*args, **kwargs)

        monkeypatch.setattr(tempfile, name, spy)
    # Khoảng 5 MB: ảnh nhiễu không nén được.
    noise = Image.frombytes("RGB", (1400, 1400), secrets.token_bytes(1400 * 1400 * 3))
    buffer = BytesIO()
    noise.save(buffer, "PNG", compress_level=0)
    assert buffer.tell() > 5 * 1024 * 1024

    assert (await _generate(api, buffer.getvalue())).status_code == 201
    assert opened == []


# ---- tải và xóa ảnh ----


async def test_only_the_owner_with_a_valid_url_can_download(world: World) -> None:
    owner = await _employee(world)
    other = await _employee(world)
    await _consent(owner)
    data = (await _generate(owner)).json()["data"]
    url = data["imageUrl"].removeprefix("/api/v1")
    query = _query(url)
    path = urlsplit(url).path

    assert (await other.get(url)).status_code == 404
    forged = {"exp": query["exp"], "sig": "A" * len(query["sig"])}
    assert (await owner.get(path, params=forged)).status_code == 404
    later = {"exp": str(int(query["exp"]) + 600), "sig": query["sig"]}
    assert (await owner.get(path, params=later)).status_code == 404

    # Người khác xóa không được; chủ ảnh vẫn tải được.
    assert (await other.delete(f"{DLM}/images/{data['imageId']}")).status_code == 204
    assert (await owner.get(url)).status_code == 200

    world.clock.advance(seconds=901)
    assert (await owner.get(url)).status_code == 404


async def test_delete_removes_the_image(world: World, settings: Settings) -> None:
    api = await _employee(world)
    await _consent(api)
    data = (await _generate(api)).json()["data"]
    for _ in range(2):
        assert (await api.delete(f"{DLM}/images/{data['imageId']}")).status_code == 204
    assert (await api.get(data["imageUrl"].removeprefix("/api/v1"))).status_code == 404
    redis = create_redis(settings, DLM_DB, text=False)
    try:
        assert await redis.keys("dlm:*") == []
    finally:
        await redis.aclose()


# ---- tính năng tắt ----


async def test_disabled_ai_keeps_the_manual_mode(world: World) -> None:
    service = world.container.games.dear_little_me
    provider = service._provider
    service._provider = None
    try:
        api = await _employee(world)
        assert (await _quota(api))["aiEnabled"] is False
        await _consent(api)
        response = await _generate(api)
    finally:
        service._provider = provider
    assert (response.status_code, error_code(response)) == (503, "ERR-GAME-003")
    assert (await _quota(api))["used"] == 0


def test_image_provider_needs_a_model_and_the_trial_flag(settings: Settings) -> None:
    api_key = settings.model_copy(
        update={"ai_backend": AiBackend.GEMINI_API, "app_env": AppEnv.DEVELOPMENT}
    )
    assert build_image_provider(api_key) is None
    assert build_image_provider(api_key.model_copy(update={"llm_image_model": "m"})) is not None
    # Máy chủ thật dùng khóa API mà chưa bật cờ thử nghiệm: tắt tạo ảnh.
    staging = api_key.model_copy(
        update={"llm_image_model": "m", "app_env": AppEnv.STAGING, "allow_gemini_api_key": False}
    )
    assert build_image_provider(staging) is None
    trial = staging.model_copy(update={"allow_gemini_api_key": True})
    assert build_image_provider(trial) is not None


def test_deployed_image_model_needs_its_own_url_secret(settings: Settings) -> None:
    values = settings.model_dump() | {
        "app_env": AppEnv.STAGING,
        "llm_image_model": "m",
    }
    with pytest.raises(ValueError, match="DLM_URL_SECRET đang dùng giá trị mẫu"):
        Settings(**values)
    with pytest.raises(ValueError, match="DLM_URL_SECRET phải dài"):
        Settings(**(settings.model_dump() | {"dlm_url_secret": "ngan"}))


# ---- xóa dữ liệu ----


async def test_wipe_removes_the_quota_rows(world: World) -> None:
    user = await world.employee()
    api = await world.login_as(user)
    await _consent(api)
    await _generate(api)
    async with world.container.session_factory() as db, db.begin():
        await wipe_user(db, user.id)
    count = await world.database.value(
        "SELECT count(*) FROM ai_generation_quotas WHERE user_id = $1", user.id
    )
    assert count == 0
