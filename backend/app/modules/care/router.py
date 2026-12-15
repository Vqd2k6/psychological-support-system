from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query, Request, Response

from app.core.auth import Principal, Role, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.idempotency import IdempotencyHeader
from app.core.pagination import page_envelope
from app.core.schemas import Envelope, PageEnvelope
from app.modules.care.erasure import ErasureService
from app.modules.care.schemas import (
    AdminErasureRequest,
    Advice,
    AdviceRequest,
    Appointment,
    AppointmentRequest,
    AssessmentInvitation,
    CaseArchived,
    CaseDetail,
    CaseQuery,
    CaseSummary,
    Checkin,
    CheckinRequest,
    EmployeeProgress,
    ErasureQuery,
    ErasureRequestCreate,
    ErasureRequestReassign,
    Evaluation,
    EvaluationRequest,
    InviteAssessmentRequest,
    NotesRequest,
    Plan,
    PlanRequest,
    PrivateNotes,
    ProgressQuery,
    PsychologistDashboard,
    PsychologistErasureRequest,
    PsychologistSubmissionItem,
    SubmissionDetail,
    SubmissionQuery,
    SubmissionRead,
)
from app.modules.care.service import CareService

router = APIRouter(prefix="/psychologist", tags=["Psychologist"])
employee_router = APIRouter(prefix="/employee", tags=["Employee"])
Psychologist = Annotated[Principal, Depends(require(Role.PSYCHOLOGIST))]
Employee = Annotated[Principal, Depends(require(Role.EMPLOYEE))]
CaseId = Annotated[UUID, Path(alias="caseId")]
SubId = Annotated[UUID, Path(alias="subId")]


admin_router = APIRouter(prefix="/admin/erasure-requests", tags=["Admin"])
Admin = Annotated[Principal, Depends(require(Role.ADMIN))]


def _erasure(request: Request) -> ErasureService:
    service: ErasureService = request.app.state.erasure
    return service


Erasure = Annotated[ErasureService, Depends(_erasure)]


def _care(request: Request) -> CareService:
    service: CareService = request.app.state.care
    return service


Care = Annotated[CareService, Depends(_care)]


@router.get(
    "/dashboard", operation_id="getPsychologistDashboard", responses=error_responses(401, 403)
)
async def dashboard(
    actor: Psychologist, db: DbSession, care: Care
) -> Envelope[PsychologistDashboard]:
    return Envelope(data=await care.dashboard(db, actor.user_id))


@router.get("/cases", operation_id="getPsychologistCases", responses=error_responses(401, 403, 422))
async def list_cases(
    actor: Psychologist, db: DbSession, care: Care, query: Annotated[CaseQuery, Query()]
) -> PageEnvelope[CaseSummary]:
    page = await care.list_cases(db, actor.user_id, query)
    return page_envelope(page.items, page.total, query)


@router.get(
    "/submissions",
    operation_id="getPsychologistSubmissions",
    responses=error_responses(401, 403, 422),
)
async def list_submissions(
    actor: Psychologist, db: DbSession, care: Care, query: Annotated[SubmissionQuery, Query()]
) -> PageEnvelope[PsychologistSubmissionItem]:
    page = await care.list_submissions(db, actor.user_id, query)
    return page_envelope(page.items, page.total, query)


@router.get(
    "/cases/{caseId}",
    operation_id="getPsychologistCasesByCaseId",
    responses=error_responses(401, 403, 422),
)
async def get_case(
    actor: Psychologist, db: DbSession, care: Care, case_id: CaseId
) -> Envelope[CaseDetail]:
    return Envelope(data=await care.detail(db, actor.user_id, case_id))


@router.get(
    "/cases/{caseId}/submissions/{subId}",
    operation_id="getPsychologistCasesByCaseIdSubmissionsBySubId",
    responses=error_responses(401, 403, 422),
)
async def get_submission(
    actor: Psychologist, db: DbSession, care: Care, case_id: CaseId, sub_id: SubId
) -> Envelope[SubmissionDetail]:
    return Envelope(data=await care.submission(db, actor.user_id, case_id, sub_id))


@router.post(
    "/cases/{caseId}/submissions/{subId}/read",
    operation_id="postPsychologistCasesByCaseIdSubmissionsBySubIdRead",
    responses=error_responses(401, 403, 409, 422),
)
async def read_submission(
    actor: Psychologist, db: DbSession, care: Care, case_id: CaseId, sub_id: SubId
) -> Envelope[SubmissionRead]:
    return Envelope(data=await care.mark_read(db, actor.user_id, case_id, sub_id))


