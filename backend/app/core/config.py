"""Cấu hình đọc từ biến môi trường. Trên staging và production, cấu hình kém an toàn thì dừng."""

import base64
import binascii
from enum import StrEnum
from functools import lru_cache
from typing import Self
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Khóa mẫu trong .env.example. Chỉ dùng được khi phát triển.
DEV_MASTER_KEY = base64.b64encode(b"workwell-dev-master-key-32bytes!").decode()
DEV_TOKEN_SECRET = "workwell-dev-token-hash-secret-do-not-use-in-production"  # noqa: S105
DEV_STAT_SECRET = "workwell-dev-stat-hmac-secret-do-not-use-in-production"  # noqa: S105
DEV_DLM_SECRET = "workwell-dev-dear-little-me-url-secret-not-for-production"  # noqa: S105
DEV_DB_PASSWORD_MARK = "-dev-password"  # noqa: S105


class AppEnv(StrEnum):
    DEVELOPMENT = "development"
    TEST = "test"
    # Máy demo: kiểm tra như production, trừ xác nhận AI không lưu dữ liệu. Chỉ dùng dữ liệu giả.
    STAGING = "staging"
    PRODUCTION = "production"

    @property
    def deployed(self) -> bool:
        """Chạy trên máy chủ thật, có người dùng ngoài nhóm phát triển."""
        return self in {AppEnv.STAGING, AppEnv.PRODUCTION}


class AiBackend(StrEnum):
    """`fake` chỉ để phát triển, test và CI; `gemini_api` (khóa API) chỉ với dữ liệu giả."""

    VERTEX = "vertex"
    GEMINI_API = "gemini_api"
    FAKE = "fake"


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

    # Nhịp giữ kết nối của luồng thông báo SSE; test đặt ngắn.
    sse_heartbeat_seconds: float = Field(default=25, gt=0)

    # Cấu hình AI nằm ở biến môi trường, không ở system_configs (D46).
    ai_backend: AiBackend = AiBackend.VERTEX
    gemini_api_key: SecretStr | None = None
    # Tạm thời trong giai đoạn thử: cho máy chủ thật chạy `gemini_api`. Phải tắt trước go-live.
    allow_gemini_api_key: bool = False
    google_cloud_project: str | None = None
    google_cloud_location: str | None = None
    # Quản trị/Pháp chế đặt true sau khi nhận văn bản miễn trừ ghi log chống lạm dụng của Google.
    ai_zero_retention_verified: bool = False
    llm_chat_model: str = "gemini-3.8-flash"
    llm_sos_model: str = "gemini-3.8-flash"
    llm_summary_model: str = "gemini-3.5-flash-lite"
    # Model tạo ảnh của Dear Little Me. Để trống thì tắt tạo ảnh AI, chỉ còn tự tải 2 ảnh.
    llm_image_model: str = ""
    # Khóa ký URL tải ảnh kết quả (D29).
    dlm_url_secret: SecretStr = SecretStr(DEV_DLM_SECRET)
    # Không lưu thêm ảnh khi bộ nhớ Redis (dùng chung với phiên đăng nhập) sẽ vượt mức này.
    dlm_redis_budget_mb: int = Field(default=8, ge=1)
    # Chỉ với `fake`: số giây AI giả chờ trước khi phân loại, để thử hỏng giữa lúc xác nhận SOS.
    fake_ai_delay: float = Field(default=0.0, ge=0)
    # Khóa băm giả danh cho thống kê ẩn danh (docs/08 mục 2.3).
    stat_hmac_secret: SecretStr = SecretStr(DEV_STAT_SECRET)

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
        if len(self.stat_hmac_secret.get_secret_value()) < 32:
            raise ValueError("STAT_HMAC_SECRET phải dài ít nhất 32 ký tự")
        if len(self.dlm_url_secret.get_secret_value()) < 32:
            raise ValueError("DLM_URL_SECRET phải dài ít nhất 32 ký tự")
        if self.app_env.deployed:
            self._validate_deployed()
        return self

    def _validate_deployed(self) -> None:
        problems: list[str] = []
        if DEV_MASTER_KEY in self.app_master_keys.get_secret_value():
            problems.append("APP_MASTER_KEYS đang dùng khóa mẫu")
        if self.token_hash_secret.get_secret_value() == DEV_TOKEN_SECRET:
            problems.append("TOKEN_HASH_SECRET đang dùng giá trị mẫu")
        if self.stat_hmac_secret.get_secret_value() == DEV_STAT_SECRET:
            problems.append("STAT_HMAC_SECRET đang dùng giá trị mẫu")
        if self.llm_image_model and self.dlm_url_secret.get_secret_value() == DEV_DLM_SECRET:
            problems.append("DLM_URL_SECRET đang dùng giá trị mẫu")
        problems += self._ai_problems()
        production = self.app_env is AppEnv.PRODUCTION
        if production and not self.ai_zero_retention_verified and not self._trial_api_key():
            problems.append("AI_ZERO_RETENTION_VERIFIED chưa được xác nhận")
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
            raise ValueError(f"Cấu hình {self.app_env} không an toàn: " + "; ".join(problems))

    def _trial_api_key(self) -> bool:
        return self.allow_gemini_api_key and self.ai_backend is AiBackend.GEMINI_API

    def _ai_problems(self) -> list[str]:
        """Dữ liệu tâm lý chỉ được gửi cho mô hình ở cấu hình đã cam kết không lưu (D30, D46)."""
        if self._trial_api_key():
            key = self.gemini_api_key
            return [] if key and key.get_secret_value().strip() else ["thiếu GEMINI_API_KEY"]
        problems: list[str] = []
        if self.ai_backend is not AiBackend.VERTEX:
            problems.append("AI_BACKEND phải là vertex")
        if self.gemini_api_key is not None:
            problems.append("GEMINI_API_KEY không được có mặt")
        if not self.google_cloud_project:
            problems.append("thiếu GOOGLE_CLOUD_PROJECT")
        location = (self.google_cloud_location or "").strip().lower()
        if not location:
            problems.append("thiếu GOOGLE_CLOUD_LOCATION")
        elif location == "global":
            problems.append("GOOGLE_CLOUD_LOCATION không được là global (không bảo đảm nơi xử lý)")
        return problems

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
