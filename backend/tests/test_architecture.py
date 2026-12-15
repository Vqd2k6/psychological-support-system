"""Ranh giới module (docs/10 mục 2) và mã lỗi (docs/07 mục 4)."""

import ast
import re
from collections.abc import Iterator
from pathlib import Path

from app.core.errors import ErrorCode
from tests.spec import DOCS

APP = Path(__file__).parents[1] / "app"
# Các file lắp ráp ứng dụng được phép nhìn vào bên trong, mỗi file đúng một loại.
COMPOSITION = {"app/main.py": "router", "app/models.py": "models"}
# Ngoại lệ có tên: hồ sơ lâm sàng chỉ các module đọc ghi tâm lý mới được mở (docs/10 mục 3).
RESTRICTED = {
    "app.modules.cases.clinical": {
        "app.modules.safety",
        "app.modules.chat",
        "app.modules.assessment",
        "app.modules.care",
    }
}


def _imported_modules(path: Path) -> Iterator[str]:
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Import):
            yield from (alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            yield node.module
            yield from (f"{node.module}.{alias.name}" for alias in node.names)


def test_modules_are_entered_only_through_public() -> None:
    internals = {
        ".".join(("app", *path.relative_to(APP).with_suffix("").parts)): path.stem
        for path in (APP / "modules").glob("*/*.py")
        if path.stem not in {"__init__", "public"}
    }
    violations = []
    for path in APP.rglob("*.py"):
        name = str(path.relative_to(APP.parent))
        owner = ".".join(path.relative_to(APP.parent).parts[:3])
        for target in _imported_modules(path):
            kind = internals.get(target)
            same_module = target.startswith(f"{owner}.") and owner.startswith("app.modules.")
            if target in RESTRICTED:
                if owner not in RESTRICTED[target] and owner != "app.modules.cases":
                    violations.append(f"{name} -> {target}")
                continue
            if kind and not same_module and COMPOSITION.get(name) != kind:
                violations.append(f"{name} -> {target}")
    assert violations == []


def test_only_core_turns_errors_into_http() -> None:
    offenders = [
        str(path.relative_to(APP))
        for path in (APP / "modules").rglob("*.py")
        if re.search(r"\bHTTPException\b|\bJSONResponse\b", path.read_text())
    ]
    assert offenders == []


def test_error_catalogue_matches_docs() -> None:
    text = (DOCS / "07_Screen_Spec_Va_API_Contract.md").read_text()
    rows = re.findall(
        r'^\| `(ERR-(?:AUTH|ADM|CHAT|SOS|CASE|MGR|ERA|GAME)-\d+)` \| `(\d+)` \|.*\*"(.+?)"\*',
        text,
        re.M,
    )
    documented = {code: (int(status), message) for code, status, message in rows}
    implemented = {
        e.code: (e.status, e.message) for e in ErrorCode if not e.code.startswith("ERR-COMMON")
    }
    assert implemented.keys() == documented.keys()
    for code, (status, message) in implemented.items():
        assert documented[code][0] == status, code
        # Chỗ điền số phút được tài liệu viết theo cách khác.
        expected = re.sub(r"[\[{].*?[\]}]", "*", documented[code][1])
        assert re.sub(r"\{.*?\}", "*", message) == expected, code
