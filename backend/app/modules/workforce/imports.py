"""Import nhân sự hàng loạt: kiểm tra trước, rồi mới tạo. Một dòng lỗi thì không tạo ai."""

import asyncio
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from pydantic import TypeAdapter, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Principal, Role
from app.core.clock import Clock
from app.core.crypto import Cipher
from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode, detail_from_pydantic
from app.core.schemas import Email, OptionalEmail, OptionalPhone
from app.modules.audit.public import AuditAction, record
from app.modules.identity.public import Account, Accounts, NewAccount, UserStatus
from app.modules.organization.public import (
    COMPANY_CODE,
    OrgUnit,
    ScopeSelection,
    ScopeType,
    check_selection,
    departments_by_id,
    replace_scopes,
    units_by_code,
)
from app.modules.workforce import repository
from app.modules.workforce.import_file import RawRow, parse
from app.modules.workforce.models import UserImport
from app.modules.workforce.schemas import FullName, UserImportItem
from app.modules.workforce.service import is_active_psychologist

IMPORT_TTL = timedelta(minutes=30)
_TABLE = "user_imports"
_COLUMN = "rows_encrypted"

_ADAPTERS: dict[str, TypeAdapter[Any]] = {
    "full_name": TypeAdapter(FullName),
    "email": TypeAdapter(Email),
    "phone_number": TypeAdapter(OptionalPhone),
    "personal_email": TypeAdapter(OptionalEmail),
}


@dataclass(slots=True)
class _Reference:
    """Dữ liệu tra cứu cho cả tệp, đọc một lần thay vì đọc theo từng dòng."""

    accounts: dict[str, Account]
    departments: dict[str, OrgUnit]
    groups: dict[str, OrgUnit]


@dataclass(slots=True)
class _Checked:
    new: list[NewAccount] = field(default_factory=list)
    scopes: list[list[ScopeSelection]] = field(default_factory=list)
    errors: list[Detail] = field(default_factory=list)
    valid_rows: int = 0


