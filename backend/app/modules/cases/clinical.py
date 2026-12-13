"""Cửa riêng để mở hồ sơ cho ca SOS và phiên gửi. Không nằm trong `public.py`.

Chỉ `safety`, `chat`, `assessment` được import (kiểm ở tests/test_architecture.py). Nhờ vậy code
quản trị không có đường nào biết nhân viên nào có hồ sơ.
"""

from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.cases import repository


async def open_or_find_case(
    db: AsyncSession, *, employee_id: UUID, psychologist_id: UUID, year: int
) -> UUID:
    """Hồ sơ đang mở của nhân viên, hoặc tạo mới cho Tâm lý viên chính nếu chưa có (D18).

    Hai yêu cầu cùng lúc không tạo hai hồ sơ: chỉ mục duy nhất một phần chặn lần chèn thứ hai.
    """
    if (existing := await repository.open_case_of(db, employee_id)) is not None:
        return existing
    number = await repository.next_case_number(db)
    await repository.insert_open_case(
        db,
        case_id=uuid4(),
        case_code=f"WW-CASE-{year}-{number:04d}",
        employee_id=employee_id,
        psychologist_id=psychologist_id,
    )
    found = await repository.open_case_of(db, employee_id)
    if found is None:
        raise RuntimeError("Không tìm thấy hồ sơ vừa tạo hoặc hồ sơ đang mở.")
    return found
