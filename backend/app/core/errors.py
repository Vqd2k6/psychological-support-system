"""Danh mục mã lỗi và cách đổi lỗi sang envelope chuẩn. Câu thông báo lấy từ docs/07 mục 4."""

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, NotRequired, TypedDict
from uuid import UUID

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from redis.exceptions import RedisError
from sqlalchemy.exc import DBAPIError, InterfaceError, OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeoutError
from starlette.exceptions import HTTPException

from app.core.logging import get_logger

log = get_logger(__name__)


class ErrorCode(Enum):
    """Mã lỗi → (HTTP status, thông báo)."""

    COMMON_400 = ("ERR-COMMON-400", 400, "Yêu cầu không hợp lệ.")
    COMMON_401 = ("ERR-COMMON-401", 401, "Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.")
    COMMON_403 = ("ERR-COMMON-403", 403, "Bạn không có quyền thực hiện thao tác này.")
    COMMON_404 = ("ERR-COMMON-404", 404, "Không tìm thấy dữ liệu.")
    COMMON_405 = ("ERR-COMMON-405", 405, "Phương thức không được hỗ trợ.")
    COMMON_409 = ("ERR-COMMON-409", 409, "Dữ liệu đã thay đổi hoặc bị trùng.")
    COMMON_413 = ("ERR-COMMON-413", 413, "Tệp hoặc nội dung gửi lên quá lớn.")
    COMMON_415 = ("ERR-COMMON-415", 415, "Định dạng tệp không được hỗ trợ.")
    COMMON_422 = ("ERR-COMMON-422", 422, "Dữ liệu chưa hợp lệ.")
    COMMON_429 = ("ERR-COMMON-429", 429, "Bạn thao tác hơi nhanh. Vui lòng thử lại sau ít phút.")
    COMMON_500 = ("ERR-COMMON-500", 500, "Hệ thống gặp sự cố. Vui lòng thử lại sau.")
    COMMON_503 = ("ERR-COMMON-503", 503, "Hệ thống đang tạm gián đoạn. Vui lòng thử lại sau.")

    AUTH_001 = (
        "ERR-AUTH-001",
        401,
        "Thư điện tử hoặc mật khẩu chưa đúng cho khu vực này.",
    )
    AUTH_002 = (
        "ERR-AUTH-002",
        423,
        "Tài khoản tạm khóa 15 phút để bảo vệ an toàn. Vui lòng thử lại sau {minutes} phút.",
    )
    AUTH_003 = (
        "ERR-AUTH-003",
        400,
        "Mã mời không hợp lệ, đã được sử dụng hoặc đã hết hạn. "
        "Vui lòng liên hệ quản trị hoặc tâm lý viên để cấp mã mới.",
    )
    AUTH_004 = (
        "ERR-AUTH-004",
        422,
        "Bạn cần đặt mật khẩu tối thiểu 12 ký tự và đồng ý với điều khoản bảo mật.",
    )
    AUTH_005 = (
        "ERR-AUTH-005",
        422,
        "Vai trò hoặc người phụ trách chưa hợp lệ. Vui lòng kiểm tra lại các mục được đánh dấu.",
    )
    AUTH_006 = (
        "ERR-AUTH-006",
        409,
        "Vui lòng chuyển giao toàn bộ phần việc của Tâm lý viên này trước khi khóa tài khoản.",
    )
    AUTH_007 = (
        "ERR-AUTH-007",
        400,
        "Liên kết đặt lại mật khẩu không còn hiệu lực. Vui lòng yêu cầu liên kết mới.",
    )
    AUTH_008 = ("ERR-AUTH-008", 422, "Mật khẩu hiện tại chưa đúng.")

    ADM_001 = ("ERR-ADM-001", 409, "Email này đã có tài khoản trong hệ thống.")
    ADM_002 = (
        "ERR-ADM-002",
        409,
        "Không thể thực hiện với trạng thái hiện tại của tài khoản.",
    )
    ADM_003 = ("ERR-ADM-003", 409, "Hệ thống cần ít nhất một Quản trị đang hoạt động.")
    ADM_004 = (
        "ERR-ADM-004",
        409,
        "Tài khoản này đã kích hoạt hoặc đã khóa nên không cần mã mời.",
    )
    ADM_005 = (
        "ERR-ADM-005",
        409,
        "Danh sách cần được kiểm tra lại. Vui lòng tải tệp lên lần nữa.",
    )
    ADM_006 = (
        "ERR-ADM-006",
        409,
        "Cần chọn thêm người thay vào vai còn lại cho các nhân viên được liệt kê.",
    )
    ADM_007 = ("ERR-ADM-007", 409, "Mã này đã được sử dụng.")
    ADM_008 = (
        "ERR-ADM-008",
        409,
        "Vui lòng chuyển nhân sự hoặc phòng ban sang nơi khác trước.",
    )
    ADM_009 = ("ERR-ADM-009", 409, "Tham số này do đội kỹ thuật quản lý.")
    ADM_010 = ("ERR-ADM-010", 409, "Phải còn ít nhất một đường dây nóng đang bật.")
    ADM_011 = (
        "ERR-ADM-011",
        409,
        "Từ này giúp phát hiện nguy cơ an toàn. Hãy xác nhận nếu bạn chắc chắn muốn thay đổi.",
    )

    CHAT_002 = (
        "ERR-CHAT-002",
        422,
        "Phiên trò chuyện này đã đủ dài (50 lượt). "
        "Bạn có thể lưu lại, gửi cho Tâm lý viên hoặc mở phiên mới nhé.",
    )
    CHAT_003 = (
        "ERR-CHAT-003",
        409,
        "Phiên trò chuyện đã gửi cho Tâm lý viên không thể xóa trực tiếp.",
    )
    CHAT_004 = (
        "ERR-CHAT-004",
        409,
        "Không thể thu hồi phiên đã được Tâm lý viên tiếp nhận hoặc phiên cảnh báo an toàn.",
    )
    CHAT_005 = (
        "ERR-CHAT-005",
        409,
        "Phiên này đã được gửi đi nên bạn không chỉnh sửa hoặc nhắn tiếp được. "
        "Bạn có thể mở phiên mới nhé.",
    )
    CHAT_006 = (
        "ERR-CHAT-006",
        409,
        "Phiên đang xử lý, bạn đợi một chút rồi thử lại nhé.",
    )

    SOS_001 = ("ERR-SOS-001", 409, "Ca này đã được một Tâm lý viên khác tiếp nhận.")
    SOS_002 = ("ERR-SOS-002", 409, "Ca này đã có kết luận khác.")

    CASE_001 = (
        "ERR-CASE-001",
        422,
        "Vui lòng hoàn tất ít nhất 01 Phiếu Đánh giá chuẩn hóa trước khi lưu trữ hồ sơ.",
    )
    CASE_002 = (
        "ERR-CASE-002",
        409,
        "Hồ sơ này đã đóng ở chế độ chỉ đọc và không thể chỉnh sửa.",
    )
    CASE_003 = ("ERR-CASE-003", 422, "Hồ sơ chưa đủ điều kiện cho thao tác này.")
    CASE_004 = ("ERR-CASE-004", 409, "Nhân viên này chưa thể nhận lời mời.")

    GAME_001 = (
        "ERR-GAME-001",
        403,
        "Vui lòng xác nhận đồng thuận xử lý ảnh trước khi dùng tính năng AI, "
        "hoặc chọn tự tải 2 ảnh thủ công.",
    )
    GAME_002 = (
        "ERR-GAME-002",
        429,
        "Bạn đã dùng hết 3 lượt tạo ảnh AI hôm nay. "
        "Bạn vẫn có thể tự tải ảnh ngày bé thủ công hoặc quay lại vào ngày mai.",
    )
    GAME_003 = (
        "ERR-GAME-003",
        503,
        "Dịch vụ tạo ảnh tạm thời bận. Lượt sử dụng của bạn không bị trừ; "
        "bạn có thể thử lại hoặc tự tải 2 ảnh thủ công.",
    )
    GAME_004 = (
        "ERR-GAME-004",
        429,
        "Bạn đã đạt giới hạn chia sẻ hôm nay (hoặc đã gửi lời đáp cho bông hoa này). "
        "Hẹn gặp lại bạn vào ngày mai nhé!",
    )
    GAME_005 = ("ERR-GAME-005", 403, "Tính năng báo cáo tạm thời không khả dụng.")
    GAME_006 = (
        "ERR-GAME-006",
        422,
        "Lời nhắn có chứa từ ngữ chưa phù hợp, bạn điều chỉnh lại một chút nhé!",
    )
    GAME_007 = (
        "ERR-GAME-007",
        422,
        "Có vẻ bạn đang trải qua khoảng thời gian khó khăn. "
        "Hãy hít thở sâu và chia sẻ với người thân hoặc chuyên gia nhé!",
    )
    GAME_008 = (
        "ERR-GAME-008",
        422,
        "Chưa tạo được ảnh từ tấm này. Lượt sử dụng của bạn không bị trừ; "
        "bạn thử ảnh khác hoặc tự tải 2 ảnh thủ công nhé.",
    )
    GAME_009 = (
        "ERR-GAME-009",
        409,
        "Nội dung đồng thuận vừa được cập nhật. Bạn đọc lại và xác nhận giúp nhé.",
    )
    GAME_010 = ("ERR-GAME-010", 409, "Mỗi nhóm quẻ cần còn ít nhất một câu đang bật.")

    ERA_001 = ("ERR-ERA-001", 409, "Yêu cầu này đã được xử lý xong.")
    ERA_002 = ("ERR-ERA-002", 409, "Không thể tạo yêu cầu xóa sớm cho người này lúc này.")
    ERA_003 = (
        "ERR-ERA-003",
        409,
        "Người này còn một ca an toàn chưa có kết luận. Vui lòng xử lý ca đó trước.",
    )

    MGR_001 = (
        "ERR-MGR-001",
        422,
        "Để bảo vệ quyền riêng tư, thống kê theo Phòng ban/Khối chỉ hỗ trợ "
        "kỳ Tháng hoặc Quý theo lịch.",
    )

    def __init__(self, code: str, status: int, message: str) -> None:
        self.code = code
        self.status = status
        self.message = message


