"""Vòng đời ca SOS: mở, chốt sau khi AI xác nhận, leo thang theo giờ làm việc, tiếp nhận, kết luận.

Mọi chuyển trạng thái chạy trong một transaction có khóa dòng, và email SOS, thông báo, nhật ký đi
cùng transaction đó (docs/08 mục 4.2 và 5.2). Không hàm nào ở đây ghi nội dung chat vào log.
"""

import asyncio
from collections.abc import Collection, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Role
from app.core.clock import Clock
from app.core.db import SessionFactory, unit_of_work
from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger
from app.core.pagination import Page, PageQuery
from app.modules.ai.public import (
    AiError,
    AnonymizedMessage,
    LLMProvider,
    RiskClassification,
    RiskLevel,
)
from app.modules.analytics.public import Analytics, StatEventType
from app.modules.audit.public import AuditAction, record
from app.modules.cases.clinical import open_or_find_case
from app.modules.configuration.public import (
    WorkingHours,
    sos_escalation_step_minutes,
    working_hours,
    working_minutes_between,
)
from app.modules.identity.public import Account, AccountFilter, Accounts, UserStatus
from app.modules.notifications.public import (
    URGENT,
    EmailQueue,
    EmailTemplate,
    NotificationPriority,
    add_notification,
    delete_unread,
)
from app.modules.organization.public import group_ids_of
from app.modules.safety import repository
from app.modules.safety.models import SosEscalation
from app.modules.safety.schemas import (
    AdminSosEscalation,
    PsychologistName,
    SosChatMessage,
    SosContact,
    SosDetail,
    SosListStatus,
    SosOpenAnswerOut,
    SosOutcome,
    SosQuery,
    SosState,
    SosSummary,
)
from app.modules.safety.subject import SosContent, SosRef, SosSource, SubjectRegistry

log = get_logger(__name__)

# Quá ngần này mà AI chưa trả kết quả thì chốt theo hướng an toàn (docs/08 mục 4.2).
AI_CONFIRM_DEADLINE = timedelta(seconds=30)
# Thời gian tối đa cho bước phân loại; quá thì chốt theo hướng an toàn (docs/08 mục 5.2).
CLASSIFY_DEADLINE = 10.0
_PENDING = "PENDING_AI_CONFIRM"
_SENT = "SENT_PRIMARY"
_BACKUP = "PRIMARY_ESCALATED"
_ADMIN = "ADMIN_NOTIFIED"
_ACCEPTED = "ACCEPTED"
_DONE = "ACKNOWLEDGED"
_UNKNOWN_NAME = "Nhân viên đã rời công ty"


class Resolution(StrEnum):
    DISMISSED = "DISMISSED"
    ESCALATED = "ESCALATED"


@dataclass(frozen=True, slots=True)
class OpenedSos:
    escalation_id: UUID
    # False: nguồn này đã có một ca chưa kết luận, không mở ca thứ hai (D41).
    created: bool


@dataclass(frozen=True, slots=True)
class CaseSos:
    """Một ca SOS nhìn từ hồ sơ."""

    id: UUID
    case_id: UUID
    # Phiên chat hoặc bài đánh giá làm phát sinh ca.
    subject_id: UUID | None
    state: SosState
    outcome: SosOutcome | None
    sent_at: datetime

    @property
    def is_open(self) -> bool:
        return self.state is not SosState.ACKNOWLEDGED


@dataclass(frozen=True, slots=True)
class TickResult:
    resolved: int = 0
    advanced: int = 0
    # Ca lỗi được bỏ qua để không chặn các ca khác; lượt sau thử lại.
    failed: int = 0


class SosNotRoutable(Exception):
    """Nhân viên chưa có Tâm lý viên chính hoặc dự phòng nên không có ai để nhận ca."""


def _source(row: SosEscalation) -> SosSource:
    return SosSource.ASSESSMENT if row.assessment_id is not None else SosSource.CHAT


