from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request, Response

from app.core.auth import Principal, Role, require
from app.core.deps import DbSession
from app.core.errors import error_responses
from app.core.schemas import Envelope
from app.modules.analytics import export
from app.modules.analytics.dashboard import Dashboard
from app.modules.analytics.schemas import (
    DashboardOverview,
    DashboardQuery,
    ExportFormat,
    ExportRequest,
    ManagerScopeOptions,
)

router = APIRouter(prefix="/manager", tags=["Manager"])
Manager = Annotated[Principal, Depends(require(Role.MANAGER))]


def _dashboard(request: Request) -> Dashboard:
    service: Dashboard = request.app.state.dashboard
    return service


Service = Annotated[Dashboard, Depends(_dashboard)]

_FILES: dict[int | str, dict[str, Any]] = {
    200: {
        "content": {
            "text/csv": {"schema": {"type": "string"}},
            "application/pdf": {"schema": {"type": "string", "format": "binary"}},
        }
    }
}


@router.get("/scopes", operation_id="getManagerScopes", responses=error_responses(401, 403))
async def scopes(
    actor: Manager, db: DbSession, dashboard: Service
) -> Envelope[ManagerScopeOptions]:
    return Envelope(data=await dashboard.scopes(db, actor.user_id))


@router.get(
    "/dashboard/overview",
    operation_id="getManagerDashboardOverview",
    responses=error_responses(401, 403, 422),
)
async def overview(
    actor: Manager,
    db: DbSession,
    dashboard: Service,
    query: Annotated[DashboardQuery, Query()],
) -> Envelope[DashboardOverview]:
    return Envelope(data=await dashboard.overview(db, actor.user_id, query))


@router.post(
    "/dashboard-exports",
    operation_id="postManagerDashboardExports",
    response_class=Response,
    responses=_FILES | error_responses(400, 401, 403, 422),
)
async def export_dashboard(
    actor: Manager, db: DbSession, dashboard: Service, body: ExportRequest
) -> Response:
    data = await dashboard.export_data(db, actor.user_id, body)
    if body.format is ExportFormat.CSV:
        content, media, suffix = export.to_csv(data), "text/csv; charset=utf-8", "csv"
    else:
        content, media, suffix = export.to_pdf(data), "application/pdf", "pdf"
    name = f"workwell-dashboard-{body.from_.isoformat()}_{body.to.isoformat()}.{suffix}"
    return Response(
        content,
        media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )
