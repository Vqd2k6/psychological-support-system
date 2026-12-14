"""Dựng cơ sở dữ liệu kiểu Render: chủ cơ sở dữ liệu có CREATEROLE nhưng không phải superuser."""

import asyncio
import os
import subprocess
import sys
from collections.abc import Iterator
from pathlib import Path

import asyncpg
import pytest
from sqlalchemy.engine import make_url
from testcontainers.core.container import DockerContainer

from app.deploy_env import database_urls

ROOT = Path(__file__).parents[1]
COMPOSE = (ROOT.parent / "infra" / "docker-compose.yml").read_text()
POSTGRES = next(line for line in COMPOSE.splitlines() if "image: postgres:" in line).split()[-1]

# Mật khẩu kiểu generateValue của Render: base64, có "/", "+", "=".
PASSWORDS = {
    "WW_MIGRATOR_PASSWORD": "mi/gr+at=or",
    "WW_APP_PASSWORD": "a/p+p=",
    "WW_RETENTION_PASSWORD": "re/ten+tion",
}


@pytest.fixture(scope="module")
def render_like() -> Iterator[dict[str, str]]:
    container = (
        DockerContainer(POSTGRES)
        .with_env("POSTGRES_PASSWORD", "super")
        .with_exposed_ports(5432)
        .with_command("postgres -c fsync=off")
    )
    with container:
        host, port = container.get_container_host_ip(), container.get_exposed_port(5432)
        superuser = f"postgresql://postgres:super@{host}:{port}/postgres"
        asyncio.run(_prepare(superuser))
        yield PASSWORDS | {
            "DB_HOST": host,
            "DB_PORT": str(port),
            "DB_NAME": "staging",
            "DB_ADMIN_USER": "render_owner",
            "DB_ADMIN_PASSWORD": "ow/ner+",
        }


async def _prepare(superuser: str) -> None:
    for _ in range(150):
        try:
            connection = await asyncpg.connect(superuser)
            break
        except (OSError, asyncpg.PostgresError, asyncpg.InterfaceError):
            await asyncio.sleep(0.2)
    else:
        raise TimeoutError("PostgreSQL không sẵn sàng")
    try:
        await connection.execute("CREATE ROLE render_owner LOGIN CREATEROLE PASSWORD 'ow/ner+'")
        await connection.execute("CREATE DATABASE staging OWNER render_owner")
    finally:
        await connection.close()


def _run(env: dict[str, str], *command: str) -> subprocess.CompletedProcess[str]:
    launch = [sys.executable, "-m", "app.deploy_env", sys.executable, "-m", *command]
    return subprocess.run(
        launch, cwd=ROOT, env=os.environ | env, capture_output=True, text=True, check=False
    )


def _dsn(env: dict[str, str], name: str) -> str:
    return database_urls(env)[name].replace("postgresql+asyncpg://", "postgresql://")


def test_urls_keep_special_characters_in_passwords(render_like: dict[str, str]) -> None:
    urls = database_urls(render_like)
    assert make_url(urls["DATABASE_URL"]).password == "a/p+p="
    assert make_url(urls["DATABASE_ADMIN_URL"]).username == "render_owner"
    assert database_urls({"WW_APP_PASSWORD": "x"}) == {}


async def test_bootstrap_without_superuser_then_migrate(render_like: dict[str, str]) -> None:
    for _ in range(2):
        done = _run(render_like, "app.cli", "bootstrap-db")
        assert done.returncode == 0, done.stderr
        for password in PASSWORDS.values():
            assert password not in done.stdout + done.stderr
    migrated = _run(render_like, "alembic", "upgrade", "head")
    assert migrated.returncode == 0, migrated.stderr

    app = await asyncpg.connect(_dsn(render_like, "DATABASE_URL"))
    try:
        assert await app.fetchval("SELECT count(*) FROM users") == 0
        assert await app.fetchval("SHOW statement_timeout") == "30s"
        with pytest.raises(asyncpg.InsufficientPrivilegeError):
            await app.execute("CREATE TABLE la (id int)")
    finally:
        await app.close()

    owner = await asyncpg.connect(_dsn(render_like, "DATABASE_MIGRATOR_URL"))
    try:
        assert (
            await owner.fetchval(
                "SELECT nspowner::regrole::text FROM pg_namespace WHERE nspname = 'public'"
            )
            == "ww_migrator"
        )
    finally:
        await owner.close()


def test_bootstrap_names_missing_variables() -> None:
    done = subprocess.run(
        [sys.executable, "-m", "app.cli", "bootstrap-db"],
        cwd=ROOT,
        env={"PATH": os.environ["PATH"]},
        capture_output=True,
        text=True,
        check=False,
    )
    assert done.returncode == 2
    assert "DATABASE_ADMIN_URL" in done.stderr
