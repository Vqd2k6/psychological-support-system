from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.core.auth import Role, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.pagination import page_envelope
from app.core.schemas import PageEnvelope
from app.modules.audit import service
from app.modules.audit.schemas import AuditLogItem, AuditLogQuery

router = APIRouter(
    prefix="/admin/audit-logs", tags=["Admin"], dependencies=[Depends(require(Role.ADMIN))]
)


@router.get("", responses=error_responses(401, 403, 422), operation_id="listAuditLogs")
async def list_audit_logs(
    request: Request, db: DbSession, query: Annotated[AuditLogQuery, Query()]
) -> PageEnvelope[AuditLogItem]:
    page = await service.search(db, query, request.app.state.actor_directory)
    return page_envelope(page.items, page.total, query)