@dataclass(frozen=True, slots=True)
class Detail:
    """Một mục lỗi trong `details`. Không bao giờ chép lại giá trị người dùng gửi lên."""

    message: str
    field: str | None = None
    row: int | None = None
    id: UUID | None = None
    code: str | None = None

    def to_json(self) -> dict[str, Any]:
        raw = {
            "field": self.field,
            "row": self.row,
            "id": str(self.id) if self.id else None,
            "code": self.code,
            "message": self.message,
        }
        return {key: value for key, value in raw.items() if value is not None}


@dataclass(eq=False)
class AppError(Exception):
    """Lỗi nghiệp vụ. Service ném lỗi này; chỉ `core` mới đổi nó sang HTTP."""

    error: ErrorCode
    details: Sequence[Detail] = ()
    headers: Mapping[str, str] = field(default_factory=dict)
    params: Mapping[str, object] = field(default_factory=dict)

    def __str__(self) -> str:
        return self.error.code


class ErrorDetail(TypedDict):
    """Dạng JSON của `Detail`. Trường không dùng thì vắng mặt, không phải null."""

    message: str
    field: NotRequired[str]
    row: NotRequired[int]
    id: NotRequired[UUID]
    code: NotRequired[str]


class ErrorBody(BaseModel):
    code: str
    message: str
    details: list[ErrorDetail] | None = None


