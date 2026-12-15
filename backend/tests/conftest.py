"""Test chạy trên PostgreSQL và Redis thật, với đúng ba role tách quyền như khi triển khai."""

import asyncio
import subprocess
import sys
from collections.abc import AsyncIterator, Iterator
from pathlib import Path

import asyncpg
import httpx
import pytest
import redis
from testcontainers.core.container import DockerContainer

from app.container import Container, build_container
from app.core.config import DEV_MASTER_KEY, AiBackend, AppEnv, Settings
from app.main import create_app
from app.modules.ai.public import FakeImageProvider, FakeProvider
from app.modules.configuration.public import seed_defaults
from tests.support import ORIGIN, Database, FakeClock, World

ROOT = Path(__file__).parents[1]
COMPOSE = (ROOT.parent / "infra" / "docker-compose.yml").read_text()


def _image(name: str) -> str:
    """Dùng đúng phiên bản image mà docker-compose dùng."""
    line = next(line for line in COMPOSE.splitlines() if f"image: {name}:" in line)
    return line.split("image: ")[1].strip()


@pytest.fixture(scope="session")
def database() -> Iterator[Database]:
    container = (
        DockerContainer(_image("postgres"))
        .with_env("POSTGRES_PASSWORD", "super")
        .with_env("WW_MIGRATOR_PASSWORD", "migrator")
        .with_env("WW_APP_PASSWORD", "app")
        .with_env("WW_RETENTION_PASSWORD", "retention")
        .with_env("POSTGRES_DB", "workwell")
        .with_volume_mapping(
            str(ROOT.parent / "infra/postgres"), "/docker-entrypoint-initdb.d", "ro"
        )
        .with_exposed_ports(5432)
        .with_command("postgres -c fsync=off")
    )
    with container:
        host, port = container.get_container_host_ip(), container.get_exposed_port(5432)
        db = Database(f"{host}:{port}/workwell")
        asyncio.run(_wait_until_ready(db))
        db.alembic("upgrade", "head")
        yield db


async def _wait_until_ready(db: Database) -> None:
    for _ in range(150):
        try:
            await (await asyncpg.connect(db.dsn("ww_app", "app"))).close()
        except (OSError, asyncpg.PostgresError, asyncpg.InterfaceError):
            await asyncio.sleep(0.2)
        else:
            return
    raise TimeoutError("PostgreSQL không sẵn sàng")


@pytest.fixture(scope="session")
def redis_url() -> Iterator[str]:
    with DockerContainer(_image("redis")).with_exposed_ports(6379) as container:
        url = f"redis://{container.get_container_host_ip()}:{container.get_exposed_port(6379)}"
        client = redis.Redis.from_url(url)
        for _ in range(100):
            try:
                client.ping()
                break
            except redis.exceptions.ConnectionError:
                subprocess.run([sys.executable, "-c", "import time; time.sleep(0.1)"], check=True)
        yield url


@pytest.fixture(scope="session")
def settings(database: Database, redis_url: str) -> Settings:
    return Settings(
        app_env=AppEnv.TEST,
        database_url=database.sqlalchemy_url("ww_app", "app"),
        database_retention_url=database.sqlalchemy_url("ww_retention", "retention"),
        redis_url=redis_url,
        ai_backend=AiBackend.FAKE,
        app_master_keys=f"1:{DEV_MASTER_KEY}",
        token_hash_secret="x" * 32,
        public_base_url=ORIGIN,
        cookie_secure=False,
        smtp_host="khong-ton-tai.invalid",
        smtp_from="no-reply@congty.vn",
    )


@pytest.fixture(scope="session")
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture(scope="session")
async def container(settings: Settings, clock: FakeClock) -> AsyncIterator[Container]:
    built = build_container(settings, clock=clock)
    yield built
    await built.close()


@pytest.fixture
async def world(
    database: Database, settings: Settings, container: Container, clock: FakeClock
) -> AsyncIterator[World]:
    """Hệ thống trống, chỉ có cấu hình mặc định. Mỗi test bắt đầu lại từ đây."""
    clock.reset()
    if isinstance(container.ai, FakeProvider):
        container.ai.reset()
    if isinstance(container.image_ai, FakeImageProvider):
        container.image_ai.reset()
    await database.truncate()
    await container.session_redis.flushall()
    async with container.session_factory() as db:
        await seed_defaults(db)
    built = World(create_app(settings, container), container, clock, database)
    yield built
    await container.chat.idle()
    await container.assessment.idle()
    await built.close()


@pytest.fixture
def anonymous(world: World) -> httpx.AsyncClient:
    return world.anonymous()
