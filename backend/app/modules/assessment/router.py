from enum import IntEnum
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request, Response

from app.core.auth import Principal, Role, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.idempotency import IdempotencyHeader
from app.core.schemas import Envelope
from app.modules.assessment.schemas import (
    AssessmentCreated,
    OpenAnswerRequest,
    OpenAnswerResult,
    SubmitAssessment,
)
from app.modules.assessment.service import AssessmentService


class Position(IntEnum):
    FIRST = 1
    SECOND = 2
    THIRD = 3


router = APIRouter(prefix="/assessments", tags=["Employee"])
Employee = Annotated[Principal, Depends(require(Role.EMPLOYEE))]


def _assessments(request: Request) -> AssessmentService:
    service: AssessmentService = request.app.state.assessment
    return service


Assessments = Annotated[AssessmentService, Depends(_assessments)]


@router.put(
    "/open-answers/{position}",
    operation_id="putAssessmentsOpenAnswersByPosition",
    response_model=Envelope[OpenAnswerResult],
    response_model_exclude_none=True,
    responses=error_responses(400, 401, 403, 422, 429),
)
async def check_open_answer(
    actor: Employee,
    db: DbSession,
    service: Assessments,
    position: Annotated[Position, Path()],
    body: OpenAnswerRequest,
) -> Envelope[OpenAnswerResult]:
    return Envelope(
        data=await service.check_open_answer(db, actor.user_id, position.value, body.answer)
    )


@router.post(
    "",
    operation_id="postAssessments",
    status_code=201,
    response_model=Envelope[AssessmentCreated],
    responses=error_responses(400, 401, 403, 409, 422, 429),
)
async def submit_assessment(
    actor: Employee,
    db: DbSession,
    service: Assessments,
    idempotency: IdempotencyHeader,
    body: SubmitAssessment,
) -> Response:
    return await idempotency.create(
        db, actor, body, lambda: service.submit(db, actor.user_id, body)
    )