class ImportService:
    def __init__(self, accounts: Accounts, cipher: Cipher, clock: Clock) -> None:
        self._accounts = accounts
        self._cipher = cipher
        self._clock = clock

    async def upload(
        self, db: AsyncSession, actor: Principal, file_name: str, content: bytes
    ) -> UserImportItem:
        rows = await asyncio.to_thread(parse, file_name, content)
        async with unit_of_work(db):
            checked = await self._check(db, rows)
            import_id = uuid4()
            sealed = None
            if not checked.errors:
                payload = [{"number": row.number, "cells": row.cells} for row in rows]
                sealed = self._cipher.encrypt_json(
                    payload, table=_TABLE, column=_COLUMN, record_id=import_id
                )
            item = UserImport(
                id=import_id,
                created_by=actor.user_id,
                status="READY" if sealed else "INVALID",
                file_name=_safe_name(file_name),
                total_rows=len(rows),
                valid_rows=checked.valid_rows,
                errors=[detail.to_json() for detail in checked.errors],
                rows_encrypted=sealed,
                expires_at=self._clock.now() + IMPORT_TTL,
            )
            repository.add_import(db, item)
            return self._view(item)

    async def get(self, db: AsyncSession, import_id: UUID) -> UserImportItem:
        item = await repository.get_import(db, import_id)
        if item is None:
            raise AppError(ErrorCode.COMMON_404)
        return self._view(item)

    async def commit(self, db: AsyncSession, actor: Principal, import_id: UUID) -> UserImportItem:
        async with unit_of_work(db):
            item = await repository.get_import(db, import_id, for_update=True)
            if item is None:
                raise AppError(ErrorCode.COMMON_404)
            if item.status == "COMMITTED":
                return self._view(item)
            now = self._clock.now()
            if item.status != "READY" or item.expires_at <= now or item.rows_encrypted is None:
                raise AppError(ErrorCode.ADM_005)
            payload = self._cipher.decrypt_json(
                item.rows_encrypted, table=_TABLE, column=_COLUMN, record_id=item.id
            )
            rows = [RawRow(row["number"], row["cells"]) for row in payload]
            # Dữ liệu có thể đã đổi từ lúc tải lên: email vừa được tạo, Tâm lý viên vừa bị khóa...
            checked = await self._check(db, rows, lock=True)
            if checked.errors:
                raise AppError(ErrorCode.ADM_005, checked.errors)
            await self._create(db, actor, item.id, checked)
            item.status = "COMMITTED"
            item.committed_at = now
            item.rows_encrypted = None
            await db.flush()
            return self._view(item)

    async def _create(
        self, db: AsyncSession, actor: Principal, import_id: UUID, checked: _Checked
    ) -> None:
        created = await self._accounts.create(db, checked.new)
        for account, scopes in zip(created, checked.scopes, strict=True):
            if scopes:
                await replace_scopes(db, account.id, scopes, field="managerScopeCodes")
            record(
                db,
                AuditAction.USER_CREATED,
                actor_id=actor.user_id,
                metadata={
                    "targetUserId": str(account.id),
                    "role": account.role,
                    "importId": str(import_id),
                },
            )
        await self._accounts.issue_invitations(db, created, actor_id=actor.user_id)
        record(
            db,
            AuditAction.USER_IMPORT_COMMITTED,
            actor_id=actor.user_id,
            metadata={"importId": str(import_id), "count": len(created)},
        )

    async def _check(
        self, db: AsyncSession, rows: Sequence[RawRow], *, lock: bool = False
    ) -> _Checked:
        reference = await self._load_reference(db, rows, lock=lock)
        repeated = {
            email
            for email, count in Counter(row.cells["email"].lower() for row in rows).items()
            if email and count > 1
        }
        result = _Checked()
        for row in rows:
            checker = _RowChecker(row, reference, repeated)
            account, scopes = checker.run()
            result.errors += checker.errors
            if account is not None:
                result.valid_rows += 1
                result.new.append(account)
                result.scopes.append(scopes)
        return result

    async def _load_reference(
        self, db: AsyncSession, rows: Sequence[RawRow], *, lock: bool
    ) -> _Reference:
        emails: set[str] = set()
        codes: set[str] = set()
        for row in rows:
            cells = row.cells
            for name in ("email", "primary_psychologist_email", "backup_psychologist_email"):
                emails.add(cells[name].lower())
            codes.add(cells["department_code"].upper())
            codes.update(_split_codes(cells["manager_scope_codes"]))
        accounts = await self._accounts.find_by_emails(db, emails)
        departments, groups = await units_by_code(db, codes)
        if lock:
            # Khóa người và phòng ban được dùng tới, rồi đọc lại để chắc chúng chưa đổi.
            psychologists = {a.id for a in accounts.values() if a.role is Role.PSYCHOLOGIST}
            locked = await self._accounts.find_many(db, psychologists, lock="share")
            accounts |= {account.email: account for account in locked.values()}
            by_id = await departments_by_id(
                db, {unit.id for unit in departments.values()}, share_lock=True
            )
            departments = {unit.code: unit for unit in by_id.values()}
        return _Reference(accounts, departments, groups)

    def _view(self, item: UserImport) -> UserImportItem:
        status = item.status
        if status == "READY" and item.expires_at <= self._clock.now():
            status = "EXPIRED"
        return UserImportItem(
            id=item.id,
            status=status,
            file_name=item.file_name,
            total_rows=item.total_rows,
            valid_rows=item.valid_rows,
            errors=item.errors,
            expires_at=item.expires_at,
            committed_at=item.committed_at,
        )


