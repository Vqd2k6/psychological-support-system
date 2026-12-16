"""Cổng Tâm lý viên: hồ sơ, bài gửi, đánh giá, lịch hẹn, kế hoạch.

Chỉ Tâm lý viên đang phụ trách hồ sơ được đọc và ghi. Không phải của mình và không tồn tại trả cùng
một 403. Hồ sơ đã lưu trữ, đóng băng hoặc xóa định danh thì chỉ đọc.
"""

from collections.abc import Collection
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import Role
from app.core.clock import Clock
from app.core.crypto import Cipher
from app.core.db import unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.core.pagination import Page
from app.modules.analytics.public import Analytics, StatEventType
from app.modules.assessment.public import AssessmentService
from app.modules.audit.public import AuditAction, case_events, record
from app.modules.care import models, repository, views
from app.modules.care.schemas import (
    Advice,
    Appointment,
    AppointmentRequest,
    AssessmentInvitation,
    CaseArchived,
    CaseContact,
    CaseDetail,
    CaseEmployee,
    CaseInfo,
    CasePlanBrief,
    CaseProgress,
    CaseQuery,
    CaseSummary,
    CaseTab,
    CaseTimelineEvent,
    Checkin,
    DashboardKpis,
    EmployeeProgress,
    Evaluation,
    EvaluationRequest,
    Plan,
    PlanRequest,
    PreviousCase,
    PrivateNotes,
    ProgressCase,
    ProgressSubmission,
    PsychologistDashboard,
    PsychologistSubmissionItem,
    SubmissionDetail,
    SubmissionKind,
    SubmissionQuery,
    SubmissionRead,
    SubmissionSos,
    SubmissionStatus,
    SubmissionSummary,
)
from app.modules.cases.clinical import (
    CaseStatus,
    PsychologyCase,
    cases_of_employee,
    cases_of_psychologist,
    get_case,
    open_or_find_case,
)
from app.modules.chat.public import ChatService
from app.modules.configuration.public import working_hours
from app.modules.identity.public import Account, Accounts, UserStatus
from app.modules.notifications.public import NotificationChannel, add_notification
from app.modules.organization.public import departments_by_id
from app.modules.safety.public import (
    CaseSos,
    SosChatMessage,
    SosOpenAnswerOut,
    SosQuery,
    SosService,
)

OPEN_STATUSES = (
    CaseStatus.PENDING_REVIEW,
    CaseStatus.REVIEWED,
    CaseStatus.SCHEDULED,
    CaseStatus.PLAN_ACTIVE,
)
READ_ONLY = frozenset({CaseStatus.ARCHIVED, CaseStatus.FROZEN_OFFBOARDED, CaseStatus.PURGED})
# Tab "Báo cáo & Phiên chat": mọi hồ sơ còn định danh mà mình phụ trách chính.
_WITH_SUBMISSIONS = (*OPEN_STATUSES, CaseStatus.ARCHIVED, CaseStatus.FROZEN_OFFBOARDED)
_TABS = {
    CaseTab.ACTIVE: OPEN_STATUSES,
    CaseTab.PLANS: (CaseStatus.PLAN_ACTIVE,),
    CaseTab.ARCHIVED: (CaseStatus.ARCHIVED,),
    CaseTab.FROZEN: (CaseStatus.FROZEN_OFFBOARDED,),
}
# Thư gom đầu ca dùng tiêu đề trung tính (docs/03 FR-NOTIF-02).
EMPLOYEE_NOTICE = "Bạn có thông báo mới về lịch hẹn hoặc tiến trình hỗ trợ"
EMPLOYEE_PROGRESS_ROUTE = "/employee/progress"
PSYCHOLOGIST_NOTICE = "Có cập nhật mới trong hồ sơ bạn phụ trách"
_SOS_LIMIT = SosQuery(limit=100)


