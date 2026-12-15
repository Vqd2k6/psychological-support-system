"""Dựng các service và nối chúng với nhau. API, worker và CLI dùng chung phần này."""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncEngine

from app import models  # noqa: F401  (nạp mọi bảng)
from app.core.clock import Clock, SystemClock
from app.core.config import Settings
from app.core.crypto import Cipher, TokenHasher
from app.core.db import SessionFactory, create_engine, create_session_factory
from app.core.ratelimit import RateLimiter
from app.core.redis import DLM_DB, LIMITER_DB, SESSION_DB, create_redis
from app.modules.ai.public import (
    AiQuota,
    ImageGenerationProvider,
    LLMProvider,
    build_image_provider,
    build_provider,
)
from app.modules.analytics.public import Analytics, AnonHasher, Dashboard
from app.modules.assessment.public import AnswerBook, AssessmentService, AssessmentSubject
from app.modules.care.public import CareService, Digest, ErasureService, Wiper
from app.modules.chat.public import ChatService, ChatSubject
from app.modules.games.public import DearLittleMe, GamesService, ImageStore
from app.modules.identity.public import (
    Accounts,
    AuthService,
    LoginLockout,
    Passwords,
    SessionStore,
)
from app.modules.notifications.public import BUS_SESSION_KEY, EmailQueue, NotificationBus
from app.modules.organization.public import OrganizationService
from app.modules.safety.public import SosService, SosSource, SubjectRegistry
from app.modules.workforce.public import (
    AccountViews,
    HandoverService,
    ImportService,
    WorkforceService,
)


async def _no_wake() -> None:
    """Không báo worker; tác vụ quét định kỳ sẽ gửi."""


@dataclass(frozen=True, slots=True)
class Container:
    settings: Settings
    engine: AsyncEngine
    session_factory: SessionFactory
    session_redis: Redis
    limiter_redis: Redis
    dlm_redis: Redis
    cipher: Cipher
    clock: Clock
    ai: LLMProvider
    # `None` là tắt tạo ảnh AI của Dear Little Me.
    image_ai: ImageGenerationProvider | None
    analytics: Analytics
    dashboard: Dashboard
    subjects: SubjectRegistry
    sos: SosService
    chat: ChatService
    assessment: AssessmentService
    care: CareService
    games: GamesService
    digest: Digest
    wiper: Wiper
    erasure: ErasureService
    notification_bus: NotificationBus
    rate_limiter: RateLimiter
    accounts: Accounts
    auth: AuthService
    organization: OrganizationService
    views: AccountViews
    workforce: WorkforceService
    handovers: HandoverService
    imports: ImportService

    async def close(self) -> None:
        await self.chat.aclose()
        await self.assessment.aclose()
        await self.session_redis.aclose()
        await self.limiter_redis.aclose()
        await self.dlm_redis.aclose()
        await self.engine.dispose()


def build_container(
    settings: Settings,
    *,
    clock: Clock | None = None,
    wake_worker: Callable[[], Awaitable[None]] = _no_wake,
    pooled: bool = True,
) -> Container:
    clock = clock or SystemClock()
    engine = create_engine(settings, pooled=pooled)
    session_redis = create_redis(settings, SESSION_DB)
    bus = NotificationBus(session_redis)
    session_factory = create_session_factory(engine, info={BUS_SESSION_KEY: bus})
    limiter_redis = create_redis(settings, LIMITER_DB)
    dlm_redis = create_redis(settings, DLM_DB, text=False)
    cipher = Cipher(settings.master_keys())
    hasher = TokenHasher(settings.token_hash_secret.get_secret_value())
    emails = EmailQueue(cipher, wake_worker, clock)
    lockout = LoginLockout(session_redis)
    limiter = RateLimiter(limiter_redis)
    accounts = Accounts(
        hasher=hasher,
        emails=emails,
        lockout=lockout,
        clock=clock,
        public_base_url=settings.public_base_url,
    )
    views = AccountViews(accounts, clock)
    analytics = Analytics(AnonHasher(settings.stat_hmac_secret.get_secret_value()), clock)
    subjects = SubjectRegistry()
    ai = build_provider(settings)
    image_ai = build_image_provider(settings)
    quota = AiQuota(limiter)
    sos = SosService(
        accounts=accounts,
        emails=emails,
        analytics=analytics,
        subjects=subjects,
        clock=clock,
        public_base_url=settings.public_base_url,
    )
    book = AnswerBook(cipher)
    subjects.register(SosSource.CHAT, ChatSubject(cipher))
    subjects.register(SosSource.ASSESSMENT, AssessmentSubject(book))
    chat = ChatService(
        session_factory=session_factory,
        accounts=accounts,
        sos=sos,
        analytics=analytics,
        ai=ai,
        quota=quota,
        cipher=cipher,
        clock=clock,
    )
    assessment = AssessmentService(
        session_factory=session_factory,
        accounts=accounts,
        sos=sos,
        analytics=analytics,
        ai=ai,
        quota=quota,
        book=book,
        clock=clock,
    )
    wiper = Wiper(
        accounts=accounts,
        chat=chat,
        assessment=assessment,
        sos=sos,
        emails=emails,
        clock=clock,
    )
    return Container(
        settings=settings,
        engine=engine,
        session_factory=session_factory,
        session_redis=session_redis,
        limiter_redis=limiter_redis,
        dlm_redis=dlm_redis,
        cipher=cipher,
        clock=clock,
        ai=ai,
        image_ai=image_ai,
        analytics=analytics,
        dashboard=Dashboard(accounts),
        subjects=subjects,
        sos=sos,
        chat=chat,
        assessment=assessment,
        care=CareService(
            accounts=accounts,
            chat=chat,
            assessment=assessment,
            sos=sos,
            analytics=analytics,
            cipher=cipher,
            clock=clock,
        ),
        digest=Digest(
            accounts=accounts,
            emails=emails,
            clock=clock,
            public_base_url=settings.public_base_url,
        ),
        wiper=wiper,
        erasure=ErasureService(accounts=accounts, sos=sos, wiper=wiper, emails=emails, clock=clock),
        notification_bus=bus,
        rate_limiter=limiter,
        accounts=accounts,
        auth=AuthService(
            session_factory=session_factory,
            sessions=SessionStore(session_redis),
            lockout=lockout,
            limiter=limiter,
            passwords=Passwords(),
            hasher=hasher,
            emails=emails,
            clock=clock,
            public_base_url=settings.public_base_url,
        ),
        organization=OrganizationService(accounts),
        views=views,
        games=GamesService(
            accounts=accounts,
            analytics=analytics,
            clock=clock,
            dear_little_me=DearLittleMe(
                accounts=accounts,
                clock=clock,
                provider=image_ai,
                store=ImageStore(
                    dlm_redis,
                    settings.master_keys(),
                    settings.dlm_url_secret.get_secret_value(),
                    settings.dlm_redis_budget_mb * 1024 * 1024,
                ),
            ),
        ),
        workforce=WorkforceService(accounts, views, clock, sos),
        handovers=HandoverService(accounts, sos),
        imports=ImportService(accounts, cipher, clock),
    )