class _RowChecker:
    """Kiểm tra một dòng và gom mọi lỗi, để người dùng sửa hết trong một lần."""

    def __init__(self, row: RawRow, reference: _Reference, repeated: set[str]) -> None:
        self._row = row
        self._cells = row.cells
        self._reference = reference
        self._repeated = repeated
        self.errors: list[Detail] = []

    def run(self) -> tuple[NewAccount | None, list[ScopeSelection]]:
        values = {name: self._parse(name) for name in _ADAPTERS}
        self._check_email(values["email"])
        role = self._role()
        department_id = self._department(role)
        primary_id, backup_id = self._psychologists(role)
        scopes = self._scopes(role)
        if self.errors or role is None:
            return None, []
        return (
            NewAccount(
                full_name=values["full_name"],
                email=values["email"],
                role=role,
                phone_number=values["phone_number"],
                personal_email=values["personal_email"],
                department_id=department_id,
                primary_psychologist_id=primary_id,
                backup_psychologist_id=backup_id,
            ),
            scopes,
        )

    def _fail(self, name: str, message: str, code: str) -> None:
        self.errors.append(Detail(message, field=name, row=self._row.number, code=code))

    def _parse(self, name: str) -> Any:
        try:
            return _ADAPTERS[name].validate_python(self._cells[name])
        except ValidationError as exc:
            detail = detail_from_pydantic(exc.errors()[0])
            self._fail(_camel(name), detail.message, detail.code or "INVALID")
            return None

    def _check_email(self, email: str | None) -> None:
        if email is None:
            return
        if email in self._repeated:
            self._fail("email", "Email này xuất hiện nhiều lần trong tệp.", "DUPLICATE_IN_FILE")
        existing = self._reference.accounts.get(email)
        if existing is not None:
            if existing.status is UserStatus.DEACTIVATED:
                message = "Email này thuộc một tài khoản đang khóa. Hãy mở lại tài khoản đó."
                self._fail("email", message, "REACTIVATE_INSTEAD")
            else:
                self._fail("email", "Email này đã có tài khoản.", "EMAIL_TAKEN")

    def _role(self) -> Role | None:
        try:
            return Role(self._cells["role"].upper())
        except ValueError:
            message = "Mỗi dòng cần đúng một vai trò: EMPLOYEE, PSYCHOLOGIST, ADMIN hoặc MANAGER."
            self._fail("role", message, "INVALID_ROLE")
            return None

    def _department(self, role: Role | None) -> UUID | None:
        code = self._cells["department_code"].upper()
        if not code:
            if role is Role.EMPLOYEE:
                self._fail("departmentCode", "Nhân viên cần có phòng ban.", "MISSING")
            return None
        unit = self._reference.departments.get(code)
        if unit is None or not unit.is_active:
            message = "Phòng ban không tồn tại hoặc đã ngừng hoạt động."
            self._fail("departmentCode", message, "NOT_ACTIVE")
            return None
        return unit.id

    def _psychologists(self, role: Role | None) -> tuple[UUID | None, UUID | None]:
        found: list[UUID | None] = []
        emails = []
        for name in ("primary_psychologist_email", "backup_psychologist_email"):
            email = self._cells[name].lower()
            emails.append(email)
            found.append(None)
            if not email:
                if role is Role.EMPLOYEE:
                    message = "Nhân viên cần có Tâm lý viên chính và dự phòng."
                    self._fail(_camel(name), message, "MISSING")
                continue
            if role not in {None, Role.EMPLOYEE}:
                message = "Chỉ nhân viên mới có Tâm lý viên phụ trách."
                self._fail(_camel(name), message, "NOT_USED")
                continue
            account = self._reference.accounts.get(email)
            if account is None or not is_active_psychologist(account):
                message = "Email này phải thuộc một Tâm lý viên đang hoạt động."
                self._fail(_camel(name), message, "NOT_ACTIVE")
                continue
            found[-1] = account.id
        if emails[0] and emails[0] == emails[1]:
            message = "Tâm lý viên dự phòng phải khác Tâm lý viên chính."
            self._fail("backupPsychologistEmail", message, "SAME_PERSON")
        return found[0], found[1]

    def _scopes(self, role: Role | None) -> list[ScopeSelection]:
        codes = _split_codes(self._cells["manager_scope_codes"])
        name = "managerScopeCodes"
        if role is not Role.MANAGER:
            if codes and role is not None:
                self._fail(name, "Chỉ Quản lý mới có phạm vi xem.", "NOT_USED")
            return []
        selections = []
        for code in codes:
            selection = self._scope(code)
            if selection is None:
                message = "Có mã phòng ban hoặc Khối không tồn tại hoặc đã ngừng hoạt động."
                self._fail(name, message, "NOT_ACTIVE")
                return []
            selections.append(selection)
        if problem := check_selection(selections):
            self._fail(name, problem, "INVALID_SCOPE")
        return selections

    def _scope(self, code: str) -> ScopeSelection | None:
        if code == COMPANY_CODE:
            return ScopeSelection(ScopeType.COMPANY, None)
        for units, kind in (
            (self._reference.departments, ScopeType.DEPARTMENT),
            (self._reference.groups, ScopeType.GROUP),
        ):
            unit = units.get(code)
            if unit is not None and unit.is_active:
                return ScopeSelection(kind, unit.id)
        return None


def _split_codes(text: str) -> list[str]:
    return [code.strip().upper() for code in text.split(";") if code.strip()]


def _camel(name: str) -> str:
    head, *rest = name.split("_")
    return head + "".join(part.capitalize() for part in rest)


def _safe_name(file_name: str) -> str:
    """Tên tệp chỉ để hiển thị: bỏ đường dẫn và ký tự điều khiển."""
    base = file_name.replace("\\", "/").rsplit("/", 1)[-1]
    return "".join(ch for ch in base if ch.isprintable())[-255:]


async def expire_imports(db: AsyncSession, now: datetime) -> int:
    """Xóa nội dung các lượt import đã quá hạn."""
    async with unit_of_work(db):
        return await repository.expire_imports(db, now)
