"""Ẩn ô theo k-anonymity và ẩn bù (docs/08 mục 4.1). Hàm thuần, không đụng DB."""

from collections.abc import Iterable, Mapping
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


def reason(people: int, k: int) -> Reason:
    return "BELOW_K_THRESHOLD" if is_small(people, k) else "COMPLEMENTARY_SUPPRESSION"
