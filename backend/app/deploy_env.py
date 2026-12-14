"""Ghép URL cơ sở dữ liệu từ từng phần rồi chạy lệnh: python -m app.deploy_env <lệnh>.

Render đưa máy chủ, cổng, tên cơ sở dữ liệu thành từng biến riêng và không ghép biến với nhau,
còn mật khẩu sinh ngẫu nhiên có thể chứa "/" hay "+". Khi không có DB_HOST (Docker Compose,
test), lệnh chạy với biến môi trường giữ nguyên.
"""

import os
import sys
from collections.abc import Mapping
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


def main(argv: list[str]) -> None:
    if not argv:
        sys.exit("Cách dùng: python -m app.deploy_env <lệnh> [tham số...]")
    os.environ.update(database_urls(os.environ))
    os.execvp(argv[0], argv)  # noqa: S606 - chạy lệnh do người vận hành đặt trong render.yaml


if __name__ == "__main__":
    main(sys.argv[1:])
