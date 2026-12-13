"""Ẩn ô theo k-anonymity và ẩn bù (docs/08 mục 4.1). Hàm thuần, không đụng DB."""

from collections.abc import Collection, Iterable, Mapping
from typing import Final, Literal

BELOW_K = "BELOW_K_THRESHOLD"
COMPLEMENTARY = "COMPLEMENTARY_SUPPRESSION"
# Nhãn cố định trong hợp đồng API. Ô bị ẩn mà thật ra có từ 5 người trở lên thì không ghi "<5".
FEW: Final = "<5"
HIDDEN: Final = "Ẩn bảo mật"

type Reason = Literal["BELOW_K_THRESHOLD", "COMPLEMENTARY_SUPPRESSION"]
type Masked = int | Literal["<5", "Ẩn bảo mật"]


def is_small(people: int, k: int) -> bool:
    """Ô bằng 0 không chỉ ra ai nên vẫn hiện."""
    return 0 < people < k


def mask(value: int, people: int, hidden: bool) -> Masked:
    """`people` là số nhân viên duy nhất đứng sau con số `value`."""
    if not hidden:
        return value
    return FEW if 0 < people < 5 else HIDDEN


def hidden_in_series(counts: Mapping[str, int], k: int, already: Iterable[str]) -> set[str]:
    """Ô phải ẩn trong một dãy phân bổ.

    Chỉ một ô bị ẩn thì lấy tổng trừ các ô còn lại là ra, nên ẩn thêm ô nhỏ nhất khác 0.
    """
    hidden = {code for code, people in counts.items() if is_small(people, k)}
    hidden |= set(already) & counts.keys()
    if len(hidden) == 1:
        others = [
            (people, position, code)
            for position, (code, people) in enumerate(counts.items())
            if code not in hidden and people > 0
        ]
        if others:
            hidden.add(min(others)[2])
    return hidden


def hidden_in_sum(
    total_hidden: bool,
    parts: Mapping[str, int],
    hidden: Collection[str],
    rest: int,
    k: int,
) -> tuple[bool, str | None]:
    """Phép cộng giữa các phạm vi: tổng = các phạm vi con + phần không thuộc phạm vi nào.

    Trả (có phải ẩn thêm tổng không, phạm vi con cần ẩn thêm). `rest` không hiển thị ở đâu, nên che
    được cho một ô con đã ẩn, và chỉ cần được che khi chính nó nhỏ hơn k.
    """
    covered = sum(1 for part in parts if part in hidden)
    if total_hidden:
        # Tổng đã ẩn thì không được cộng các phần lại mà ra.
        safe = covered > 0 or rest > 0
    elif covered == 0:
        safe = not is_small(rest, k)
    else:
        safe = covered + (rest > 0) >= 2
    if safe:
        return False, None
    shown = [(people, part) for part, people in parts.items() if part not in hidden and people > 0]
    if shown:
        return False, min(shown)[1]
    return not total_hidden, None


def reason(people: int, k: int) -> Reason:
    return "BELOW_K_THRESHOLD" if is_small(people, k) else "COMPLEMENTARY_SUPPRESSION"
