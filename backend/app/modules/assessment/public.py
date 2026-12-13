"""Cửa duy nhất của bài tự đánh giá."""

from app.modules.assessment.service import AssessmentService
from app.modules.assessment.shared import SharedAssessment, SharedSubmission
from app.modules.assessment.subject import AnswerBook, AssessmentSubject

__all__ = [
    "AnswerBook",
    "AssessmentService",
    "AssessmentSubject",
    "SharedAssessment",
    "SharedSubmission",
]
