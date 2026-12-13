"""Đồ nghề dùng chung của test."""

import os
import subprocess
import sys
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import asyncpg
import httpx
from argon2 import PasswordHasher
from fastapi import FastAPI

from app.container import Container
from app.core.auth import CSRF_COOKIE, CSRF_HEADER, SESSION_COOKIE, Role
from app.modules.ai.public import FakeProvider
from app.modules.identity.models import User
from app.modules.identity.types import UserStatus
from app.modules.notifications.public import dispatch_outbox
from app.modules.organization.models import Department, ManagerScope
from tests.spec import check_response

HOST = "workwell.test"
ORIGIN = f"http://{HOST}"
PASSWORD = "mat-khau-rat-dai-2026"
PASSWORD_HASH = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1).hash(PASSWORD)
ROOT = Path(__file__).parents[1]


class FakeClock:
    """Đồng hồ giả: chạy theo giờ thật cộng độ lệch, hoặc đứng yên ở một thời điểm (`freeze`)."""

    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self._offset = timedelta()
        self._frozen: datetime | None = None

    def freeze(self, moment: datetime) -> None:
        """Đứng yên tại `moment` (có múi giờ) để thử đúng ranh giới phút."""
        self._frozen = moment

    def advance(self, **kwargs: float) -> None:
        delta = timedelta(**kwargs)
        if self._frozen is not None:
            self._frozen += delta
        else:
            self._offset += delta

    def now(self) -> datetime:
        return self._frozen or datetime.now(UTC) + self._offset


@dataclass(frozen=True)
class Database:
    address: str

    def dsn(self, user: str = "postgres", password: str = "super") -> str:
        return f"postgresql://{user}:{password}@{self.address}"

    def sqlalchemy_url(self, user: str, password: str) -> str:
        return self.dsn(user, password).replace("postgresql://", "postgresql+asyncpg://")

    def alembic(self, *arguments: str) -> None:
        env = os.environ | {"DATABASE_MIGRATOR_URL": self.sqlalchemy_url("ww_migrator", "migrator")}
        command = [sys.executable, "-m", "alembic", *arguments]
        result = subprocess.run(command, cwd=ROOT, env=env, capture_output=True, text=True)
        assert result.returncode == 0, result.stderr

    async def run(
        self, sql: str, *args: Any, user: str = "postgres", password: str = "super"
    ) -> Any:
        """Chạy thẳng SQL, mặc định bằng superuser, để dựng hoặc kiểm tra dữ liệu."""
        connection = await asyncpg.connect(self.dsn(user, password))
        try:
            return await connection.fetch(sql, *args)
        finally:
            await connection.close()

    async def value(self, sql: str, *args: Any) -> Any:
        [row] = await self.run(sql, *args)
        return row[0]

    async def truncate(self) -> None:
        connection = await asyncpg.connect(self.dsn())
        try:
            # Tạm tắt trigger chặn xóa nhật ký, chỉ superuser làm được.
            await connection.execute("SET session_replication_role = replica")
            tables = await connection.fetchval(
                "SELECT string_agg(quote_ident(tablename), ', ') FROM pg_tables "
                "WHERE schemaname = 'public' AND tablename !~ '^(alembic_version|audit_logs_)'"
            )
            await connection.execute(f"TRUNCATE {tables}")
        finally:
            await connection.close()


@dataclass
class Mailbox:
    """Thay cho máy chủ SMTP. `broken` giả lập lúc SMTP hỏng."""

    sent: list[tuple[str, str, str]] = field(default_factory=list)
    broken: bool = False

    async def send(self, *, to: str, subject: str, text: str) -> None:
        if self.broken:
            raise ConnectionRefusedError
        self.sent.append((to, subject, text))


class Api(httpx.AsyncClient):
    """Client tự gắn Origin, CSRF, Idempotency-Key và so mọi phản hồi với docs/openapi.yaml."""

    def __init__(self, app: FastAPI, ip: str = "10.0.0.1") -> None:
        super().__init__(
            transport=httpx.ASGITransport(app, client=(ip, 1234)),
            base_url=f"{ORIGIN}/api/v1/",
            headers={"Origin": ORIGIN},
        )
        self.app = app
        self.check = True

    async def request(self, method: str, url: Any, **kwargs: Any) -> httpx.Response:
        headers = dict(kwargs.pop("headers", None) or {})
        if CSRF_COOKIE in self.cookies:
            headers.setdefault(CSRF_HEADER, self.cookies[CSRF_COOKIE])
        key = kwargs.pop("key", None)
        if key is not None:
            headers["Idempotency-Key"] = str(key)
        headers = {name: value for name, value in headers.items() if value is not None}
        response = await super().request(method, str(url).lstrip("/"), headers=headers, **kwargs)
        if self.check:
            check_response(response)
        return response

    async def create(self, url: str, key: Any = None, **kwargs: Any) -> httpx.Response:
        """POST tạo mới, tự sinh Idempotency-Key."""
        return await self.request("POST", url, key=key or uuid4(), **kwargs)


