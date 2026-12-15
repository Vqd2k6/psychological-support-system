"""Tạo ứng dụng FastAPI."""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.container import Container, build_container
from app.core.auth import verify_origin
from app.core.config import Settings, get_settings
from app.core.errors import register_error_handlers
from app.core.logging import configure_logging
from app.core.middleware import RequestContextMiddleware
from app.modules.analytics.router import router as analytics_router
from app.modules.assessment.router import router as assessment_router
from app.modules.audit.router import router as audit_router
from app.modules.care.router import admin_router as care_admin_router
from app.modules.care.router import employee_router as care_employee_router
from app.modules.care.router import router as care_router
from app.modules.chat.router import router as chat_router
from app.modules.configuration.router import router as configuration_router
from app.modules.games.router import router as games_router
from app.modules.identity.router import router as identity_router
from app.modules.notifications.router import router as notifications_router
from app.modules.organization.router import router as organization_router
from app.modules.safety.router import router as safety_router
from app.modules.workforce.router import router as workforce_router
from app.workers.wake import wake_outbox

API_PREFIX = "/api/v1"


def create_app(settings: Settings | None = None, container: Container | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)
    container = container or build_container(settings, wake_worker=wake_outbox)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        await container.close()

    # Tài liệu API tự sinh chỉ mở khi phát triển, không mở trên máy chủ thật.
    show_docs = not settings.app_env.deployed
    app = FastAPI(
        title="WorkWell Psychological Support System API",
        version="1.10.0",
        lifespan=lifespan,
        docs_url=f"{API_PREFIX}/docs" if show_docs else None,
        openapi_url=f"{API_PREFIX}/openapi.json" if show_docs else None,
        redoc_url=None,
    )
    _bind(app, settings, container)
    register_error_handlers(app)
    app.add_middleware(RequestContextMiddleware)

    api = APIRouter(prefix=API_PREFIX, dependencies=[Depends(verify_origin)])
    for router in (
        configuration_router,
        identity_router,
        workforce_router,
        organization_router,
        audit_router,
        notifications_router,
        safety_router,
        chat_router,
        assessment_router,
        care_router,
        care_employee_router,
        care_admin_router,
        analytics_router,
        games_router,
    ):
        api.include_router(router)
    app.include_router(api)
    app.include_router(_health_router())
    return app


def _bind(app: FastAPI, settings: Settings, container: Container) -> None:
    """Các cổng mà tầng thấp cần nhưng do tầng cao cung cấp được nối tại đây."""
    app.state.settings = settings
    app.state.container = container
    app.state.session_factory = container.session_factory
    app.state.cipher = container.cipher
    app.state.rate_limiter = container.rate_limiter
    app.state.authenticator = container.auth
    app.state.auth_service = container.auth
    app.state.actor_directory = container.accounts
    app.state.profile_loader = container.views
    app.state.organization = container.organization
    app.state.workforce = container.workforce
    app.state.handovers = container.handovers
    app.state.imports = container.imports
    app.state.sos = container.sos
    app.state.chat = container.chat
    app.state.assessment = container.assessment
    app.state.care = container.care
    app.state.games = container.games
    app.state.erasure = container.erasure
    app.state.dashboard = container.dashboard
    app.state.notification_bus = container.notification_bus


def _health_router() -> APIRouter:
    router = APIRouter(include_in_schema=False)

    @router.get("/healthz")
    async def healthz() -> dict[str, str]:
        return {"status": "ok"}

    @router.get("/readyz")
    async def readyz(request: Request) -> JSONResponse:
        container: Container = request.app.state.container
        database, redis = await asyncio.gather(_database_ok(container), _redis_ok(container))
        ready = database and redis
        checks = {"database": "ok" if database else "down", "redis": "ok" if redis else "down"}
        return JSONResponse(checks, status_code=200 if ready else 503)

    return router


async def _database_ok(container: Container) -> bool:
    try:
        async with container.engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
    except (SQLAlchemyError, OSError):
        return False
    return True


async def _redis_ok(container: Container) -> bool:
    try:
        await container.session_redis.ping()
    except (RedisError, OSError):
        return False
    return True