def _ref(row: SosEscalation) -> SosRef:
    return SosRef(
        escalation_id=row.id,
        subject_id=row.assessment_id if row.assessment_id is not None else row.session_id,
        employee_id=row.employee_id,
        case_id=row.case_id,
    )


def _unavailable(person: Account | None) -> bool:
    """Người vắng, đã khóa hoặc không còn thì ca bỏ qua cấp của họ."""
    return person is None or person.is_absent or person.status is not UserStatus.ACTIVE


class SosService:
    def __init__(
        self,
        *,
        accounts: Accounts,
        emails: EmailQueue,
        analytics: Analytics,
        subjects: SubjectRegistry,
        clock: Clock,
        public_base_url: str,
    ) -> None:
        self._accounts = accounts
        self._emails = emails
        self._analytics = analytics
        self._subjects = subjects
        self._clock = clock
        self._login_url = f"{public_base_url}/login"

    # ---- mở và chốt ----

    async def open(
        self,
        db: AsyncSession,
        *,
        source: SosSource,
        subject_id: UUID,
        employee_id: UUID,
    ) -> OpenedSos:
        """Mở ca chờ AI xác nhận. Gọi lại khi nguồn đã có ca chưa kết luận thì trả ca đó."""
        async with unit_of_work(db):
            existing = await repository.open_for_subject(
                db,
                session_id=subject_id if source is SosSource.CHAT else None,
                assessment_id=subject_id if source is SosSource.ASSESSMENT else None,
            )
            if existing is not None:
                return OpenedSos(existing.id, False)
            employee = await self._accounts.find(db, employee_id)
            if (
                employee is None
                or employee.primary_psychologist_id is None
                or employee.backup_psychologist_id is None
            ):
                raise SosNotRoutable
            row = SosEscalation(
                id=uuid4(),
                session_id=subject_id if source is SosSource.CHAT else None,
                assessment_id=subject_id if source is SosSource.ASSESSMENT else None,
                employee_id=employee_id,
                primary_psychologist_id=employee.primary_psychologist_id,
                backup_psychologist_id=employee.backup_psychologist_id,
                state=_PENDING,
                keyword_matched_at=self._clock.now(),
            )
            db.add(row)
            await db.flush()
            return OpenedSos(row.id, True)

    async def confirm(
        self,
        factory: SessionFactory,
        ai: LLMProvider,
        escalation_id: UUID,
        history: Sequence[AnonymizedMessage],
    ) -> Resolution:
        """Nhờ AI phân loại (tối đa 10 giây) rồi chốt ca. Lỗi, quá hạn, bị chặn đều gửi đi."""
        verdict: RiskClassification | None = None
        try:
            async with asyncio.timeout(CLASSIFY_DEADLINE):
                verdict = await ai.classify_risk(history)
        except (AiError, TimeoutError) as exc:
            log.warning("sos_classify_failed", extra={"error_type": type(exc).__name__})
        async with factory() as db:
            return await self.resolve(db, escalation_id, verdict)

    async def resolve(
        self, db: AsyncSession, escalation_id: UUID, verdict: RiskClassification | None
    ) -> Resolution:
        """Chốt kết quả AI. `None` là lỗi, quá hạn hoặc bị chặn. Gọi lại thì trả kết quả đã chốt."""
        async with unit_of_work(db):
            row = await repository.get_escalation(db, escalation_id)
            if row is None:
                return Resolution.DISMISSED
            if row.state != _PENDING:
                return Resolution.ESCALATED
            return await self._resolve_locked(db, row, verdict)

    async def _resolve_locked(
        self, db: AsyncSession, row: SosEscalation, verdict: RiskClassification | None
    ) -> Resolution:
        subject = self._subjects.get(_source(row))
        if verdict is not None and verdict.level is RiskLevel.LOW_RISK:
            # Báo động giả: xóa hẳn bản ghi, chỉ tăng bộ đếm ẩn danh (D43). Không audit.
            if subject is not None:
                await subject.mark_dismissed(db, _ref(row))
            await repository.delete_escalation(db, row)
            self._analytics.record_dismissed(db)
            return Resolution.DISMISSED
        if row.employee_id is None:
            # Tài khoản nhân viên đã bị xóa: không mở được hồ sơ, không còn ai để hỗ trợ.
            # Xóa ca thay vì để nó làm hỏng mọi lượt quét sau.
            log.error("sos_orphaned_removed", extra={"escalation_id": str(row.id)})
            await repository.delete_escalation(db, row)
            return Resolution.DISMISSED
        now = self._clock.now()
        hours = await working_hours(db)
        step = await sos_escalation_step_minutes(db)
        people = await self._people(db, row)
        row.case_id = await open_or_find_case(
            db,
            employee_id=row.employee_id,
            psychologist_id=row.primary_psychologist_id,
            year=now.astimezone(ZoneInfo(hours.timezone)).year,
        )
        row.ai_risk_level = "TIMEOUT_FALLBACK" if verdict is None else verdict.level.value
        row.ai_confirmed_at = now
        if subject is not None:
            await subject.mark_escalated(db, _ref(row))
        record(
            db,
            AuditAction.SOS_ESCALATED,
            actor_id=None,
            case_id=row.case_id,
            metadata={"aiRiskLevel": row.ai_risk_level},
        )
        row.state, row.sent_at, row.level_started_at = _SENT, now, now
        await self._alert_psychologist(db, row, people[row.primary_psychologist_id])
        await self._settle(db, row, people, hours, step, now)
        return Resolution.ESCALATED

    # ---- đồng hồ ----

    async def tick(self, db: AsyncSession) -> TickResult:
        """Chạy mỗi phút: chốt ca chờ AI quá hạn và leo thang ca quá giờ. Chạy bù vẫn đúng."""
        now = self._clock.now()
        async with unit_of_work(db):
            stale = await repository.stale_pending_ids(db, now - AI_CONFIRM_DEADLINE)
            running = await repository.clock_running_ids(db)
        resolved = advanced = failed = 0
        for escalation_id in stale:
            try:
                resolved += await self._tick_pending(db, escalation_id)
            except Exception as exc:
                failed += 1
                _log_tick_failure(escalation_id, exc)
        for escalation_id in running:
            try:
                advanced += await self._tick_running(db, escalation_id, now)
            except Exception as exc:
                failed += 1
                _log_tick_failure(escalation_id, exc)
        return TickResult(resolved, advanced, failed)

    async def _tick_pending(self, db: AsyncSession, escalation_id: UUID) -> int:
        async with unit_of_work(db):
            row = await repository.get_escalation(db, escalation_id, skip_locked=True)
            if row is None or row.state != _PENDING:
                return 0
            await self._resolve_locked(db, row, None)
            return 1

    async def _tick_running(self, db: AsyncSession, escalation_id: UUID, now: datetime) -> int:
        async with unit_of_work(db):
            row = await repository.get_escalation(db, escalation_id, skip_locked=True)
            if row is None or row.state not in (_SENT, _BACKUP):
                return 0
            before = row.state
            hours = await working_hours(db)
            step = await sos_escalation_step_minutes(db)
            await self._settle(db, row, await self._people(db, row), hours, step, now)
            return int(row.state != before)

    async def _settle(
        self,
        db: AsyncSession,
        row: SosEscalation,
        people: dict[UUID, Account],
        hours: WorkingHours,
        step: int,
        now: datetime,
    ) -> None:
        """Đưa ca lên cấp đúng với thời điểm `now`; người vắng bị bỏ qua (D44)."""
        primary = people.get(row.primary_psychologist_id)
        backup = people.get(row.backup_psychologist_id)
        while True:
            overdue = (
                row.level_started_at is not None
                and working_minutes_between(hours, row.level_started_at, now) >= step
            )
            if row.state == _SENT and (_unavailable(primary) or overdue):
                row.state, row.escalated_at, row.level_started_at = _BACKUP, now, now
                record(db, AuditAction.SOS_ESCALATED_TO_BACKUP, actor_id=None, case_id=row.case_id)
                if not _unavailable(backup):
                    await self._alert_psychologist(db, row, backup)
            elif row.state == _BACKUP and (_unavailable(backup) or overdue):
                row.state, row.admin_notified_at = _ADMIN, now
                record(db, AuditAction.SOS_ADMIN_NOTIFIED, actor_id=None, case_id=row.case_id)
                await self._alert_admins(db)
            else:
                return

    async def _people(self, db: AsyncSession, row: SosEscalation) -> dict[UUID, Account]:
        wanted = {row.primary_psychologist_id, row.backup_psychologist_id}
        return await self._accounts.find_many(db, wanted)

    async def _alert_psychologist(
        self, db: AsyncSession, row: SosEscalation, person: Account | None
    ) -> None:
        if _unavailable(person) or person is None:
            return
        route = _route(row.id)
        notification_id = add_notification(
            db,
            recipient_id=person.id,
            neutral_title="Có thông báo khẩn cần bạn xem",
            target_route=route,
            priority=NotificationPriority.HIGH_SOS,
        )
        await db.flush()  # email_outbox tham chiếu thông báo; hai model không có relationship
        # Chỉ liên kết đăng nhập: không tên nhân viên, không nội dung (thư công ty bị xem được).
        self._emails.enqueue(
            db,
            recipient_user_id=person.id,
            to=person.email,
            template=EmailTemplate.SOS_ALERT,
            values={"fullName": person.full_name, "loginUrl": self._login_url},
            priority=URGENT,
            notification_id=notification_id,
        )

    async def _alert_admins(self, db: AsyncSession) -> None:
        page = await self._accounts.search(
            db,
            AccountFilter(sort="fullName", role=Role.ADMIN, status=UserStatus.ACTIVE),
            _ALL_ADMINS,
        )
        if not page.items:
            # Quản trị cuối cùng được bảo vệ nên không nên xảy ra; nếu có, vận hành phải biết.
            log.error("sos_no_admin_to_notify")
        for admin in page.items:
            notification_id = add_notification(
                db,
                recipient_id=admin.id,
                neutral_title="Có việc khẩn đang chờ người xử lý",
                target_route="/admin/sos-monitor",
                priority=NotificationPriority.ADMIN_NO_CONTENT,
            )
            await db.flush()
            self._emails.enqueue(
                db,
                recipient_user_id=admin.id,
                to=admin.email,
                template=EmailTemplate.SOS_ESCALATED_NOTICE,
                values={"fullName": admin.full_name, "loginUrl": self._login_url},
                priority=URGENT,
                notification_id=notification_id,
            )

    # ---- Tâm lý viên ----

    async def list_for(
        self, db: AsyncSession, psychologist_id: UUID, query: SosQuery
    ) -> Page[SosSummary]:
        page = await repository.list_visible(
            db, psychologist_id, query, acknowledged=query.status is SosListStatus.ACKNOWLEDGED
        )
        names = await self._employee_names(db, page.items)
        return Page([_summary(row, psychologist_id, names) for row in page.items], page.total)

    async def detail(
        self, db: AsyncSession, psychologist_id: UUID, escalation_id: UUID
    ) -> SosDetail:
        """Chỉ xem: không đổi gì, đồng hồ vẫn chạy."""
        row = await self._visible(db, psychologist_id, escalation_id, lock=False)
        return await self._detail(db, row, psychologist_id)

    async def accept(
        self, db: AsyncSession, psychologist_id: UUID, escalation_id: UUID
    ) -> SosDetail:
        async with unit_of_work(db):
            row = await self._visible(db, psychologist_id, escalation_id)
            if row.state == _ACCEPTED and row.accepted_by_id != psychologist_id:
                raise AppError(ErrorCode.SOS_001)
            if row.state not in (_ACCEPTED, _DONE):
                await self._mark_accepted(db, row, psychologist_id)
            return await self._detail(db, row, psychologist_id)

    async def conclude(
        self,
        db: AsyncSession,
        psychologist_id: UUID,
        escalation_id: UUID,
        outcome: SosOutcome,
    ) -> SosDetail:
        """Kết luận bao hàm tiếp nhận. Kết luận khác sau khi đã kết luận là `ERR-SOS-002`."""
        async with unit_of_work(db):
            row = await self._visible(db, psychologist_id, escalation_id)
            if row.state == _DONE:
                if row.review_outcome != outcome.value:
                    raise AppError(ErrorCode.SOS_002)
                return await self._detail(db, row, psychologist_id)
            if row.state == _ACCEPTED and row.accepted_by_id != psychologist_id:
                raise AppError(ErrorCode.SOS_001)
            if row.state != _ACCEPTED:
                await self._mark_accepted(db, row, psychologist_id)
            now = self._clock.now()
            row.state, row.review_outcome = _DONE, outcome.value
            row.acknowledged_at, row.acknowledged_by_id = now, psychologist_id
            record(
                db,
                AuditAction.SOS_ACKNOWLEDGED,
                actor_id=psychologist_id,
                case_id=row.case_id,
                metadata={"outcome": outcome.value},
            )
            await self._record_outcome(db, row, outcome)
            return await self._detail(db, row, psychologist_id)

    async def _mark_accepted(
        self, db: AsyncSession, row: SosEscalation, psychologist_id: UUID
    ) -> None:
        row.state, row.accepted_by_id = _ACCEPTED, psychologist_id
        row.accepted_at = self._clock.now()
        record(db, AuditAction.SOS_ACCEPTED, actor_id=psychologist_id, case_id=row.case_id)
        # Đã có người nhận thì email khẩn đang chờ gửi không còn cần nữa.
        await self._emails.cancel_for_target(db, _route(row.id))

    async def _record_outcome(
        self, db: AsyncSession, row: SosEscalation, outcome: SosOutcome
    ) -> None:
        if row.employee_id is None or row.case_id is None:
            return
        employee = await self._accounts.find(db, row.employee_id)
        if employee is None:
            return
        group_id = None
        if employee.department_id is not None:
            groups = await group_ids_of(db, [employee.department_id])
            group_id = groups.get(employee.department_id)
        self._analytics.record_event(
            db,
            StatEventType.SOS_CONFIRMED
            if outcome is SosOutcome.CONFIRMED_RISK
            else StatEventType.SOS_FALSE_POSITIVE,
            employee_hash=self._analytics.hasher.employee(employee.id),
            case_hash=self._analytics.hasher.case(row.case_id),
            department_id=employee.department_id,
            group_id=group_id,
        )

    async def _visible(
        self, db: AsyncSession, psychologist_id: UUID, escalation_id: UUID, *, lock: bool = True
    ) -> SosEscalation:
        row = await repository.get_escalation(db, escalation_id, lock=lock)
        # Không tồn tại và không được phép trả cùng một lỗi.
        if row is None or not _is_visible(row, psychologist_id):
            raise AppError(ErrorCode.COMMON_403)
        return row

    async def _detail(self, db: AsyncSession, row: SosEscalation, viewer_id: UUID) -> SosDetail:
        employee = (
            await self._accounts.find(db, row.employee_id) if row.employee_id is not None else None
        )
        names = {employee.id: employee.full_name} if employee else {}
        subject = self._subjects.get(_source(row))
        content = (
            await subject.content_for_psychologist(db, _ref(row))
            if subject is not None
            else SosContent([], [], None)
        )
        return SosDetail(
            **_summary(row, viewer_id, names).model_dump(),
            contact=SosContact(
                email=employee.email if employee else "",
                phone_number=employee.phone_number if employee else None,
                personal_email=employee.personal_email if employee else None,
            ),
            case_id=row.case_id,
            messages=[
                SosChatMessage(
                    id=m.id,
                    sender=m.sender,
                    content=m.content,
                    triggered_sos=m.triggered_sos,
                    created_at=m.created_at,
                )
                for m in content.messages
            ],
            question_set=content.question_set,
            open_answers=[
                SosOpenAnswerOut(
                    position=a.position, answer=a.answer, triggered_sos=a.triggered_sos
                )
                for a in content.open_answers
            ],
            ai_signal_summary=content.ai_signal_summary,
        )

    async def _employee_names(
        self, db: AsyncSession, rows: Collection[SosEscalation]
    ) -> dict[UUID, str]:
        ids = {row.employee_id for row in rows if row.employee_id is not None}
        return dict(await self._accounts.names(db, ids)) if ids else {}

    # ---- Quản trị ----

    async def list_admin(self, db: AsyncSession, query: PageQuery) -> Page[AdminSosEscalation]:
        """Chỉ trạng thái, thời gian chờ và tên hai Tâm lý viên: không id, không nội dung."""
        page = await repository.list_admin_notified(db, query)
        hours = await working_hours(db)
        now = self._clock.now()
        ids = {
            i
            for row in page.items
            for i in (row.primary_psychologist_id, row.backup_psychologist_id)
        }
        names = dict(await self._accounts.names(db, ids)) if ids else {}
        items = [
            AdminSosEscalation(
                state="ADMIN_NOTIFIED",
                waiting_working_minutes=working_minutes_between(
                    hours, row.sent_at or row.keyword_matched_at, now
                ),
                notified_at=row.admin_notified_at or now,
                primary_psychologist=PsychologistName(
                    full_name=names.get(row.primary_psychologist_id, "")
                ),
                backup_psychologist=PsychologistName(
                    full_name=names.get(row.backup_psychologist_id, "")
                ),
            )
            for row in page.items
        ]
        return Page(items, page.total)

    # ---- phần dành cho module khác ----

    async def of_cases(self, db: AsyncSession, case_ids: Collection[UUID]) -> list[CaseSos]:
        """Ca đã gửi trong các hồ sơ. Người gọi đã kiểm quyền trên hồ sơ."""
        return [
            CaseSos(
                id=row.id,
                case_id=row.case_id,
                subject_id=row.session_id or row.assessment_id,
                state=SosState(row.state),
                outcome=SosOutcome(row.review_outcome) if row.review_outcome else None,
                sent_at=row.sent_at,
            )
            for row in await repository.sent_of_cases(db, case_ids)
            if row.case_id is not None and row.sent_at is not None
        ]

    async def has_unfinished_for(self, db: AsyncSession, psychologist_id: UUID) -> bool:
        """Tâm lý viên còn ca chưa kết luận thì không được khóa tài khoản (D45)."""
        return await repository.has_unfinished_for(db, psychologist_id)

    async def has_unfinished_of_employee(self, db: AsyncSession, employee_id: UUID) -> bool:
        """Còn ca chưa kết luận thì chưa được xóa nội dung: Tâm lý viên còn cần đọc nó."""
        return bool(await repository.of_employees_unfinished(db, [employee_id]))

    async def retain_for_legal(
        self,
        db: AsyncSession,
        employee_id: UUID | None,
        case_ids: Collection[UUID],
        months: int,
    ) -> bool:
        """Biên bản ca (không có nội dung) được giữ thêm `months` tháng (D25). True khi có ca."""
        return await repository.retain(db, employee_id, case_ids, self._clock.now(), months)

    async def employees_with_records(
        self, db: AsyncSession, employee_ids: Collection[UUID]
    ) -> set[UUID]:
        return await repository.employees_with_records(db, employee_ids)

    async def delete_expired_records(self, db: AsyncSession) -> int:
        return await repository.delete_expired_records(db, self._clock.now())

    async def reroute(self, db: AsyncSession, employee_ids: Collection[UUID]) -> int:
        """Sau khi gán lại Tâm lý viên cho nhân viên (cùng transaction): ca chưa kết luận đi theo
        người mới, đồng hồ tính lại, người đang ở cấp hiện tại nhận cảnh báo mới, người cũ mất
        quyền (D45)."""
        if not employee_ids:
            return 0
        rows = await repository.of_employees_unfinished(db, employee_ids)
        employees = await self._accounts.find_many(db, employee_ids)
        now = self._clock.now()
        hours = await working_hours(db)
        step = await sos_escalation_step_minutes(db)
        rerouted = 0
        for row in rows:
            employee = employees.get(row.employee_id) if row.employee_id else None
            if employee is None:
                continue
            primary, backup = employee.primary_psychologist_id, employee.backup_psychologist_id
            if primary is None or backup is None:
                continue
            if (primary, backup) == (row.primary_psychologist_id, row.backup_psychologist_id):
                continue
            row.primary_psychologist_id, row.backup_psychologist_id = primary, backup
            if row.state == _PENDING:
                continue  # chốt xong sẽ gửi thẳng cho người mới
            rerouted += 1
            record(
                db,
                AuditAction.SOS_REROUTED,
                actor_id=None,
                case_id=row.case_id,
                metadata={"level": row.state},
            )
            if row.state == _ACCEPTED and row.accepted_by_id not in (primary, backup):
                # Người đã tiếp nhận mất quyền: ca trở lại cấp đầu để người mới nhận.
                row.state, row.accepted_at, row.accepted_by_id = _SENT, None, None
                row.escalated_at = row.admin_notified_at = None
            row.level_started_at = now
            route = _route(row.id)
            await self._emails.cancel_for_target(db, route)
            await delete_unread(db, route)
            people = await self._people(db, row)
            if row.state in (_SENT, _ADMIN):
                await self._alert_psychologist(db, row, people.get(primary))
            elif row.state == _BACKUP:
                await self._alert_psychologist(db, row, people.get(backup))
            await self._settle(db, row, people, hours, step, now)
        return rerouted


