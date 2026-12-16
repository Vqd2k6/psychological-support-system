"""Quét mọi route để bắt những điều quên: khai báo quyền, idempotency, phân trang, đường dẫn."""

import re
from collections.abc import Iterator
from typing import Any
from uuid import uuid4

import pytest
from fastapi.routing import APIRoute

from app.core.auth import PUBLIC, Role, declared_access
from app.core.idempotency import _idempotency
from app.main import create_app
from tests.spec import MILESTONES
from tests.support import World, error_code

# Chuyển trạng thái: lặp lại an toàn nên không cần Idempotency-Key.
ACTIONS = {
    "commit",
    "deactivate",
    "reactivate",
    "unlock",
    "accept",
    "submit",
    "retract",
    "read",
    "archive",
    "dashboard-exports",
    "execute",
    # Đếm lượt chơi: gọi lại trong ngày không đếm thêm.
    "plays",
    # Hái lại bông mình đã hái trả về chính nó, không tốn thêm lượt (D51).
    "pick",
}
# Tài nguyên của riêng người gọi: không tồn tại và không phải của mình cùng trả 403, nên ngay cả
# vai trò được phép cũng nhận 403 với id ngẫu nhiên (các test riêng kiểm đúng chủ vẫn vào được).
OWNED = {
    ("POST", "/psychologist/erasure-requests/{reqId}/execute"),
    ("GET", "/psychologist/sos-escalations/{id}"),
    ("POST", "/psychologist/sos-escalations/{id}/accept"),
    ("GET", "/chat/sessions/{id}"),
    ("DELETE", "/chat/sessions/{id}"),
    ("POST", "/chat/sessions/{id}/retract"),
    ("GET", "/psychologist/cases/{caseId}"),
    ("GET", "/psychologist/cases/{caseId}/submissions/{subId}"),
    ("POST", "/psychologist/cases/{caseId}/submissions/{subId}/read"),
    ("POST", "/psychologist/cases/{caseId}/archive"),
}
# Danh sách cố định vài mục cho màn hình SOS, không phân trang. `/notifications` có phân trang
# nhưng bọc thêm `unreadCount` nên không dùng PageEnvelope chung.
UNPAGED = {
    "/public/sos-hotlines",
    # Ngân hàng câu quẻ nhỏ, trình duyệt cần cả bộ để tự chọn câu.
    "/games/fortune/quotes",
    # Một con số, hoặc hoa trên rạn: tối đa 80 bông cố định, giao diện cần cả rạn một lần.
    "/games/secret-garden/stats",
    "/games/secret-garden/reef",
    "/games/dear-little-me/quota",
    "/me",
    "/notifications",
    "/psychologist/dashboard",
    "/employee/progress",
    "/manager/scopes",
    "/manager/dashboard/overview",
    "/notifications/stream",
}


@pytest.fixture(scope="module")
def routes(settings: object, container: object) -> list[APIRoute]:
    app = create_app(settings, container)  # type: ignore[arg-type]
    return [route for route in _flatten(app.routes) if route.include_in_schema]


def _flatten(routes: list[Any]) -> Iterator[APIRoute]:
    """FastAPI giữ router con nguyên vẹn bên trong router cha, nên phải đi xuống từng lớp."""
    for route in routes:
        if isinstance(route, APIRoute):
            yield route
        elif (router := getattr(route, "original_router", None)) is not None:
            yield from _flatten(router.routes)


def test_every_route_declares_access_once(routes: list[APIRoute]) -> None:
    assert len(routes) == len(MILESTONES)
    for route in routes:
        path = route.path
        [access] = declared_access(route)
        if path.startswith("/admin/"):
            assert access == {Role.ADMIN}, path
        elif path.startswith("/psychologist/"):
            assert access == {Role.PSYCHOLOGIST}, path
        elif path.startswith(("/public/", "/auth/")) and path != "/auth/logout":
            assert access == PUBLIC, path
        else:
            assert access != PUBLIC, path


def test_paths_and_idempotency_follow_conventions(routes: list[APIRoute]) -> None:
    for route in routes:
        path = route.path
        assert re.fullmatch(r"(/([a-z]+(-[a-z]+)*|\{[a-zA-Z]+\}))+", path), path
        needs_key = (
            "POST" in route.methods
            and not path.startswith("/auth/")
            and path.rsplit("/", 1)[-1] not in ACTIONS
        )
        has_key = any(d.call is _idempotency for d in route.dependant.dependencies)
        assert has_key == needs_key, path


def test_lists_are_paged(routes: list[APIRoute]) -> None:
    for route in routes:
        path = route.path
        if "GET" in route.methods and not path.endswith("}") and path not in UNPAGED:
            assert "PageEnvelope" in repr(route.response_model), path


async def test_role_matrix(world: World, routes: list[APIRoute]) -> None:
    """4 vai trò và khách × mọi route. Đúng vai trò thì qua được lớp quyền, sai thì 403/401."""
    users = {role: await world.user(role) for role in (Role.ADMIN, Role.PSYCHOLOGIST, Role.MANAGER)}
    users[Role.EMPLOYEE] = await world.employee()
    for route in routes:
        [access] = declared_access(route)
        [method] = route.methods
        path = route.path.replace("{key}", "khong-co")
        path = re.sub(r"\{[a-zA-Z]+\}", str(uuid4()), path)
        guest = await world.anonymous().request(method, path)
        assert (guest.status_code == 401) == (access != PUBLIC), (method, path)
        # Luồng SSE không bao giờ kết thúc; quyền của người đã đăng nhập được kiểm ở test_stream.
        if access == PUBLIC or route.path == "/notifications/stream":
            continue
        for role, user in users.items():
            client = await world.login_as(user)
            response = await client.request(method, path)
            denied = response.status_code in {401, 403}
            if (method, route.path) in OWNED and role in access:
                assert response.status_code == 403, (role, method, path)
                continue
            assert denied == (role not in access), (role, method, path, response.status_code)


async def test_unknown_path_and_method_use_the_error_envelope(world: World) -> None:
    client = world.anonymous()
    client.check = False
    missing = await client.get("/khong-co")
    assert (missing.status_code, error_code(missing)) == (404, "ERR-COMMON-404")
    wrong = await client.delete("/auth/login")
    assert (wrong.status_code, error_code(wrong)) == (405, "ERR-COMMON-405")
