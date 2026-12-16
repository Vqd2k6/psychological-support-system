"""Bài tự đánh giá là một nguồn của ca SOS (`SosSubject`, D40)."""

from typing import cast

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.crypto import Cipher
from app.modules.assessment import repository
from app.modules.assessment.models import AssessmentSubmission
from app.modules.safety.public import SosContent, SosOpenAnswer, SosRef

TABLE = "assessment_submissions"
ANSWERS = "open_answers_encrypted"
SOS_ANSWERS = "sos_answer_encrypted"


class AnswerBook:
    """Câu mở và các câu đã kích hoạt SOS của một bài, mã hóa trong hai cột riêng."""

    def __init__(self, cipher: Cipher) -> None:
        self._cipher = cipher

    def seal_answers(self, submission: AssessmentSubmission, answers: list[str | None]) -> None:
        submission.open_answers_encrypted = self._cipher.encrypt_json(
            answers, table=TABLE, column=ANSWERS, record_id=submission.id
        )

    def answers(self, submission: AssessmentSubmission) -> list[str | None]:
        return cast(
            "list[str | None]",
            self._cipher.decrypt_json(
                submission.open_answers_encrypted,
                table=TABLE,
                column=ANSWERS,
                record_id=submission.id,
            ),
        )

    def shown(self, submission: AssessmentSubmission) -> list[SosOpenAnswer]:
        """Câu mở cho Tâm lý viên đọc. Câu đã kích hoạt SOS hiện nguyên văn dù sau đó được sửa."""
        triggers = self.triggers(submission)
        return [
            SosOpenAnswer(position, text, position in triggers)
            for position, saved in enumerate(self.answers(submission), start=1)
            if (text := triggers.get(position) or saved)
        ]

    def seal_triggers(self, submission: AssessmentSubmission, triggers: dict[int, str]) -> None:
        submission.sos_answer_encrypted = self._cipher.encrypt_json(
            {str(position): text for position, text in triggers.items()},
            table=TABLE,
            column=SOS_ANSWERS,
            record_id=submission.id,
        )

    def triggers(self, submission: AssessmentSubmission) -> dict[int, str]:
        if submission.sos_answer_encrypted is None:
            return {}
        raw = self._cipher.decrypt_json(
            submission.sos_answer_encrypted,
            table=TABLE,
            column=SOS_ANSWERS,
            record_id=submission.id,
        )
        return {int(position): text for position, text in raw.items()}


class AssessmentSubject:
    def __init__(self, book: AnswerBook) -> None:
        self._book = book

    async def content_for_psychologist(self, db: AsyncSession, ref: SosRef) -> SosContent:
        submission = await self._get(db, ref)
        if submission is None:
            return SosContent([], [], None)
        return SosContent([], self._book.shown(submission), None, submission.question_set)

    async def mark_escalated(self, db: AsyncSession, ref: SosRef) -> None:
        submission = await self._get(db, ref, lock=True)
        if submission is not None:
            submission.triggered_sos = True
            submission.case_id = ref.case_id

    async def mark_dismissed(self, db: AsyncSession, ref: SosRef) -> None:
        """`LOW_RISK`: nháp (kể cả đã hết hạn) bị xóa hẳn; bài đã nộp chỉ bỏ dấu vết (D43)."""
        submission = await self._get(db, ref, lock=True)
        if submission is None:
            return
        if submission.status != repository.SUBMITTED:
            await repository.delete_draft(db, submission.id)
        else:
            submission.triggered_sos = False
            submission.sos_answer_encrypted = None

    @staticmethod
    async def _get(
        db: AsyncSession, ref: SosRef, *, lock: bool = False
    ) -> AssessmentSubmission | None:
        if ref.subject_id is None:
            return None
        return await repository.get(db, ref.subject_id, lock=lock)
