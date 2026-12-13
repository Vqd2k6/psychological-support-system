"""Đổi dòng DB sang hợp đồng API: giải mã nội dung và tính trạng thái rà soát."""

from datetime import date

from app.core.crypto import Cipher
from app.modules.care import models
from app.modules.care.schemas import (
    Advice,
    Appointment,
    Checkin,
    Evaluation,
    Plan,
    PlanReviewState,
    ProgressPlan,
)

ADVICE = "psychologist_advice"
APPOINTMENTS = "appointments"
PLANS = "support_plans"
CHECKINS = "progress_checkins"
CASES = "psychology_cases"


def review_state(review_date: date, today: date) -> PlanReviewState:
    if review_date < today:
        return PlanReviewState.OVERDUE
    return PlanReviewState.DUE_TODAY if review_date == today else PlanReviewState.ON_TRACK


def advice(cipher: Cipher, row: models.Advice) -> Advice:
    content = cipher.decrypt(
        row.content_encrypted, table=ADVICE, column="content_encrypted", record_id=row.id
    )
    return Advice(id=row.id, content=content, created_at=row.created_at)


def evaluation(row: models.Evaluation) -> Evaluation:
    return Evaluation.model_validate(row)


def appointment(cipher: Cipher, row: models.Appointment) -> Appointment:
    details = cipher.decrypt(
        row.details_encrypted, table=APPOINTMENTS, column="details_encrypted", record_id=row.id
    )
    return Appointment(
        id=row.id, scheduled_at=row.scheduled_at, details=details, updated_at=row.updated_at
    )


def plan_texts(cipher: Cipher, row: models.SupportPlan) -> dict[str, str]:
    columns = (
        "goal_encrypted",
        "employee_actions_encrypted",
        "specialist_support_encrypted",
    )
    return {
        column.removesuffix("_encrypted"): cipher.decrypt(
            getattr(row, column), table=PLANS, column=column, record_id=row.id
        )
        for column in columns
    }


def plan(cipher: Cipher, row: models.SupportPlan, today: date) -> Plan:
    return Plan(
        id=row.id,
        review_date=row.review_date,
        review_state=review_state(row.review_date, today),
        created_at=row.created_at,
        updated_at=row.updated_at,
        **plan_texts(cipher, row),
    )


def progress_plan(cipher: Cipher, row: models.SupportPlan) -> ProgressPlan:
    return ProgressPlan(
        id=row.id,
        review_date=row.review_date,
        updated_at=row.updated_at,
        **plan_texts(cipher, row),
    )


def checkin(cipher: Cipher, row: models.Checkin) -> Checkin:
    def open_(token: str, column: str) -> str:
        return cipher.decrypt(token, table=CHECKINS, column=column, record_id=row.id)

    barriers = row.barriers_note_encrypted
    return Checkin(
        id=row.id,
        progress_note=open_(row.progress_note_encrypted, "progress_note_encrypted"),
        barriers_note=open_(barriers, "barriers_note_encrypted") if barriers else None,
        created_at=row.created_at,
    )
