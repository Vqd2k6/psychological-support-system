"""Tự đánh giá cấu trúc: kiểm tra câu mở khi rời ô nhập, nộp bài, và SOS từ câu mở (D40)."""

import asyncio
from collections.abc import Callable, Collection, Coroutine
from datetime import datetime, timedelta
from functools import partial
from typing import Any
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.core.db import SessionFactory, after_commit, unit_of_work
from app.core.errors import AppError, Detail, ErrorCode
from app.core.logging import get_logger
from app.modules.ai.public import AiQuota, AnonymizedMessage, LLMProvider
from app.modules.analytics.public import Analytics, StatEventType
from app.modules.assessment import repository
from app.modules.assessment.models import AssessmentSubmission
from app.modules.assessment.schemas import (
    NOT_READY,
    OPEN_QUESTIONS,
    QUESTION_SET,
    AssessmentCreated,
    OpenAnswerResult,
    SubmitAssessment,
)
from app.modules.assessment.shared import SharedAssessment, SharedSubmission
from app.modules.assessment.subject import AnswerBook
from app.modules.audit.public import AuditAction, record
from app.modules.cases.clinical import open_or_find_case
from app.modules.configuration.public import working_hours
from app.modules.identity.public import Account, Accounts
from app.modules.notifications.public import (
    NotificationChannel,
    NotificationPriority,
    add_notification,
)
from app.modules.safety.public import (
    Channel,
    SosNotRoutable,
    SosService,
    SosSource,
    build_block,
    scan,
)

log = get_logger(__name__)

# Nháp SOS còn dùng được để hoàn tất bài nộp trong khoảng này (docs/08 mục 5.3).
DRAFT_LIFETIME = timedelta(hours=24)


