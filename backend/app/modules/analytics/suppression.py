"""Ẩn ô theo k-anonymity và ẩn bù (docs/08 mục 4.1). Hàm thuần, không đụng DB."""

import math
from collections.abc import Collection, Iterable, Mapping, Sequence
from typing import Final, Literal

BELOW_K = "BELOW_K_THRESHOLD"
COMPLEMENTARY = "COMPLEMENTARY_SUPPRESSION"
# Nhãn cố định trong hợp đồng API. Ô bị ẩn mà thật ra có từ 5 người trở lên thì không ghi "<5".
FEW: Final = "<5"
HIDDEN: Final = "Ẩn bảo mật"

type Reason = Literal["BELOW_K_THRESHOLD", "COMPLEMENTARY_SUPPRESSION"]
type Masked = int | Literal["<5", "Ẩn bảo mật"]
# Khoảng số nguyên [thấp, cao]; cao có thể là vô cùng.
type Span = tuple[float, float]
_ENDLESS = math.inf
_HIDDEN_SPANS: Final[list[Span]] = [(0, 0), (5, _ENDLESS)]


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


def span_of(labels: Collection[Masked], *, capped: bool) -> list[Span]:
    """Các giá trị có thể của tổng các ô bị ẩn, chỉ suy từ nhãn.

    "<5" là 1 đến 4. "Ẩn bảo mật" là từ 5 trở lên, hoặc 0: ô ẩn ở một tháng thì ẩn ở cả quý, kể cả
    tháng không có ai. `capped`: con số chính là số người; với số lượt, "<5" chỉ nói về số người nên
    không chặn trên.
    """
    few: list[Span] = [(1, 4 if capped else _ENDLESS)]
    total: list[Span] = [(0, 0)]
    for label in labels:
        own = few if label == FEW else _HIDDEN_SPANS
        total = _merge([(a + c, b + d) for a, b in total for c, d in own])
    return total


def pinned(labels: Sequence[Masked], total: Sequence[Span], *, capped: bool) -> bool:
    """Biết tổng các ô bị ẩn thuộc `total`: có ô nào bị đoán ra đúng một giá trị khác 0 không.

    Ví dụ hai ô "<5" có tổng 2 thì cả hai là 1; một ô "<5" và một ô "Ẩn bảo mật" có tổng 6 thì là 1
    và 5 (NFR-SEC-04). Biết một ô bằng 0 thì không lộ ai.
    """
    for index, label in enumerate(labels):
        own = span_of([label], capped=capped)
        others = span_of([*labels[:index], *labels[index + 1 :]], capped=capped)
        found = _merge(
            [
                (max(a, low - d), min(b, high - c))
                for a, b in own
                for low, high in total
                for c, d in others
                if max(a, low - d) <= min(b, high - c)
            ]
        )
        if len(found) == 1 and found[0][0] == found[0][1] > 0:
            return True
    return False


def _merge(spans: list[Span]) -> list[Span]:
    merged: list[Span] = []
    for low, high in sorted(spans):
        if merged and low <= merged[-1][1] + 1:
            merged[-1] = (merged[-1][0], max(merged[-1][1], high))
        else:
            merged.append((low, high))
    return merged


def reason(people: int, k: int) -> Reason:
    return "BELOW_K_THRESHOLD" if is_small(people, k) else "COMPLEMENTARY_SUPPRESSION"
