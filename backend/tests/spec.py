"""Đọc docs/openapi.yaml và so phản hồi thật với nó."""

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


# Các endpoint phải có mặt ở M1. Endpoint của mốc sau chưa có schema chi tiết trong tài liệu.
MILESTONE_1 = frozenset(
    {
        "getPublicSosHotlines",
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
    }
)


@lru_cache
def _registry() -> Registry[Any]:
    resource = Resource(contents=spec(), specification=DRAFT202012)
    return Registry().with_resource("urn:spec", resource)


@lru_cache
def _paths() -> list[tuple[Any, str]]:
    return [(compile_path(path)[0], path) for path in spec()["paths"]]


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
    schema = _qualified(content["application/json"]["schema"])
    validator = Draft202012Validator(schema, registry=_registry(), format_checker=FormatChecker())
    errors = [
        f"{list(e.absolute_path)}: {e.message}" for e in validator.iter_errors(response.json())
    ]
    assert not errors, f"{where}: {errors}"
