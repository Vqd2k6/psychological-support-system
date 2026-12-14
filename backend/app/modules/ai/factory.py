from app.core.config import AiBackend, AppEnv, Settings
from app.core.logging import get_logger
from app.modules.ai.fake import FakeProvider
from app.modules.ai.gemini import GeminiProvider
from app.modules.ai.provider import LLMProvider

log = get_logger(__name__)


def build_provider(settings: Settings) -> LLMProvider:
    if settings.ai_backend is AiBackend.FAKE:
        fake = FakeProvider()
        fake.classify_delay = settings.fake_ai_delay
        return fake
    refused = settings.app_env.deployed and not settings.allow_gemini_api_key
    if settings.ai_backend is AiBackend.GEMINI_API and refused:
        # `Settings` đã chặn trường hợp này trên máy chủ thật; giữ ở đây như lớp phòng thủ thứ hai.
        raise RuntimeError("Staging và production bắt buộc dùng Vertex AI.")
    if settings.ai_backend is AiBackend.GEMINI_API:
        log.warning("ai_backend_gemini_api", extra={"note": "chỉ dùng với dữ liệu giả"})
    if settings.app_env is AppEnv.STAGING and not settings.ai_zero_retention_verified:
        log.warning(
            "staging_ai_zero_retention_unverified",
            extra={"note": "AI thật chưa xác nhận không lưu dữ liệu, chỉ dùng dữ liệu giả"},
        )
    return GeminiProvider(settings)
