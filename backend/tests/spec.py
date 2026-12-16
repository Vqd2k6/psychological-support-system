"""Đọc docs/openapi.yaml và so phản hồi thật với nó."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

import httpx
from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012
from ruamel.yaml import YAML
from starlette.routing import compile_path

DOCS = Path(__file__).parents[2] / "docs"
API = "/api/v1"
# Mọi endpoint có thể trả các mã này; docs/openapi.yaml ghi chung ở phần mô tả.
ANY_OPERATION = {"500", "503"}


@lru_cache
def spec() -> dict[str, Any]:
    document: dict[str, Any] = YAML(typ="safe").load(DOCS / "openapi.yaml")
    return document


@lru_cache
def operations() -> dict[tuple[str, str], dict[str, Any]]:
    return {
        (method.upper(), path): operation
        for path, item in spec()["paths"].items()
        for method, operation in item.items()
        if method in {"get", "post", "put", "patch", "delete"}
    }


def resolve(node: dict[str, Any], document: dict[str, Any] | None = None) -> dict[str, Any]:
    while "$ref" in node:
        target: Any = document or spec()
        for part in node["$ref"].removeprefix("#/").split("/"):
            target = target[part.replace("~1", "/").replace("~0", "~")]
        node = target
    return node


# Các endpoint phải có mặt (M1 + phần M2 đã làm). Mỗi bước M2 thêm operationId của mình vào đây.
MILESTONES = frozenset(
    {
        "getPublicSosHotlines",
        "getRelaxCertificates",
        "postRelaxCertificates",
        "deleteRelaxCertificates",
        "postGamesPlays",
        "getGamesFortuneQuotes",
        "getAdminFortuneQuotes",
        "postAdminFortuneQuotes",
        "patchAdminFortuneQuotesById",
        "getGamesSecretGardenStats",
        "postGamesSecretGardenFlowers",
        "getGamesSecretGardenReef",
        "postGamesSecretGardenFlowersByIdPick",
        "getGamesSecretGardenMyPicks",
        "getGamesSecretGardenMyFlowers",
        "getGamesSecretGardenMyInbox",
        "deleteGamesSecretGardenFlowersById",
        "putGamesSecretGardenFlowersByIdHeart",
        "deleteGamesSecretGardenFlowersByIdHeart",
        "postGamesSecretGardenFlowersByIdReplies",
        "postGamesSecretGardenReports",
        "putGamesDearLittleMeConsent",
        "deleteGamesDearLittleMeConsent",
        "getGamesDearLittleMeQuota",
        "postGamesDearLittleMeImages",
        "getGamesDearLittleMeImagesById",
        "deleteGamesDearLittleMeImagesById",
        "login",
        "activateAccount",
        "requestPasswordReset",
        "resetPassword",
        "logout",
        "getMe",
        "updateMyContact",
        "changeMyPassword",
        "listUsers",
        "createUser",
        "getUser",
        "updateUser",
        "deactivateUser",
        "reactivateUser",
        "unlockUser",
        "createUserInvitation",
        "replaceManagerScopes",
        "createEmployeeInvitation",
        "createUserImport",
        "getUserImport",
        "commitUserImport",
        "createHandover",
        "listDepartments",
        "createDepartment",
        "updateDepartment",
        "listDepartmentGroups",
        "createDepartmentGroup",
        "updateDepartmentGroup",
        "listSystemConfigs",
        "replaceSystemConfig",
        "listSosHotlines",
        "createSosHotline",
        "updateSosHotline",
        "listAuditLogs",
        # M2: từ cấm và câu hỏi mẫu.
        "listBannedKeywords",
        "createBannedKeyword",
        "updateBannedKeyword",
        "listQuickPrompts",
        "createQuickPrompt",
        "updateQuickPrompt",
        "getChatQuickPrompts",
        "getNotifications",
        "patchNotificationsById",
        "patchNotificationsBatch",
        "listPsychologistSosEscalations",
        "getPsychologistSosEscalationsById",
        "postPsychologistSosEscalationsByIdAccept",
        "putPsychologistSosEscalationsByIdOutcome",
        "listAdminSosEscalations",
        # M2: chat AI.
        "getChatSessions",
        "postChatSessions",
        "getChatSessionsById",
        "patchChatSessionsById",
        "deleteChatSessionsById",
        "postChatSessionsByIdMessages",
        "postChatSessionsByIdSubmit",
        "postChatSessionsByIdRetract",
        # M2: tự đánh giá.
        "putAssessmentsOpenAnswersByPosition",
        "postAssessments",
        # M3: cổng Tâm lý viên.
        "getPsychologistDashboard",
        "getPsychologistCases",
        "getPsychologistSubmissions",
        "getPsychologistCasesByCaseId",
        "getPsychologistCasesByCaseIdSubmissionsBySubId",
        "postPsychologistCasesByCaseIdSubmissionsBySubIdRead",
        "postPsychologistCasesByCaseIdAdvice",
        "postPsychologistCasesByCaseIdEvaluations",
        "putPsychologistCasesByCaseIdAppointment",
        "putPsychologistCasesByCaseIdPlan",
        "putPsychologistCasesByCaseIdNotes",
        "postPsychologistCasesByCaseIdArchive",
        "postPsychologistEmployeesByIdAssessmentInvitations",
        # M3: phía nhân viên.
        "getEmployeeProgress",
        "postEmployeePlansByPlanIdCheckins",
        # M3: Dashboard Quản lý.
        "getManagerScopes",
        "getManagerDashboardOverview",
        "postManagerDashboardExports",
        # M3: thông báo tức thời.
        "getNotificationsStream",
        # M3: xóa sớm.
        "getAdminErasureRequests",
        "postAdminErasureRequests",
        "patchAdminErasureRequestsById",
        "getPsychologistErasureRequests",
        "postPsychologistErasureRequestsByReqIdExecute",
    }
)


@lru_cache
def _registry() -> Registry[Any]:
    resource = Resource(contents=spec(), specification=DRAFT202012)
    return Registry().with_resource("urn:spec", resource)


@lru_cache
def _paths() -> list[tuple[Any, str]]:
    # Đường dẫn tĩnh trước đường dẫn có tham số, như router thật: `/notifications/batch` không
    # được hiểu là `/notifications/{id}`.
    ordered = sorted(spec()["paths"], key=lambda path: path.count("{"))
    return [(compile_path(path)[0], path) for path in ordered]


def _qualified(node: Any) -> Any:
    """Đổi `#/components/...` thành địa chỉ đầy đủ để validator tìm được."""
    if isinstance(node, dict):
        return {
            key: f"urn:spec{value}" if key == "$ref" else _qualified(value)
            for key, value in node.items()
        }
    return [_qualified(item) for item in node] if isinstance(node, list) else node


def check_response(response: httpx.Response) -> None:
    method, full_path = response.request.method, response.request.url.path
    assert full_path.startswith(API), full_path
    path = full_path.removeprefix(API)
    template = next(
        (t for regex, t in _paths() if regex.match(path) and (method, t) in operations()), None
    )
    assert template is not None, f"{method} {path} không có trong docs/openapi.yaml"
    status = str(response.status_code)
    if status in ANY_OPERATION:
        return
    where = f"{method} {template} -> {status}"
    responses = operations()[(method, template)]["responses"]
    assert status in responses, f"{where}: mã này không có trong docs/openapi.yaml\n{response.text}"
    content = resolve(responses[status]).get("content")
    if content is None:
        assert response.content == b"", f"{where}: phải không có nội dung"
        return
    if "text/event-stream" in content:
        _check_stream(where, operations()[(method, template)], response)
        return
    if "application/json" not in content:
        # Tệp tải về (CSV, PDF): chỉ kiểm đúng loại đã khai báo.
        assert response.headers["content-type"].split(";")[0] in content, where
        return
    errors = _violations(content["application/json"]["schema"], response.json())
    assert not errors, f"{where}: {errors}"


def _violations(schema: dict[str, Any], value: Any) -> list[str]:
    validator = Draft202012Validator(
        _qualified(schema), registry=_registry(), format_checker=FormatChecker()
    )
    return [f"{list(e.absolute_path)}: {e.message}" for e in validator.iter_errors(value)]


def parse_sse(text: str) -> list[tuple[str, Any]]:
    """Tách luồng `text/event-stream` thành các cặp (tên sự kiện, dữ liệu)."""
    events: list[tuple[str, Any]] = []
    for block in text.split("\n\n"):
        if not block.strip():
            continue
        fields = dict(
            line.split(": ", 1) for line in block.splitlines() if not line.startswith(":")
        )
        events.append((fields["event"], json.loads(fields["data"])))
    return events


def _check_stream(where: str, operation: dict[str, Any], response: httpx.Response) -> None:
    """Mỗi sự kiện phải có tên đã khai báo ở `x-sse-events` và đúng schema của nó."""
    assert response.headers["content-type"].startswith("text/event-stream"), where
    assert response.headers.get("cache-control") == "no-store", where
    declared = operation["x-sse-events"]
    for name, data in parse_sse(response.text):
        assert name in declared, f"{where}: sự kiện {name} không được khai báo"
        errors = _violations(declared[name], data)
        assert not errors, f"{where}: sự kiện {name}: {errors}"