class World:
    def __init__(
        self, app: FastAPI, container: Container, clock: FakeClock, database: Database
    ) -> None:
        self.app, self.container, self.clock, self.database = app, container, clock, database
        self.mailbox = Mailbox()
        self._clients: list[Api] = []

    @property
    def ai(self) -> FakeProvider:
        provider = self.container.ai
        assert isinstance(provider, FakeProvider)
        return provider

    async def close(self) -> None:
        for client in self._clients:
            await client.aclose()

    def anonymous(self, ip: str = "10.0.0.1") -> Api:
        client = Api(self.app, ip)
        self._clients.append(client)
        return client

    async def login_as(self, user: User) -> Api:
        """Mở phiên trực tiếp, không qua mật khẩu, cho các test không nói về đăng nhập."""
        version = await self.database.value(
            "SELECT session_version FROM users WHERE id = $1", user.id
        )
        session = await self.container.auth._sessions.create(user.id, Role(user.role), version)
        client = self.anonymous()
        client.cookies.set(SESSION_COOKIE, session.session_id, domain=HOST)
        client.cookies.set(CSRF_COOKIE, session.csrf_token, domain=HOST)
        return client

    # ---- dựng dữ liệu ----

    async def user(self, role: Role, status: str = UserStatus.ACTIVE, **values: Any) -> User:
        user_id = uuid4()
        name = f"{role.value.lower()}-{user_id.hex[:8]}"
        user = User(
            id=user_id,
            email=values.pop("email", f"{name}@congty.vn"),
            full_name=values.pop("full_name", name),
            role=role,
            status=status,
            password_hash=None if status == UserStatus.PENDING else PASSWORD_HASH,
            consent_at=None if status == UserStatus.PENDING else self.clock.now(),
            consent_version=None if status == UserStatus.PENDING else "v1",
            deactivated_at=self.clock.now() if status == UserStatus.DEACTIVATED else None,
            **values,
        )
        async with self.container.session_factory() as db, db.begin():
            db.add(user)
            if role is Role.MANAGER:
                await db.flush()
                scope = ManagerScope(id=uuid4(), manager_user_id=user.id, scope_type="COMPANY")
                db.add(scope)
        return user

    async def admin(self, **values: Any) -> User:
        return await self.user(Role.ADMIN, **values)

    async def psychologist(self, **values: Any) -> User:
        return await self.user(Role.PSYCHOLOGIST, **values)

    async def department(self, code: str = "IT", **values: Any) -> Department:
        existing = await self.database.run("SELECT id FROM departments WHERE code = $1", code)
        department = Department(
            id=existing[0]["id"] if existing else uuid4(), code=code, name=f"Phòng {code}", **values
        )
        if not existing:
            async with self.container.session_factory() as db, db.begin():
                db.add(department)
        return department

    async def employee(
        self, primary: User | None = None, backup: User | None = None, **values: Any
    ) -> User:
        primary = primary or await self.psychologist()
        backup = backup or await self.psychologist()
        department = await self.department()
        return await self.user(
            Role.EMPLOYEE,
            department_id=department.id,
            primary_psychologist_id=primary.id,
            backup_psychologist_id=backup.id,
            **values,
        )

    async def case(self, employee: User | None, psychologist: User, **values: Any) -> UUID:
        """Hồ sơ tâm lý. M1 chưa có API tạo hồ sơ nên ghi thẳng vào DB."""
        case_id = uuid4()
        fields = {
            "id": case_id,
            "case_code": f"CASE-{case_id.hex[:12]}",
            "employee_id": employee.id if employee else None,
            "psychologist_id": psychologist.id,
            **values,
        }
        marks = ", ".join(f"${index}" for index in range(1, len(fields) + 1))
        sql = f"INSERT INTO psychology_cases ({', '.join(fields)}) VALUES ({marks})"
        await self.database.run(sql, *fields.values())
        return case_id

    # ---- đọc lại ----

    async def deliver(self) -> int:
        async with self.container.session_factory() as db:
            return await dispatch_outbox(db, self.container.cipher, self.mailbox, self.clock)

    async def last_email(self, to: str) -> str:
        await self.deliver()
        return next(text for address, _, text in reversed(self.mailbox.sent) if address == to)

    async def invite_code(self, email: str) -> str:
        text = await self.last_email(email)
        return next(word for word in text.split() if word.startswith("WW-"))

    async def audit(self, action: str) -> list[dict[str, Any]]:
        rows = await self.database.run(
            "SELECT category, actor_id, case_id, metadata::text AS metadata FROM audit_logs "
            "WHERE action_code = $1 ORDER BY created_at",
            action,
        )
        return [dict(row) for row in rows]


def error_code(response: httpx.Response) -> str:
    code: str = response.json()["error"]["code"]
    return code


def detail_codes(response: httpx.Response) -> set[str]:
    return {item["code"] for item in response.json()["error"]["details"]}