class ErrorResponse(BaseModel):
    error: ErrorBody


def error_responses(*statuses: int) -> dict[int | str, dict[str, Any]]:
    """Khai báo các mã lỗi của một route để OpenAPI khớp với docs/openapi.yaml."""
    return {status: {"model": ErrorResponse} for status in statuses}


def error_json(
    error: ErrorCode,
    details: Sequence[Detail] = (),
    headers: Mapping[str, str] | None = None,
    params: Mapping[str, object] | None = None,
) -> JSONResponse:
    body: dict[str, Any] = {
        "code": error.code,
        "message": error.message.format(**params) if params else error.message,
        "details": [detail.to_json() for detail in details],
    }
    return JSONResponse({"error": body}, status_code=error.status, headers=dict(headers or {}))


# Khi dữ liệu gửi lên sai, một số route cần mã lỗi riêng thay cho ERR-COMMON-422.
_VALIDATION_CODE_ATTR = "__validation_error_code__"


def validation_error_code[F: Callable[..., Any]](
    error: ErrorCode, *fields: str
) -> Callable[[F], F]:
    """Dùng `error` khi một trong các trường này sai."""

    def mark(endpoint: F) -> F:
        setattr(endpoint, _VALIDATION_CODE_ATTR, (error, frozenset(fields)))
        return endpoint

    return mark


