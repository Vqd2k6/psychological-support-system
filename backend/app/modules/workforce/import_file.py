"""Đọc tệp CSV hoặc XLSX thành các dòng chữ. Không kiểm tra nghiệp vụ ở đây."""

import csv
import io
import zipfile
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from itertools import islice

import openpyxl
from openpyxl.utils.exceptions import InvalidFileException

from app.core.errors import AppError, Detail, ErrorCode

MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_ROWS = 500
# Tệp XLSX là tệp nén; tệp nhỏ có thể bung ra hàng GB để làm sập máy chủ.
_MAX_UNZIPPED_BYTES = 50 * 1024 * 1024
_MAX_COLUMNS = 50
# Số dòng trống tối đa được bỏ qua, để tệp có hàng triệu dòng trống không làm treo.
_MAX_SCANNED_ROWS = 5_000

COLUMNS = (
    "full_name",
    "email",
    "phone_number",
    "personal_email",
    "department_code",
    "role",
    "primary_psychologist_email",
    "backup_psychologist_email",
    "manager_scope_codes",
)
_REQUIRED_COLUMNS = frozenset(COLUMNS) - {"phone_number", "personal_email", "manager_scope_codes"}


@dataclass(frozen=True, slots=True)
class RawRow:
    """`number` là số dòng trong tệp, tính cả dòng tiêu đề, để người dùng tìm đúng dòng."""

    number: int
    cells: dict[str, str]


def parse(file_name: str, content: bytes) -> list[RawRow]:
    """Hàm đồng bộ và tốn CPU; gọi qua `asyncio.to_thread`."""
    if len(content) > MAX_FILE_BYTES:
        raise AppError(ErrorCode.COMMON_413)
    extension = file_name.rsplit(".", 1)[-1].lower()
    is_zip = content.startswith(b"PK\x03\x04")
    if extension == "xlsx" and is_zip:
        return _to_rows(_read_xlsx(content))
    if extension == "csv" and not is_zip:
        return _to_rows(_read_csv(content))
    detail = Detail("Chỉ nhận tệp CSV hoặc XLSX.", field="file", code="UNSUPPORTED")
    raise AppError(ErrorCode.COMMON_415, [detail])


def _read_csv(content: bytes) -> Iterator[list[str]]:
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise _bad_file("Tệp CSV phải được lưu ở dạng UTF-8.", "NOT_UTF8") from None
    header = text.split("\n", 1)[0]
    # Excel bản tiếng Việt xuất CSV bằng dấu chấm phẩy.
    delimiter = ";" if header.count(";") > header.count(",") else ","
    try:
        yield from csv.reader(io.StringIO(text, newline=""), delimiter=delimiter, strict=True)
    except csv.Error:
        raise _bad_file("Tệp CSV bị lỗi cấu trúc.", "MALFORMED") from None


def _read_xlsx(content: bytes) -> Iterator[list[str]]:
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            if sum(item.file_size for item in archive.infolist()) > _MAX_UNZIPPED_BYTES:
                raise AppError(ErrorCode.COMMON_413)
        workbook = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        sheet = workbook.worksheets[0]
        for row in sheet.iter_rows(max_col=_MAX_COLUMNS, values_only=True):
            yield [_cell(value) for value in row]
    except (zipfile.BadZipFile, InvalidFileException, KeyError, ValueError, IndexError):
        raise _bad_file("Không đọc được tệp XLSX.", "MALFORMED") from None


def _cell(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value)


def _to_rows(lines: Iterable[list[str]]) -> list[RawRow]:
    iterator = enumerate(lines, start=1)
    first = next(iterator, None)
    if first is None:
        raise _bad_file("Tệp không có dữ liệu.", "EMPTY")
    header = [name.strip().lower() for name in first[1]]
    while header and not header[-1]:
        header.pop()
    _check_header(header)
    rows: list[RawRow] = []
    for number, values in islice(iterator, _MAX_SCANNED_ROWS):
        cells = [value.strip() for value in values]
        if not any(cells):
            continue
        if any(cells[len(header) :]):
            message = f"Dòng {number} có nhiều cột hơn dòng tiêu đề."
            raise _bad_file(message, "EXTRA_CELLS", row=number)
        if len(rows) == MAX_ROWS:
            raise _bad_file(f"Mỗi tệp có tối đa {MAX_ROWS} dòng dữ liệu.", "TOO_MANY_ROWS")
        cells += [""] * (len(header) - len(cells))
        padded = dict.fromkeys(COLUMNS, "") | dict(zip(header, cells, strict=False))
        rows.append(RawRow(number, padded))
    if not rows:
        raise _bad_file("Tệp không có dòng dữ liệu nào.", "EMPTY")
    return rows


def _check_header(header: list[str]) -> None:
    missing = sorted(_REQUIRED_COLUMNS - set(header))
    if missing:
        raise _bad_file("Tệp thiếu cột: " + ", ".join(missing) + ".", "MISSING_COLUMN", row=1)
    if len(set(header)) != len(header) or not set(header) <= set(COLUMNS):
        message = "Tệp có cột trùng hoặc cột lạ. Các cột hợp lệ: " + ", ".join(COLUMNS) + "."
        raise _bad_file(message, "UNKNOWN_COLUMN", row=1)


def _bad_file(message: str, code: str, row: int | None = None) -> AppError:
    return AppError(ErrorCode.COMMON_422, [Detail(message, field="file", code=code, row=row)])