_ALL_ADMINS = PageQuery(page=1, limit=100)


def _log_tick_failure(escalation_id: UUID, exc: Exception) -> None:
    # Chỉ id và loại lỗi: không nội dung, không tên.
    log.error(
        "sos_tick_failed",
        extra={"escalation_id": str(escalation_id), "error_type": type(exc).__name__},
    )


def _route(escalation_id: UUID) -> str:
    return f"/psychologist/sos-escalations/{escalation_id}"


def _is_visible(row: SosEscalation, psychologist_id: UUID) -> bool:
    if row.primary_psychologist_id == psychologist_id and row.sent_at is not None:
        return True
    return (
        row.backup_psychologist_id == psychologist_id
        and row.escalated_at is not None
        and (row.state != _DONE or row.acknowledged_by_id == psychologist_id)
    )


def _summary(row: SosEscalation, viewer_id: UUID, names: dict[UUID, str]) -> SosSummary:
    return SosSummary(
        id=row.id,
        state=SosState(row.state),
        source=_source(row).value,
        my_role="PRIMARY" if row.primary_psychologist_id == viewer_id else "BACKUP",
        employee_name=names.get(row.employee_id, _UNKNOWN_NAME)
        if row.employee_id
        else _UNKNOWN_NAME,
        ai_risk_level=row.ai_risk_level,
        review_outcome=SosOutcome(row.review_outcome) if row.review_outcome else None,
        sent_at=row.sent_at or row.keyword_matched_at,
        escalated_at=row.escalated_at,
        accepted_at=row.accepted_at,
        accepted_by_me=row.accepted_by_id == viewer_id,
        acknowledged_at=row.acknowledged_at,
    )
