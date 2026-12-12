"""Cấu hình đọc từ biến môi trường. Ở production, cấu hình thiếu an toàn thì không khởi động."""

import base64
import binascii
from enum import StrEnum
from functools import lru_cache
from typing import Self
from urllib.parse import urlsplit

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Khóa mẫu trong .env.example. Chỉ dùng được khi phát triển.
DEV_MASTER_KEY = base64.b64encode(b"workwell-dev-master-key-32bytes!").decode()
DEV_TOKEN_SECRET = "workwell-dev-token-hash-secret-do-not-use-in-production"  # noqa: S105
DEV_DB_PASSWORD_MARK = "-dev-password"  # noqa: S105


class AppEnv(StrEnum):
    DEVELOPMENT = "development"
    TEST = "test"
    PRODUCTION = "production"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore")

    app_env: AppEnv = AppEnv.PRODUCTION
    log_level: str = "INFO"

    # Ba role DB tách quyền: ứng dụng, migration, dọn nhật ký.
    database_url: SecretStr
    database_migrator_url: SecretStr | None = None
    database_retention_url: SecretStr | None = None
    db_pool_size: int = 10
    db_max_overflow: int = 10

    # Không kèm số DB; hệ thống tự chọn db0 (phiên), db1 (giới hạn tần suất), db3 (Celery).
    redis_url: SecretStr

    # "1:<base64 32 byte>,2:<base64 32 byte>"; khóa có số lớn nhất dùng để mã hóa mới.
    app_master_keys: SecretStr
    token_hash_secret: SecretStr

    public_base_url: str
    cookie_secure: bool = True

    smtp_host: str
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_starttls: bool = True
    smtp_from: str

    @field_validator("public_base_url")
    @classmethod
    def _origin_only(cls, value: str) -> str:
        parts = urlsplit(value)
        if parts.scheme not in {"http", "https"} or not parts.netloc or parts.path not in {"", "/"}:
            raise ValueError("PUBLIC_BASE_URL phải có dạng https://ten-mien, không kèm đường dẫn")
        return f"{parts.scheme}://{parts.netloc}"

    @model_validator(mode="after")
    def _validate_secrets(self) -> Self:
        self.master_keys()
        if len(self.token_hash_secret.get_secret_value()) < 32:
            raise ValueError("TOKEN_HASH_SECRET phải dài ít nhất 32 ký tự")
        if self.app_env is AppEnv.PRODUCTION:
            self._validate_production()
        return self

    def _validate_production(self) -> None:
        problems: list[str] = []
        if DEV_MASTER_KEY in self.app_master_keys.get_secret_value():
            problems.append("APP_MASTER_KEYS đang dùng khóa mẫu")
        if self.token_hash_secret.get_secret_value() == DEV_TOKEN_SECRET:
            problems.append("TOKEN_HASH_SECRET đang dùng giá trị mẫu")
        for name in ("database_url", "database_migrator_url", "database_retention_url"):
            url: SecretStr | None = getattr(self, name)
            if url is not None and DEV_DB_PASSWORD_MARK in url.get_secret_value():
                problems.append(f"{name.upper()} đang dùng mật khẩu mẫu")
        if not self.public_base_url.startswith("https://"):
            problems.append("PUBLIC_BASE_URL phải dùng https")
        if not self.cookie_secure:
            problems.append("COOKIE_SECURE phải bật")
        if not self.smtp_starttls:
            problems.append("SMTP_STARTTLS phải bật")
        if problems:
            raise ValueError("Cấu hình production không an toàn: " + "; ".join(problems))

    def master_keys(self) -> dict[int, bytes]:
        keys: dict[int, bytes] = {}
        for item in self.app_master_keys.get_secret_value().split(","):
            version, _, encoded = item.strip().partition(":")
            try:
                number = int(version)
                key = base64.b64decode(encoded, validate=True)
            except (ValueError, binascii.Error):
                raise ValueError("APP_MASTER_KEYS phải có dạng '1:<base64>,2:<base64>'") from None
            if number < 1 or len(key) != 32 or number in keys:
                raise ValueError(
                    "APP_MASTER_KEYS: khóa phải dài 32 byte, số phiên bản >= 1 và không trùng"
                )
            keys[number] = key
        return keys

    def redis_db(self, db: int) -> str:
        return f"{self.redis_url.get_secret_value().rstrip('/')}/{db}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