@dataclass(frozen=True, slots=True)
class Shared:
    """Một phiên chat hoặc bài tự đánh giá đang nằm trong hồ sơ."""

    id: UUID
    case_id: UUID
    kind: SubmissionKind
    title: str | None
    submitted_at: datetime
    reviewed_at: datetime | None
    sos: CaseSos | None
    # False: nháp vào hồ sơ qua ca SOS, chưa nộp nên chưa có trắc nghiệm.
    complete: bool = True

    def summary(self) -> SubmissionSummary:
        sos = self.sos
        return SubmissionSummary(
            id=self.id,
            kind=self.kind,
            title=self.title,
            submitted_at=self.submitted_at,
            reviewed_at=self.reviewed_at,
            sos=SubmissionSos(escalation_id=sos.id, state=sos.state, outcome=sos.outcome)
            if sos
            else None,
        )


class CareService:
    def __init__(
        self,
        *,
        accounts: Accounts,
        chat: ChatService,
        assessment: AssessmentService,
        sos: SosService,
        analytics: Analytics,
        cipher: Cipher,
        clock: Clock,
    ) -> None:
        self._accounts = accounts
        self._chat = chat
        self._assessment = assessment
        self._sos = sos
        self._analytics = analytics
        self._cipher = cipher
        self._clock = clock

    # ---- đọc ----

    async def list_cases(
        self, db: AsyncSession, psychologist_id: UUID, query: CaseQuery
    ) -> Page[CaseSummary]:
        """Gộp và sắp xếp trong bộ nhớ: số hồ sơ của một người là vài trăm."""
        cases = await cases_of_psychologist(db, psychologist_id, _TABS[query.tab])
        employees = await self._employees_of(db, cases)
        if query.q:
            needle = query.q.casefold()
            cases = [c for c in cases if _matches(employees.get(c.employee_id), needle)]
        ids = [c.id for c in cases]
        shared = await self.shared_of(db, ids)
        open_sos = {s.case_id for s in await self._sos.of_cases(db, ids) if s.is_open}
        plans = await repository.plans_of(db, ids)
        checkins = await repository.checkin_stats(db, [p.id for p in plans.values()])

        def last_activity(case: PsychologyCase) -> datetime:
            return max([case.updated_at, *(s.submitted_at for s in shared.get(case.id, []))])

        def pending(case: PsychologyCase) -> int:
            return sum(s.reviewed_at is None for s in shared.get(case.id, []))

        if query.tab is CaseTab.PLANS:
            cases.sort(key=lambda c: (c.id not in plans, plans[c.id].review_date, c.case_code))
        else:
            cases.sort(key=lambda c: c.case_code)
            cases.sort(key=last_activity, reverse=True)
            if query.tab is CaseTab.ACTIVE:
                cases.sort(key=lambda c: (c.id not in open_sos, pending(c) == 0))

        start = (query.page - 1) * query.limit
        shown = cases[start : start + query.limit]
        departments = await self._department_names(db, employees.values())
        today = await self.today(db)
        items = []
        for case in shown:
            employee = employees.get(case.employee_id) if case.employee_id else None
            plan = plans.get(case.id)
            count, last = checkins.get(plan.id, (0, None)) if plan else (0, None)
            items.append(
                CaseSummary(
                    id=case.id,
                    case_code=case.case_code,
                    status=CaseStatus(case.status),
                    employee=CaseEmployee(
                        id=employee.id,
                        full_name=employee.full_name,
                        department_name=departments.get(employee.department_id),
                    )
                    if employee
                    else None,
                    pending_submissions=pending(case),
                    has_open_sos=case.id in open_sos,
                    plan=CasePlanBrief(
                        review_date=plan.review_date,
                        review_state=views.review_state(plan.review_date, today),
                        checkin_count=count,
                        last_checkin_at=last,
                    )
                    if plan
                    else None,
                    created_at=case.created_at,
                    last_activity_at=last_activity(case),
                )
            )
        return Page(items, len(cases))

    async def list_submissions(
        self, db: AsyncSession, psychologist_id: UUID, query: SubmissionQuery
    ) -> Page[PsychologistSubmissionItem]:
        """Bài gửi của mọi hồ sơ mình phụ trách chính (FR-PSY-01 tab 2), không có nội dung bài.

        Thứ tự: có SOS và chưa đọc, rồi chờ đọc, rồi đã đọc; trong mỗi nhóm mới nhất trước. Tâm lý
        viên dự phòng không phụ trách chính nên danh sách rỗng; ca được định tuyến xem ở mục Ca SOS.
        """
        owned = await cases_of_psychologist(db, psychologist_id, _WITH_SUBMISSIONS)
        cases = {c.id: c for c in owned}
        found = [s for items in (await self.shared_of(db, cases)).values() for s in items]
        if query.status is not None:
            read = query.status is SubmissionStatus.READ
            found = [s for s in found if (s.reviewed_at is not None) == read]

        def group(item: Shared) -> int:
            if item.reviewed_at is not None:
                return 2
            return 0 if item.sos is not None else 1

        found.sort(key=lambda s: (s.submitted_at, s.id), reverse=True)
        found.sort(key=group)
        start = (query.page - 1) * query.limit
        shown = found[start : start + query.limit]
        employees = await self._employees_of(db, [cases[s.case_id] for s in shown])
        departments = await self._department_names(db, employees.values())
        items = []
        for item in shown:
            case = cases[item.case_id]
            employee = employees.get(case.employee_id) if case.employee_id else None
            items.append(
                PsychologistSubmissionItem(
                    **item.summary().model_dump(),
                    case_id=case.id,
                    case_code=case.case_code,
                    employee=CaseEmployee(
                        id=employee.id,
                        full_name=employee.full_name,
                        department_name=departments.get(employee.department_id),
                    )
                    if employee
                    else None,
                )
            )
        return Page(items, len(found))

    async def detail(self, db: AsyncSession, psychologist_id: UUID, case_id: UUID) -> CaseDetail:
        case = await self._owned(db, psychologist_id, case_id)
        employee = await self._accounts.find(db, case.employee_id) if case.employee_id else None
        departments = await self._department_names(db, [employee] if employee else [])
        shared = (await self.shared_of(db, [case.id])).get(case.id, [])
        plan = await repository.plan_of(db, case.id)
        appointment = await repository.appointment_of(db, case.id)
        checkins = await repository.checkins_of(db, plan.id) if plan else []
        today = await self.today(db)
        events = await case_events(db, case.id)
        actors = await self._accounts.find_many(db, {e.actor_id for e in events if e.actor_id})
        others = (
            [
                c
                for c in await cases_of_employee(db, case.employee_id)
                if c.id != case.id and c.psychologist_id == psychologist_id
            ]
            if case.employee_id
            else []
        )
        return CaseDetail(
            case=CaseInfo(
                id=case.id,
                case_code=case.case_code,
                status=CaseStatus(case.status),
                read_only=case.status in READ_ONLY,
                reason_for_contact=self._open_case_text(case, "reason_for_contact_encrypted"),
                created_at=case.created_at,
                archived_at=case.archived_at,
                purge_scheduled_at=case.purge_scheduled_at,
            ),
            employee=CaseContact(
                id=employee.id,
                full_name=employee.full_name,
                department_name=departments.get(employee.department_id),
                status=employee.status,
                email=employee.email,
                phone_number=employee.phone_number,
                personal_email=employee.personal_email,
            )
            if employee
            else None,
            submissions=[s.summary() for s in shared],
            advice=[views.advice(self._cipher, a) for a in await repository.advice_of(db, case.id)],
            evaluations=[views.evaluation(e) for e in await repository.evaluations_of(db, case.id)],
            appointment=views.appointment(self._cipher, appointment) if appointment else None,
            plan=views.plan(self._cipher, plan, today) if plan else None,
            checkins=[views.checkin(self._cipher, c) for c in checkins],
            private_notes=self._open_case_text(case, "private_notes_encrypted"),
            timeline=[
                CaseTimelineEvent(
                    action=e.action, actor_role=_actor_role(e.actor_id, actors), at=e.at
                )
                for e in events
            ],
            previous_cases=[PreviousCase.model_validate(c) for c in others],
        )

    async def submission(
        self, db: AsyncSession, psychologist_id: UUID, case_id: UUID, submission_id: UUID
    ) -> SubmissionDetail:
        """Chỉ xem: không đánh dấu đã đọc, không đụng đồng hồ SOS."""
        await self._owned(db, psychologist_id, case_id)
        item = await self._submission(db, case_id, submission_id)
        base = item.summary().model_dump()
        if item.kind is SubmissionKind.CHAT:
            chat = await self._chat.shared_content(db, case_id, item.id)
            if chat is None:
                raise AppError(ErrorCode.COMMON_403)
            return SubmissionDetail(
                **base,
                messages=[
                    SosChatMessage(
                        id=m.id,
                        sender=m.sender,
                        content=m.content,
                        triggered_sos=m.triggered_sos,
                        created_at=m.created_at,
                    )
                    for m in chat.messages
                ],
                ai_signal_summary=chat.ai_signal_summary,
                question_set=None,
                open_answers=[],
                quiz_choices=None,
                not_ready_count=None,
            )
        assessment = await self._assessment.shared_content(db, case_id, item.id)
        if assessment is None:
            raise AppError(ErrorCode.COMMON_403)
        return SubmissionDetail(
            **base,
            messages=[],
            ai_signal_summary=None,
            question_set=assessment.question_set,
            open_answers=[
                SosOpenAnswerOut(
                    position=a.position, answer=a.answer, triggered_sos=a.triggered_sos
                )
                for a in assessment.open_answers
            ],
            quiz_choices=assessment.quiz_choices,
            not_ready_count=assessment.not_ready_count,
        )

    async def dashboard(self, db: AsyncSession, psychologist_id: UUID) -> PsychologistDashboard:
        cases = await cases_of_psychologist(db, psychologist_id, OPEN_STATUSES)
        ids = [c.id for c in cases]
        shared = await self.shared_of(db, ids)
        unread = [s for items in shared.values() for s in items if s.reviewed_at is None]
        plans = await repository.plans_of(
            db, [c.id for c in cases if c.status == CaseStatus.PLAN_ACTIVE]
        )
        today = await self.today(db)
        archived = await cases_of_psychologist(db, psychologist_id, [CaseStatus.ARCHIVED])
        sos = (await self._sos.list_for(db, psychologist_id, _SOS_LIMIT)).items
        return PsychologistDashboard(
            kpis=DashboardKpis(
                pending_submissions=len(unread),
                pending_sos=sum(s.sos is not None and s.sos.is_open for s in unread),
                active_plans=sum(c.status == CaseStatus.PLAN_ACTIVE for c in cases),
                plans_due=sum(p.review_date <= today for p in plans.values()),
                archived_cases=len(archived),
            ),
            sos_banner=[s for s in sos if s.my_role == "PRIMARY"],
            routed_sos=[s for s in sos if s.my_role == "BACKUP"],
        )

    # ---- ghi ----

    async def mark_read(
        self, db: AsyncSession, psychologist_id: UUID, case_id: UUID, submission_id: UUID
    ) -> SubmissionRead:
        async with unit_of_work(db):
            case = await self._owned(db, psychologist_id, case_id, lock=True)
            item = await self._submission(db, case.id, submission_id)
            reviewed_at = item.reviewed_at
            if reviewed_at is None:
                _require_writable(case)
                reader = self._chat if item.kind is SubmissionKind.CHAT else self._assessment
                reviewed_at = await reader.mark_reviewed(db, case.id, item.id)
                if reviewed_at is None:
                    raise AppError(ErrorCode.COMMON_403)
                self._advance(case, CaseStatus.REVIEWED)
                self._touch(case)
                record(
                    db,
                    AuditAction.SUBMISSION_READ,
                    actor_id=psychologist_id,
                    case_id=case.id,
                    metadata={"kind": item.kind.value},
                )
            return SubmissionRead(
                id=item.id, reviewed_at=reviewed_at, case_status=CaseStatus(case.status)
            )

    async def advise(
        self, db: AsyncSession, psychologist_id: UUID, case_id: UUID, content: str
    ) -> Advice:
        async with unit_of_work(db):
            case = await self._writable(db, psychologist_id, case_id)
            row = models.Advice(
                id=uuid4(),
                case_id=case.id,
                psychologist_id=psychologist_id,
                created_at=self._clock.now(),
            )
            row.content_encrypted = self._seal(content, views.ADVICE, "content_encrypted", row.id)
            db.add(row)
            record(db, AuditAction.ADVICE_SENT, actor_id=psychologist_id, case_id=case.id)
            self._notify_employee(db, case)
            self._touch(case)
            return views.advice(self._cipher, row)

    async def evaluate(
        self, db: AsyncSession, psychologist_id: UUID, case_id: UUID, body: EvaluationRequest
    ) -> Evaluation:
        async with unit_of_work(db):
            case = await self._writable(db, psychologist_id, case_id)
            row = models.Evaluation(
                id=uuid4(),
                case_id=case.id,
                psychologist_id=psychologist_id,
                issue_category_codes=[c.value for c in body.issue_category_codes],
                severity_level=body.severity_level.value,
                progress_status=body.progress_status.value,
                sources=[s.value for s in body.sources],
                evaluated_at=self._clock.now(),
            )
            db.add(row)
            record(db, AuditAction.EVALUATION_SAVED, actor_id=psychologist_id, case_id=case.id)
            await self._count(
                db,
                StatEventType.EVALUATION_SAVED,
                case,
                codes={
                    "severity_level": row.severity_level,
                    "progress_status": row.progress_status,
                    "issue_category_codes": row.issue_category_codes,
                },
            )
            self._touch(case)
            return views.evaluation(row)

    async def schedule(
        self, db: AsyncSession, psychologist_id: UUID, case_id: UUID, body: AppointmentRequest
    ) -> Appointment:
        async with unit_of_work(db):
            case = await self._writable(db, psychologist_id, case_id)
            now = self._clock.now()
            if body.scheduled_at <= now:
                detail = Detail(
                    "Thời điểm hẹn phải ở tương lai.", field="scheduledAt", code="IN_THE_PAST"
                )
                raise AppError(ErrorCode.COMMON_422, [detail])
            if not await self.shared_of(db, [case.id]):
                detail = Detail("Hồ sơ chưa có bài gửi nào.", code="NO_SUBMISSION")
                raise AppError(ErrorCode.CASE_003, [detail])
            row = await repository.appointment_of(db, case.id)
            if row is None:
                row = models.Appointment(id=uuid4(), case_id=case.id, created_at=now)
            elif row.scheduled_at != body.scheduled_at:
                row.reminded_on = None
            row.scheduled_at, row.updated_at = body.scheduled_at, now
            row.details_encrypted = self._seal(
                body.details, views.APPOINTMENTS, "details_encrypted", row.id
            )
            db.add(row)
            self._advance(case, CaseStatus.SCHEDULED)
            record(db, AuditAction.APPOINTMENT_SET, actor_id=psychologist_id, case_id=case.id)
            self._notify_employee(db, case)
            self._touch(case)
            await db.flush()
            return views.appointment(self._cipher, row)

    async def plan(
        self, db: AsyncSession, psychologist_id: UUID, case_id: UUID, body: PlanRequest
    ) -> Plan:
        async with unit_of_work(db):
            case = await self._writable(db, psychologist_id, case_id)
            if await repository.appointment_of(db, case.id) is None:
                detail = Detail("Hồ sơ chưa có lịch trao đổi.", code="NO_APPOINTMENT")
                raise AppError(ErrorCode.CASE_003, [detail])
            now = self._clock.now()
            row = await repository.plan_of(db, case.id)
            first = row is None
            if row is None:
                row = models.SupportPlan(id=uuid4(), case_id=case.id, created_at=now)
            elif row.review_date != body.review_date:
                row.review_notified_on = None
            row.review_date, row.updated_at = body.review_date, now
            for name in ("goal", "employee_actions", "specialist_support"):
                column = f"{name}_encrypted"
                setattr(row, column, self._seal(getattr(body, name), views.PLANS, column, row.id))
            if first:
                db.add(row)  # thêm khi đủ cột bắt buộc: truy vấn thống kê bên dưới sẽ flush
                await self._count(db, StatEventType.PLAN_ACTIVE, case)
            self._advance(case, CaseStatus.PLAN_ACTIVE)
            record(db, AuditAction.PLAN_SAVED, actor_id=psychologist_id, case_id=case.id)
            self._notify_employee(db, case)
            self._touch(case)
            await db.flush()
            return views.plan(self._cipher, row, await self.today(db))

    async def write_notes(
        self, db: AsyncSession, psychologist_id: UUID, case_id: UUID, content: str
    ) -> PrivateNotes:
        async with unit_of_work(db):
            case = await self._writable(db, psychologist_id, case_id)
            case.private_notes_encrypted = (
                self._seal(content, views.CASES, "private_notes_encrypted", case.id)
                if content
                else None
            )
            record(db, AuditAction.PRIVATE_NOTES_UPDATED, actor_id=psychologist_id, case_id=case.id)
            self._touch(case)
            return PrivateNotes(private_notes=content or None, updated_at=case.updated_at)

    async def archive(self, db: AsyncSession, psychologist_id: UUID, case_id: UUID) -> CaseArchived:
        async with unit_of_work(db):
            case = await self._owned(db, psychologist_id, case_id, lock=True)
            if case.status != CaseStatus.ARCHIVED:
                _require_writable(case)
                if not await repository.has_evaluation(db, case.id):
                    raise AppError(ErrorCode.CASE_001)
                case.status, case.archived_at = CaseStatus.ARCHIVED, self._clock.now()
                self._touch(case)
                record(db, AuditAction.CASE_ARCHIVED, actor_id=psychologist_id, case_id=case.id)
            return CaseArchived(
                id=case.id, status="ARCHIVED", archived_at=case.archived_at or case.updated_at
            )

    async def invite_assessment(
        self, db: AsyncSession, psychologist_id: UUID, employee_id: UUID, reason: str
    ) -> AssessmentInvitation:
        async with unit_of_work(db):
            employee = await self._accounts.find(db, employee_id)
            # Không phụ trách và không tồn tại trả cùng một lỗi.
            if (
                employee is None
                or employee.role is not Role.EMPLOYEE
                or employee.primary_psychologist_id != psychologist_id
            ):
                raise AppError(ErrorCode.COMMON_403)
            if employee.status is not UserStatus.ACTIVE:
                raise AppError(ErrorCode.CASE_004)
            now = self._clock.now()
            case_id = await open_or_find_case(
                db,
                employee_id=employee.id,
                psychologist_id=psychologist_id,
                year=(await self.today(db)).year,
            )
            case = await self._writable(db, psychologist_id, case_id)
            if reason:
                case.reason_for_contact_encrypted = self._seal(
                    reason, views.CASES, "reason_for_contact_encrypted", case.id
                )
            record(db, AuditAction.ASSESSMENT_INVITED, actor_id=psychologist_id, case_id=case.id)
            add_notification(
                db,
                recipient_id=employee.id,
                neutral_title=EMPLOYEE_NOTICE,
                target_route="/employee/assessment",
                channel=NotificationChannel.EMAIL_DIGEST,
            )
            self._touch(case)
            return AssessmentInvitation(case_id=case.id, invited_at=now)

    # ---- nhân viên: chỉ hồ sơ của chính mình, không có phần riêng của Tâm lý viên ----

    async def progress(
        self, db: AsyncSession, employee_id: UUID, case_id: UUID | None
    ) -> EmployeeProgress:
        cases = await cases_of_employee(db, employee_id)
        if case_id is not None:
            current = next((c for c in cases if c.id == case_id), None)
            if current is None:
                raise AppError(ErrorCode.COMMON_403)
        else:
            # Đợt đang mở; không còn thì đợt gần nhất, ở chế độ chỉ đọc.
            current = next(
                (c for c in cases if c.status not in READ_ONLY), cases[0] if cases else None
            )
        return EmployeeProgress(
            current=await self._case_progress(db, current) if current else None,
            previous=[
                ProgressCase(
                    case_id=c.id,
                    case_code=c.case_code,
                    status=CaseStatus(c.status),
                    created_at=c.created_at,
                    archived_at=c.archived_at,
                )
                for c in cases
                if current is not None and c.id != current.id
            ],
        )

    async def _case_progress(self, db: AsyncSession, case: PsychologyCase) -> CaseProgress:
        plan = await repository.plan_of(db, case.id)
        appointment = await repository.appointment_of(db, case.id)
        checkins = await repository.checkins_of(db, plan.id) if plan else []
        psychologist = await self._accounts.find(db, case.psychologist_id)
        read_only = case.status in READ_ONLY
        return CaseProgress(
            case_id=case.id,
            case_code=case.case_code,
            status=CaseStatus(case.status),
            read_only=read_only,
            psychologist_name=psychologist.full_name if psychologist else "",
            submissions=[
                ProgressSubmission(
                    id=s.id,
                    kind=s.kind,
                    title=s.title,
                    submitted_at=s.submitted_at,
                    reviewed=s.reviewed_at is not None,
                )
                for s in (await self.shared_of(db, [case.id])).get(case.id, [])
            ],
            advice=[views.advice(self._cipher, a) for a in await repository.advice_of(db, case.id)],
            appointment=views.appointment(self._cipher, appointment) if appointment else None,
            plan=views.progress_plan(self._cipher, plan) if plan else None,
            checkins=[views.checkin(self._cipher, c) for c in checkins],
            can_checkin=plan is not None and not read_only,
        )

    async def check_in(
        self, db: AsyncSession, employee_id: UUID, plan_id: UUID, progress: str, barriers: str
    ) -> Checkin:
        async with unit_of_work(db):
            plan = await repository.plan_by_id(db, plan_id)
            case = await get_case(db, plan.case_id, lock=True) if plan else None
            # Kế hoạch của người khác và không tồn tại trả cùng một lỗi.
            if plan is None or case is None or case.employee_id != employee_id:
                raise AppError(ErrorCode.COMMON_403)
            _require_writable(case)
            row = models.Checkin(id=uuid4(), plan_id=plan.id, created_at=self._clock.now())
            row.progress_note_encrypted = self._seal(
                progress, views.CHECKINS, "progress_note_encrypted", row.id
            )
            row.barriers_note_encrypted = (
                self._seal(barriers, views.CHECKINS, "barriers_note_encrypted", row.id)
                if barriers
                else None
            )
            db.add(row)
            record(db, AuditAction.CHECKIN_SUBMITTED, actor_id=employee_id, case_id=case.id)
            add_notification(
                db,
                recipient_id=case.psychologist_id,
                neutral_title=PSYCHOLOGIST_NOTICE,
                target_route=f"/psychologist/cases/{case.id}",
                channel=NotificationChannel.EMAIL_DIGEST,
            )
            self._touch(case)
            return views.checkin(self._cipher, row)

    # ---- dùng chung ----

    async def shared_of(
        self, db: AsyncSession, case_ids: Collection[UUID]
    ) -> dict[UUID, list[Shared]]:
        """Bài trong từng hồ sơ, mới nhất trước. Hồ sơ không có bài thì không có khóa."""
        if not case_ids:
            return {}
        escalations: dict[UUID, CaseSos] = {}
        # Xếp theo thời điểm gửi nên ca sau ghi đè ca trước; ca đang mở không bị ca đã xong đè.
        for row in await self._sos.of_cases(db, case_ids):
            if row.subject_id is None:
                continue
            current = escalations.get(row.subject_id)
            if current is None or row.is_open or not current.is_open:
                escalations[row.subject_id] = row
        found: list[Shared] = []
        for session in await self._chat.shared_with_cases(db, case_ids):
            sos = escalations.get(session.id)
            at = session.submitted_at or (sos.sent_at if sos else None)
            if at is not None:
                found.append(
                    Shared(
                        session.id,
                        session.case_id,
                        SubmissionKind.CHAT,
                        session.title,
                        at,
                        session.reviewed_at,
                        sos,
                    )
                )
        for item in await self._assessment.shared_with_cases(db, case_ids):
            sos = escalations.get(item.id)
            at = item.submitted_at or (sos.sent_at if sos else None)
            if at is not None:
                found.append(
                    Shared(
                        item.id,
                        item.case_id,
                        SubmissionKind.ASSESSMENT,
                        None,
                        at,
                        item.reviewed_at,
                        sos,
                        complete=item.submitted_at is not None,
                    )
                )
        grouped: dict[UUID, list[Shared]] = {}
        for entry in sorted(found, key=lambda s: (s.submitted_at, s.id), reverse=True):
            grouped.setdefault(entry.case_id, []).append(entry)
        return grouped

    async def today(self, db: AsyncSession) -> date:
        hours = await working_hours(db)
        return self._clock.now().astimezone(ZoneInfo(hours.timezone)).date()

    # ---- nội bộ ----

    async def _owned(
        self, db: AsyncSession, psychologist_id: UUID, case_id: UUID, *, lock: bool = False
    ) -> PsychologyCase:
        case = await get_case(db, case_id, lock=lock)
        if case is None or case.psychologist_id != psychologist_id:
            raise AppError(ErrorCode.COMMON_403)
        return case

    async def _writable(
        self, db: AsyncSession, psychologist_id: UUID, case_id: UUID
    ) -> PsychologyCase:
        case = await self._owned(db, psychologist_id, case_id, lock=True)
        _require_writable(case)
        return case

    async def _submission(self, db: AsyncSession, case_id: UUID, submission_id: UUID) -> Shared:
        for item in (await self.shared_of(db, [case_id])).get(case_id, []):
            if item.id == submission_id:
                return item
        # Đã thu hồi, thuộc hồ sơ khác hay không tồn tại: cùng một lỗi.
        raise AppError(ErrorCode.COMMON_403)

    async def _employees_of(
        self, db: AsyncSession, cases: Collection[PsychologyCase]
    ) -> dict[UUID | None, Account]:
        ids = {c.employee_id for c in cases if c.employee_id}
        found: dict[UUID | None, Account] = {}
        for account in (await self._accounts.find_many(db, ids)).values():
            found[account.id] = account
        return found

    async def _department_names(
        self, db: AsyncSession, employees: Collection[Account]
    ) -> dict[UUID | None, str]:
        ids = {e.department_id for e in employees if e.department_id}
        units = await departments_by_id(db, ids) if ids else {}
        return {key: unit.name for key, unit in units.items()}

    async def _count(
        self,
        db: AsyncSession,
        event: StatEventType,
        case: PsychologyCase,
        codes: dict[str, Any] | None = None,
    ) -> None:
        """Thống kê ẩn danh cho Dashboard: chỉ mã băm và mã chuẩn hóa, cùng transaction."""
        if case.employee_id is None:
            return
        employee = await self._accounts.find(db, case.employee_id)
        if employee is None:
            return
        await self._analytics.record_for_employee(
            db,
            event,
            employee_id=employee.id,
            department_id=employee.department_id,
            case_id=case.id,
            codes=codes,
        )

    def _notify_employee(self, db: AsyncSession, case: PsychologyCase) -> None:
        if case.employee_id is not None:
            add_notification(
                db,
                recipient_id=case.employee_id,
                neutral_title=EMPLOYEE_NOTICE,
                target_route=EMPLOYEE_PROGRESS_ROUTE,
                channel=NotificationChannel.EMAIL_DIGEST,
            )

    def _seal(self, text: str, table: str, column: str, record_id: UUID) -> str:
        return self._cipher.encrypt(text, table=table, column=column, record_id=record_id)

    def _open_case_text(self, case: PsychologyCase, column: str) -> str | None:
        token = getattr(case, column)
        if token is None:
            return None
        return self._cipher.decrypt(token, table=views.CASES, column=column, record_id=case.id)

    def _touch(self, case: PsychologyCase) -> None:
        case.updated_at = self._clock.now()

    @staticmethod
    def _advance(case: PsychologyCase, target: CaseStatus) -> None:
        """Trạng thái chỉ tiến, không lùi."""
        order = OPEN_STATUSES
        if order.index(target) > order.index(CaseStatus(case.status)):
            case.status = target


def _require_writable(case: PsychologyCase) -> None:
    if case.status in READ_ONLY:
        raise AppError(ErrorCode.CASE_002)


def _matches(employee: Account | None, needle: str) -> bool:
    if employee is None:
        return False
    return needle in employee.full_name.casefold() or needle in employee.email.casefold()


def _actor_role(actor_id: UUID | None, actors: dict[UUID, Account]) -> str | None:
    if actor_id is None:
        return "SYSTEM"
    actor = actors.get(actor_id)
    return actor.role.value if actor and actor.role is not Role.MANAGER else None