_PYDANTIC_MESSAGES = {
    "missing": "Trường này là bắt buộc.",
    "extra_forbidden": "Trường này không được hỗ trợ.",
    "string_too_short": "Nội dung quá ngắn (tối thiểu {min_length} ký tự).",
    "string_too_long": "Nội dung quá dài (tối đa {max_length} ký tự).",
    "too_short": "Cần ít nhất {min_length} mục.",
    "too_long": "Tối đa {max_length} mục.",
    "enum": "Giá trị không nằm trong danh sách cho phép.",
    "literal_error": "Giá trị không nằm trong danh sách cho phép.",
    "greater_than_equal": "Giá trị phải từ {ge} trở lên.",
    "less_than_equal": "Giá trị phải từ {le} trở xuống.",
    "uuid_parsing": "Mã định danh không hợp lệ.",
    "uuid_type": "Mã định danh không hợp lệ.",
    "string_pattern_mismatch": "Giá trị không đúng định dạng.",
}


def detail_from_pydantic(error: Mapping[str, Any], *, skip_location: bool = False) -> Detail:
    kind = str(error["type"])
    location = [str(part) for part in error["loc"]]
    if skip_location:
        location = location[1:]
    if kind == "value_error" and "email address" in str(error.get("msg", "")):
        message = "Email không đúng định dạng."
    elif kind == "app_value":
        message = str(error["msg"])
    else:
        template = _PYDANTIC_MESSAGES.get(kind, "Giá trị không hợp lệ.")
        message = template.format(**error.get("ctx", {}))
    return Detail(message=message, field=".".join(location) or None, code=kind.upper())


def _handle_app_error(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, AppError)  # noqa: S101
    return error_json(exc.error, exc.details, exc.headers, exc.params)


def _handle_validation(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RequestValidationError)  # noqa: S101
    errors = exc.errors()
    if any(e["type"] == "json_invalid" for e in errors):
        return error_json(ErrorCode.COMMON_400, [Detail("Nội dung JSON không đọc được.")])
    if any(e["loc"][0] == "header" for e in errors):
        detail = Detail(
            "Cần header Idempotency-Key là một UUID.", field="Idempotency-Key", code="MISSING"
        )
        return error_json(ErrorCode.COMMON_400, [detail])
    details = [detail_from_pydantic(e, skip_location=True) for e in errors]
    special: tuple[ErrorCode, frozenset[str]] | None = getattr(
        request.scope.get("endpoint"), _VALIDATION_CODE_ATTR, None
    )
    if special and any(detail.field in special[1] for detail in details):
        return error_json(special[0], details)
    return error_json(ErrorCode.COMMON_422, details)


_BY_STATUS = {e.status: e for e in ErrorCode if e.name.startswith("COMMON_")}


def _handle_http(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, HTTPException)  # noqa: S101
    fallback = ErrorCode.COMMON_500 if exc.status_code >= 500 else ErrorCode.COMMON_400
    return error_json(_BY_STATUS.get(exc.status_code, fallback), headers=exc.headers)


def _handle_dependency_down(_: Request, exc: Exception) -> JSONResponse:
    log.error("dependency_unavailable", extra={"error_type": type(exc).__name__})
    return error_json(ErrorCode.COMMON_503, headers={"Retry-After": "5"})


# Hai giao dịch khóa chéo nhau hoặc chờ khóa quá lâu: chưa có gì được ghi, thử lại là được.
_RETRYABLE_SQLSTATES = frozenset({"40001", "40P01", "55P03", "57014"})


def _handle_db_error(request: Request, exc: Exception) -> JSONResponse:
    if isinstance(exc, DBAPIError) and (
        exc.connection_invalidated or getattr(exc.orig, "sqlstate", None) in _RETRYABLE_SQLSTATES
    ):
        return _handle_dependency_down(request, exc)
    raise exc


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, _handle_app_error)
    app.add_exception_handler(RequestValidationError, _handle_validation)
    app.add_exception_handler(HTTPException, _handle_http)
    for kind in (RedisError, OperationalError, InterfaceError, PoolTimeoutError, OSError):
        app.add_exception_handler(kind, _handle_dependency_down)
    app.add_exception_handler(DBAPIError, _handle_db_error)