class AssessmentService:
    def __init__(
        self,
        *,
        session_factory: SessionFactory,
        accounts: Accounts,
        sos: SosService,
        analytics: Analytics,
        ai: LLMProvider,
        quota: AiQuota,
        book: AnswerBook,
        clock: Clock,
    ) -> None:
        self._quota = quota
        self._factory = session_factory
        self._accounts = accounts
        self._sos = sos
        self._analytics = analytics
        self._ai = ai
        self._book = book
        self._clock = clock
        self._tasks: set[asyncio.Task[None]] = set()

    # ---- tác vụ nền ----

    def _spawn_after_commit(
        self, db: AsyncSession, work: Callable[[], Coroutine[Any, Any, None]]
    ) -> None:
        async def start() -> None:
            task = asyncio.create_task(work())
            self._tasks.add(task)
            task.add_done_callback(self._tasks.discard)

        after_commit(db, start)

    async def idle(self) -> None:
        while self._tasks:
            await asyncio.gather(*self._tasks, return_exceptions=True)

    async def aclose(self) -> None:
        for task in list(self._tasks):
            task.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)

    # ---- kiểm tra câu mở ----

    async def check_open_answer(
        self, db: AsyncSession, employee_id: UUID, position: int, answer: str
    ) -> OpenAnswerResult:
        """Không dính Nhóm 1 thì không lưu gì. Dính thì lưu nháp, hiện khối SOS, xác nhận ở nền."""
        async with unit_of_work(db):
            if not (await scan(db, answer, Channel.ASSESSMENT)).matched:
                # Tính lượt cả khi không gọi AI, để không ai dò được danh sách từ khóa.
                await self._quota.charge(employee_id)
                return OpenAnswerResult(sos_triggered=False)
            employee = await self._employee(db, employee_id)
            draft = await self._live_draft(db, employee_id)
            if draft is None:
                draft = AssessmentSubmission(
                    id=uuid4(),
                    employee_id=employee_id,
                    status=repository.DRAFT,
                    question_set=QUESTION_SET,
                )
                self._book.seal_answers(draft, [None] * OPEN_QUESTIONS)
                db.add(draft)
            answers = self._book.answers(draft)
            answers[position - 1] = answer
            self._book.seal_answers(draft, answers)
            triggers = self._book.triggers(draft)
            triggers[position] = answer
            self._book.seal_triggers(draft, triggers)
            draft.triggered_sos = True
            await self._flush(db)
            block = await build_block(db, self._clock.now())
            await self._start_sos(db, draft.id, employee)
            return OpenAnswerResult(sos_triggered=True, sos=block)

    # ---- nộp bài ----

    async def submit(
        self, db: AsyncSession, employee_id: UUID, body: SubmitAssessment
    ) -> AssessmentCreated:
        async with unit_of_work(db):
            employee = await self._employee(db, employee_id)
            if employee.primary_psychologist_id is None:
                detail = Detail("Bạn chưa có Tâm lý viên phụ trách.", code="NO_PSYCHOLOGIST")
                raise AppError(ErrorCode.COMMON_422, [detail])
            now = self._clock.now()
            answers = list(body.open_answers)
            hits = {
                position: text
                for position, text in enumerate(answers, start=1)
                if text and (await scan(db, text, Channel.ASSESSMENT)).matched
            }
            if not hits:
                await self._quota.charge(employee_id)
            draft = await self._live_draft(db, employee_id)
            if draft is not None:
                # Hoàn tất chính nháp, không tạo ca trùng; câu đã kích hoạt SOS được giữ.
                submission, triggers = draft, self._book.triggers(draft)
            else:
                submission, triggers = AssessmentSubmission(id=uuid4(), employee_id=employee_id), {}
            submission.question_set = body.question_set
            hours = await working_hours(db)
            case_id = await open_or_find_case(
                db,
                employee_id=employee.id,
                psychologist_id=employee.primary_psychologist_id,
                year=now.astimezone(ZoneInfo(hours.timezone)).year,
            )
            triggers.update(hits)
            self._book.seal_answers(submission, answers)
            if triggers:
                self._book.seal_triggers(submission, triggers)
                submission.triggered_sos = True
            submission.status = repository.SUBMITTED
            submission.case_id = case_id
            submission.quiz_choices = list(body.quiz_choices)
            submission.not_ready_count = body.quiz_choices.count(NOT_READY)
            submission.submitted_at = now
            db.add(submission)  # chỉ thêm khi đủ cột bắt buộc, tránh flush sớm
            await self._flush(db)
            record(db, AuditAction.ASSESSMENT_SUBMITTED, actor_id=employee.id, case_id=case_id)
            await self._analytics.record_for_employee(
                db,
                StatEventType.ASSESSMENT_SUBMITTED,
                employee_id=employee.id,
                department_id=employee.department_id,
                case_id=case_id,
            )
            add_notification(
                db,
                recipient_id=employee.primary_psychologist_id,
                neutral_title="Có bài tự đánh giá mới trong hồ sơ của bạn",
                target_route=f"/psychologist/cases/{case_id}/submissions/{submission.id}",
                priority=NotificationPriority.NORMAL,
                channel=NotificationChannel.EMAIL_DIGEST,
            )
            if hits:
                await self._start_sos(db, submission.id, employee)
            return AssessmentCreated(
                id=submission.id,
                case_id=case_id,
                submitted_at=now,
                sos_triggered=bool(triggers),
            )

    # ---- phần dành cho cổng Tâm lý viên; người gọi đã kiểm quyền trên hồ sơ ----

    async def purge(
        self, db: AsyncSession, employee_id: UUID | None, case_ids: Collection[UUID]
    ) -> None:
        """Xóa cứng khi hết hạn lưu trữ hoặc theo yêu cầu xóa sớm."""
        await repository.delete_owned_by(db, employee_id, case_ids)

    async def shared_with_cases(
        self, db: AsyncSession, case_ids: Collection[UUID]
    ) -> list[SharedSubmission]:
        return [
            SharedSubmission(s.id, s.case_id, s.submitted_at, s.reviewed_at)
            for s in await repository.of_cases(db, case_ids)
            if s.case_id is not None
        ]

    async def shared_content(
        self, db: AsyncSession, case_id: UUID, submission_id: UUID
    ) -> SharedAssessment | None:
        submission = await repository.get(db, submission_id)
        if submission is None or submission.case_id != case_id:
            return None
        complete = submission.status == repository.SUBMITTED
        return SharedAssessment(
            submission.question_set,
            self._book.shown(submission),
            submission.quiz_choices if complete else None,
            submission.not_ready_count if complete else None,
        )

    async def mark_reviewed(
        self, db: AsyncSession, case_id: UUID, submission_id: UUID
    ) -> datetime | None:
        submission = await repository.get(db, submission_id, lock=True)
        if submission is None or submission.case_id != case_id:
            return None
        if submission.reviewed_at is None:
            submission.reviewed_at = self._clock.now()
            await db.flush()
        return submission.reviewed_at

    # ---- SOS ----

    async def _start_sos(self, db: AsyncSession, submission_id: UUID, employee: Account) -> None:
        """Mở ca, hoặc dùng lại ca đang chạy, rồi giao việc xác nhận cho tác vụ nền sau commit."""
        try:
            opened = await self._sos.open(
                db, source=SosSource.ASSESSMENT, subject_id=submission_id, employee_id=employee.id
            )
        except SosNotRoutable:
            # Chưa có Tâm lý viên nhận ca: vẫn hiện đường dây nóng, Quản trị cần phân công.
            log.error("sos_not_routable", extra={"source": "ASSESSMENT"})
            return
        if opened.created:
            job = partial(self._confirm, submission_id, opened.escalation_id)
            self._spawn_after_commit(db, job)

    async def _confirm(self, submission_id: UUID, escalation_id: UUID) -> None:
        try:
            async with self._factory() as db:
                submission = await repository.get(db, submission_id)
                history = self._history(submission) if submission is not None else []
            await self._sos.confirm(self._factory, self._ai, escalation_id, history)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            # Ca vẫn ở PENDING_AI_CONFIRM; tác vụ quét mỗi phút sẽ chốt sau 30 giây.
            log.error("sos_confirm_crashed", extra={"error_type": type(exc).__name__})

    async def _live_draft(self, db: AsyncSession, employee_id: UUID) -> AssessmentSubmission | None:
        """Nháp còn hạn. Nháp quá 24 giờ chuyển sang `EXPIRED`, giữ nguyên cho ca SOS của nó."""
        draft = await repository.draft_of(db, employee_id, lock=True)
        if draft is None or self._clock.now() - draft.created_at <= DRAFT_LIFETIME:
            return draft
        draft.status = repository.EXPIRED
        await db.flush()  # trước khi tạo nháp mới, vì mỗi người chỉ có một nháp
        return None

    async def expire_drafts(self, db: AsyncSession) -> int:
        """Tác vụ dọn dẹp hằng đêm: đóng các nháp đã quá hạn."""
        async with unit_of_work(db):
            return await repository.expire_drafts(db, self._clock.now() - DRAFT_LIFETIME)

    async def _employee(self, db: AsyncSession, employee_id: UUID) -> Account:
        employee = await self._accounts.find(db, employee_id)
        if employee is None:
            raise AppError(ErrorCode.COMMON_403)
        return employee

    @staticmethod
    async def _flush(db: AsyncSession) -> None:
        try:
            await db.flush()
        except IntegrityError:
            # Hai tab cùng tạo nháp một lúc: bên đến sau thử lại.
            raise AppError(ErrorCode.COMMON_409) from None

    def _history(self, submission: AssessmentSubmission) -> list[AnonymizedMessage]:
        return [AnonymizedMessage("user", text) for text in self._book.answers(submission) if text]