@router.post(
    "/cases/{caseId}/advice",
    operation_id="postPsychologistCasesByCaseIdAdvice",
    status_code=201,
    response_model=Envelope[Advice],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def send_advice(
    actor: Psychologist,
    db: DbSession,
    care: Care,
    case_id: CaseId,
    body: AdviceRequest,
    idempotency: IdempotencyHeader,
) -> Response:
    return await idempotency.create(
        db, actor, body, lambda: care.advise(db, actor.user_id, case_id, body.content)
    )


@router.post(
    "/cases/{caseId}/evaluations",
    operation_id="postPsychologistCasesByCaseIdEvaluations",
    status_code=201,
    response_model=Envelope[Evaluation],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def evaluate(
    actor: Psychologist,
    db: DbSession,
    care: Care,
    case_id: CaseId,
    body: EvaluationRequest,
    idempotency: IdempotencyHeader,
) -> Response:
    return await idempotency.create(
        db, actor, body, lambda: care.evaluate(db, actor.user_id, case_id, body)
    )


@router.put(
    "/cases/{caseId}/appointment",
    operation_id="putPsychologistCasesByCaseIdAppointment",
    responses=error_responses(401, 403, 409, 422),
)
async def schedule(
    actor: Psychologist, db: DbSession, care: Care, case_id: CaseId, body: AppointmentRequest
) -> Envelope[Appointment]:
    return Envelope(data=await care.schedule(db, actor.user_id, case_id, body))


@router.put(
    "/cases/{caseId}/plan",
    operation_id="putPsychologistCasesByCaseIdPlan",
    responses=error_responses(401, 403, 409, 422),
)
async def save_plan(
    actor: Psychologist, db: DbSession, care: Care, case_id: CaseId, body: PlanRequest
) -> Envelope[Plan]:
    return Envelope(data=await care.plan(db, actor.user_id, case_id, body))


@router.put(
    "/cases/{caseId}/notes",
    operation_id="putPsychologistCasesByCaseIdNotes",
    responses=error_responses(401, 403, 409, 422),
)
async def write_notes(
    actor: Psychologist, db: DbSession, care: Care, case_id: CaseId, body: NotesRequest
) -> Envelope[PrivateNotes]:
    return Envelope(data=await care.write_notes(db, actor.user_id, case_id, body.content))


@router.post(
    "/cases/{caseId}/archive",
    operation_id="postPsychologistCasesByCaseIdArchive",
    responses=error_responses(401, 403, 409, 422),
)
async def archive(
    actor: Psychologist, db: DbSession, care: Care, case_id: CaseId
) -> Envelope[CaseArchived]:
    return Envelope(data=await care.archive(db, actor.user_id, case_id))


@router.post(
    "/employees/{id}/assessment-invitations",
    operation_id="postPsychologistEmployeesByIdAssessmentInvitations",
    status_code=201,
    response_model=Envelope[AssessmentInvitation],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def invite_assessment(
    actor: Psychologist,
    db: DbSession,
    care: Care,
    id: UUID,
    body: InviteAssessmentRequest,
    idempotency: IdempotencyHeader,
) -> Response:
    return await idempotency.create(
        db,
        actor,
        body,
        lambda: care.invite_assessment(db, actor.user_id, id, body.reason_for_contact),
    )


@employee_router.get(
    "/progress", operation_id="getEmployeeProgress", responses=error_responses(401, 403, 422)
)
async def progress(
    actor: Employee, db: DbSession, care: Care, query: Annotated[ProgressQuery, Query()]
) -> Envelope[EmployeeProgress]:
    return Envelope(data=await care.progress(db, actor.user_id, query.case_id))


@employee_router.post(
    "/plans/{planId}/checkins",
    operation_id="postEmployeePlansByPlanIdCheckins",
    status_code=201,
    response_model=Envelope[Checkin],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def check_in(
    actor: Employee,
    db: DbSession,
    care: Care,
    plan_id: Annotated[UUID, Path(alias="planId")],
    body: CheckinRequest,
    idempotency: IdempotencyHeader,
) -> Response:
    return await idempotency.create(
        db,
        actor,
        body,
        lambda: care.check_in(db, actor.user_id, plan_id, body.progress_note, body.barriers_note),
    )


@router.get(
    "/erasure-requests",
    operation_id="getPsychologistErasureRequests",
    responses=error_responses(401, 403, 422),
)
async def list_assigned_erasures(
    actor: Psychologist, db: DbSession, erasure: Erasure, query: Annotated[ErasureQuery, Query()]
) -> PageEnvelope[PsychologistErasureRequest]:
    page = await erasure.list_assigned(db, actor.user_id, query)
    return page_envelope(page.items, page.total, query)


@router.post(
    "/erasure-requests/{reqId}/execute",
    operation_id="postPsychologistErasureRequestsByReqIdExecute",
    responses=error_responses(401, 403, 409, 422),
)
async def execute_erasure(
    actor: Psychologist,
    db: DbSession,
    erasure: Erasure,
    req_id: Annotated[UUID, Path(alias="reqId")],
) -> Envelope[PsychologistErasureRequest]:
    return Envelope(data=await erasure.execute(db, actor.user_id, req_id))


@admin_router.get(
    "", operation_id="getAdminErasureRequests", responses=error_responses(401, 403, 422)
)
async def list_erasures(
    actor: Admin, db: DbSession, erasure: Erasure, query: Annotated[ErasureQuery, Query()]
) -> PageEnvelope[AdminErasureRequest]:
    page = await erasure.list_all(db, query)
    return page_envelope(page.items, page.total, query)


@admin_router.post(
    "",
    operation_id="postAdminErasureRequests",
    status_code=201,
    response_model=Envelope[AdminErasureRequest],
    responses=error_responses(400, 401, 403, 409, 422),
)
async def create_erasure(
    actor: Admin,
    db: DbSession,
    erasure: Erasure,
    idempotency: IdempotencyHeader,
    body: ErasureRequestCreate,
) -> Response:
    return await idempotency.create(
        db,
        actor,
        body,
        lambda: erasure.create(db, actor.user_id, body),
        location=lambda created: f"/api/v1/admin/erasure-requests/{created.id}",
    )


@admin_router.patch(
    "/{id}",
    operation_id="patchAdminErasureRequestsById",
    responses=error_responses(400, 401, 403, 404, 409, 422),
)
async def reassign_erasure(
    actor: Admin, db: DbSession, erasure: Erasure, id: UUID, body: ErasureRequestReassign
) -> Envelope[AdminErasureRequest]:
    return Envelope(data=await erasure.reassign(db, actor.user_id, id, body))
