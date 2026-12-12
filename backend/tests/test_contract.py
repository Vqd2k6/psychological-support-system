"""Ứng dụng phải đúng với docs/openapi.yaml: endpoint, mã trạng thái, tham số, schema."""

from typing import Any

import pytest
from fastapi import FastAPI

from app.container import Container
from app.core.config import Settings
from app.main import create_app
from tests.spec import ANY_OPERATION, API, MILESTONE_1, operations, resolve


@pytest.fixture(scope="module")
def generated(settings: Settings, container: Container) -> dict[str, Any]:
    app: FastAPI = create_app(settings, container)
    return app.openapi()


def _operations(generated: dict[str, Any]) -> dict[str, tuple[str, str, dict[str, Any]]]:
    return {
        op["operationId"]: (method.upper(), path.removeprefix(API), op)
        for path, item in generated["paths"].items()
        for method, op in item.items()
    }


def _documented() -> dict[str, tuple[str, str, dict[str, Any]]]:
    return {op["operationId"]: (method, path, op) for (method, path), op in operations().items()}


def test_every_milestone_1_operation_exists_and_nothing_else(generated: dict[str, Any]) -> None:
    implemented = _operations(generated)
    assert implemented.keys() == MILESTONE_1
    for name, (method, path, _) in implemented.items():
        assert (method, path) == _documented()[name][:2], name


@pytest.mark.parametrize("name", sorted(MILESTONE_1))
def test_operation_matches_docs(generated: dict[str, Any], name: str) -> None:
    ours, theirs = _operations(generated)[name][2], _documented()[name][2]
    assert set(ours["responses"]) - ANY_OPERATION == set(theirs["responses"]) - ANY_OPERATION
    assert _parameters(ours, generated) == _parameters(theirs, None)
    assert (
        _diff(_schema(ours.get("requestBody"), generated), _schema(theirs.get("requestBody"), None))
        == []
    )
    for status, response in ours["responses"].items():
        if status.startswith("2"):
            documented = resolve(theirs["responses"][status])
            differences = _diff(_schema(response, generated), _schema(documented, None))
            # Giới hạn giá trị của phản hồi do từng phản hồi thật kiểm (tests/spec.py).
            assert [d for d in differences if ": code=None" not in d] == [], status


def _parameters(op: dict[str, Any], document: dict[str, Any] | None) -> dict[str, bool]:
    found = [resolve(p, document) for p in op.get("parameters", [])]
    return {f"{p['in']}:{p['name']}": p.get("required", False) for p in found}


def _schema(holder: dict[str, Any] | None, document: dict[str, Any] | None) -> Any:
    if not holder or "content" not in holder:
        return None
    return {
        media: _shape(content["schema"], document) for media, content in holder["content"].items()
    }


def _shape(schema: dict[str, Any], document: dict[str, Any] | None) -> Any:
    """Rút schema về phần mà client nhìn thấy: tên trường, bắt buộc, kiểu, giá trị cho phép."""
    schema = resolve(schema, document)
    variants = schema.get("anyOf") or schema.get("oneOf")
    if variants:
        shapes = [_shape(v, document) for v in variants]
        merged = sorted({repr(s): s for s in shapes}.values(), key=repr)
        nullable = any(s == {"type": ["null"]} for s in merged)
        rest = [s for s in merged if s != {"type": ["null"]}]
        if len(rest) == 1:
            return _with_null(rest[0]) if nullable else rest[0]
        return {"anyOf": rest, "nullable": nullable}
    if "allOf" in schema:
        result: dict[str, Any] = {"type": ["object"], "properties": {}, "required": set()}
        for part in schema["allOf"]:
            shape = _shape(part, document)
            result["properties"] |= shape.get("properties", {})
            result["required"] |= shape.get("required", set())
        return result
    shape = {}
    kind = schema.get("type")
    if "const" in schema:
        kind, shape["enum"] = kind or _json_type(schema["const"]), [schema["const"]]
    if "enum" in schema:
        values = [v for v in schema["enum"] if v is not None]
        shape["enum"] = sorted(values)
        kind = kind or _json_type(values[0])
    if kind:
        shape["type"] = sorted([kind] if isinstance(kind, str) else kind)
    if "properties" in schema:
        shape["properties"] = {k: _shape(v, document) for k, v in schema["properties"].items()}
        shape["required"] = set(schema.get("required", []))
    if "items" in schema:
        shape["items"] = _shape(schema["items"], document)
    for limit in ("minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems"):
        if limit in schema:
            shape[limit] = schema[limit]
    return shape


def _with_null(shape: dict[str, Any]) -> dict[str, Any]:
    return shape | {"type": sorted({*shape.get("type", []), "null"})}


def _json_type(value: object) -> str:
    return "boolean" if isinstance(value, bool) else "string"


def _diff(ours: Any, theirs: Any, path: str = "") -> list[str]:
    """Liệt kê đúng chỗ khác nhau, vì so cả cây thì thông báo lỗi không đọc được."""
    if isinstance(ours, dict) and isinstance(theirs, dict):
        return [
            line
            for key in sorted(ours.keys() | theirs.keys())
            for line in _diff(ours.get(key), theirs.get(key), f"{path}/{key}")
        ]
    return [] if ours == theirs else [f"{path}: code={ours!r} docs={theirs!r}"]
