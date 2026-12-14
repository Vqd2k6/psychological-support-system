"""Ghép URL cơ sở dữ liệu từ từng phần, cho máy chủ không tự ghép được biến môi trường (Render).

Render đưa máy chủ, cổng, tên cơ sở dữ liệu thành từng biến riêng, còn mật khẩu sinh ngẫu nhiên
có thể chứa "/" hay "+". app/__init__.py gọi `fill_database_urls()` nên mọi lệnh `python -m app...`,
uvicorn, Celery và alembic đều có URL, kể cả lệnh chạy tay trong Render Shell. Không có DB_HOST
(Docker Compose, test) thì không làm gì; biến đã đặt sẵn thì giữ nguyên.
"""

import os
from collections.abc import Mapping, MutableMapping
from urllib.parse import quote

ROLE_URLS = {
    "DATABASE_URL": ("ww_app", "WW_APP_PASSWORD"),
    "DATABASE_MIGRATOR_URL": ("ww_migrator", "WW_MIGRATOR_PASSWORD"),
    "DATABASE_RETENTION_URL": ("ww_retention", "WW_RETENTION_PASSWORD"),
}


def database_urls(env: Mapping[str, str]) -> dict[str, str]:
    host = env.get("DB_HOST")
    if not host:
        return {}
    where = f"{host}:{env.get('DB_PORT') or '5432'}/{env['DB_NAME']}"
    urls = {
        name: f"postgresql+asyncpg://{user}:{quote(env[password], safe='')}@{where}"
        for name, (user, password) in ROLE_URLS.items()
        if env.get(password)
    }
    if env.get("DB_ADMIN_USER") and env.get("DB_ADMIN_PASSWORD"):
        user = quote(env["DB_ADMIN_USER"], safe="")
        urls["DATABASE_ADMIN_URL"] = (
            f"postgresql://{user}:{quote(env['DB_ADMIN_PASSWORD'], safe='')}@{where}"
        )
    return urls


def fill_database_urls(env: MutableMapping[str, str] = os.environ) -> None:
    for name, url in database_urls(env).items():
        env.setdefault(name, url)
