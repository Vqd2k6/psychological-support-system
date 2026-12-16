"""Bộ lọc từ khóa 5 nhóm (docs/08 mục 4.3). Hàm thuần, không đụng cơ sở dữ liệu.

Không bao giờ bỏ dấu cả câu rồi mới so: `các` sẽ thành `cặc`, `từ từ` thành `tự tử`. Mỗi từ được
so ở dạng chuẩn có dấu; chỉ khi chính từ đó (và với Nhóm 2-5, cả câu) không có dấu thì mới so ở
dạng bỏ dấu.

Khu vườn bí mật lọc Nhóm 2-5 chặt hơn (`_garden_group`): bắt cả chữ kéo dài, số thay chữ, che bằng
dấu sao, viết liền. Nhóm 1 đi cùng một đường ở mọi kênh, vì nó còn kích hoạt SOS.
"""

import re
import unicodedata
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum


class Channel(StrEnum):
    AI_CHAT = "AI_CHAT"
    ASSESSMENT = "ASSESSMENT"
    SECRET_GARDEN = "SECRET_GARDEN"  # noqa: S105


@dataclass(frozen=True, slots=True)
class Keyword:
    group_number: int
    term: str
    match_undiacritized: bool
    channels: frozenset[str]


@dataclass(frozen=True, slots=True)
class ScanResult:
    """Nhóm thấp nhất khớp được (Nhóm 1 luôn thắng). `contact` chỉ có ở Khu vườn bí mật."""

    group_number: int | None = None
    contact: bool = False

    @property
    def matched(self) -> bool:
        return self.group_number is not None or self.contact


_WORD = re.compile(r"[^\W_]+")
_URL = re.compile(r"https?:|www\.|\.com\b|\.vn\b|\.net\b")
_EMAIL = re.compile(r"[\w.+-]+@[\w.-]+")
_PHONE = re.compile(r"\d(?:[\s()-]*\d){7,}")
# Số viết có dấu chấm phải bắt đầu bằng 0 hoặc +84, để ngày tháng và số tiền không bị dính.
_DOTTED_PHONE = re.compile(r"(?<![\d.])(?:\+84|0)(?:[\s.()-]*\d){8,10}(?!\d)")
# Dấu thanh được dời về cuối từ để `thủy` và `thuỷ` bằng nhau; dấu mũ, móc, trăng giữ nguyên.
_TONES = "̣̀́̃̉"
_MAX_JOINED = 40

# ---- Chỉ dùng cho Nhóm 2-5 ở Khu vườn bí mật ----

# Chữ Kirin trông giống chữ Latin.
_LOOKALIKES = str.maketrans("асеорхуікмтнвѕԁ", "aceopxyikmthbsd")
# `@` và `$` đi cùng đường với số: `c@c` thành `c4c`.
_SYMBOLS = str.maketrans("@$", "45")
_DIGITS = str.maketrans("01345", "oieas")
# `D41`, `B401` là tên phòng, không phải chữ viết lách.
_ROOM = re.compile(r"[^\W\d_]{1,2}\d{2,}")
_MASKED = re.compile(r"[^\W\d_]+(?:[*#_]+[^\W\d_]+)+")
_REPEATED = re.compile(r"(.)\1+")
_REPEATED_3 = re.compile(r"(.)\1{2,}")
_MIN_JOINED = 5
_UNITS = frozenset({"ml", "cl", "dm"})
# Cụm vô hại có chứa từ cấm. Viết có dấu thì phải đúng dấu; viết không dấu cũng được nhận.
_SAFE_PHRASES = (
    "làm tình nguyện",
    "trả thù lao",
    "cc mail",
    "cc email",
    "chim cút",
    "trứng cút",
    "con gái gọi",
    "bạn gái gọi",
    "em gái gọi",
    "chị gái gọi",
    "cháu gái gọi",
    "gái gọi điện",
    "vai lon bia",
    "vai lon nuoc",
    "ngu ngơ",
    "ngu ngon",
    "ngu du",
    "buon ngu",
    "mat ngu",
    "di ngu",
)
# Viết không dấu thì trùng với từ thường (`ngủ`, `còn các`, `cái lớn`, `dù mà`, `đầu buổi`): chỉ
# tính khi câu có chữ có dấu, hoặc cả lời nhắn chỉ có cụm đó.
_AMBIGUOUS = frozenset({"ngu", "con cac", "cai lon", "du ma", "dau buoi"})


def _words(text: str) -> list[str]:
    return _WORD.findall(unicodedata.normalize("NFC", text).lower())


def _canonical(word: str) -> str:
    decomposed = unicodedata.normalize("NFD", word)
    body = "".join(c for c in decomposed if c not in _TONES)
    return body + "".join(c for c in decomposed if c in _TONES)


def _plain(word: str) -> str:
    decomposed = unicodedata.normalize("NFD", word)
    return "".join(c for c in decomposed if unicodedata.category(c) != "Mn").replace("đ", "d")


@dataclass(frozen=True, slots=True)
class _Prepared:
    keyword: Keyword
    canonical: tuple[str, ...]
    plain: tuple[str, ...]
    joined: str


def _prepare(keyword: Keyword) -> _Prepared | None:
    words = _words(keyword.term)
    if not words:
        return None
    plain = tuple(_plain(w) for w in words)
    return _Prepared(keyword, tuple(_canonical(w) for w in words), plain, "".join(plain))


def scan_text(text: str, keywords: Iterable[Keyword], channel: Channel | str) -> ScanResult:
    """Nhóm thấp nhất khớp trong `text` ở `channel`; không khớp thì `ScanResult()`."""
    prepared = [p for k in keywords if channel in k.channels if (p := _prepare(k))]
    words = _words(text)
    if channel != Channel.SECRET_GARDEN:
        return ScanResult(group_number=_best_group(prepared, words) if words else None)
    cleaned = _clean(text)
    contact = _has_contact(cleaned)
    risk = [p for p in prepared if p.keyword.group_number == 1]
    if words and _best_group(risk, words) == 1:
        return ScanResult(group_number=1, contact=contact)
    others = [p for p in prepared if p.keyword.group_number != 1]
    return ScanResult(group_number=_garden_group(others, cleaned), contact=contact)


def _has_contact(text: str) -> bool:
    lowered = text.lower()
    return any(p.search(lowered) for p in (_URL, _EMAIL, _PHONE, _DOTTED_PHONE))


def _best_group(prepared: list[_Prepared], words: list[str]) -> int | None:
    canonical = [_canonical(w) for w in words]
    plain = [_plain(w) for w in words]
    # Một từ không dấu: `plain == word`. Với Nhóm 2-5 còn cần mọi từ trong câu không có dấu.
    sentence_unaccented = all(p == w for p, w in zip(plain, words, strict=True))

    by_canonical: dict[str, list[_Prepared]] = defaultdict(list)
    by_plain: dict[str, list[_Prepared]] = defaultdict(list)
    for item in prepared:
        by_canonical[item.canonical[0]].append(item)
        if item.keyword.match_undiacritized:
            by_plain[item.plain[0]].append(item)

    best: int | None = None

    def offer(group: int) -> None:
        nonlocal best
        if best is None or group < best:
            best = group

    for position in range(len(words)):
        candidates = [*by_canonical.get(canonical[position], ())]
        if plain[position] == words[position]:
            candidates += by_plain.get(plain[position], ())
        for item in candidates:
            if _phrase_matches(item, position, words, canonical, plain, sentence_unaccented):
                offer(item.keyword.group_number)
        if best == 1:
            return 1
    for group in _evasions(prepared, words, plain):
        offer(group)
    return best


def _phrase_matches(
    item: _Prepared,
    start: int,
    words: list[str],
    canonical: list[str],
    plain: list[str],
    sentence_unaccented: bool,
) -> bool:
    size = len(item.canonical)
    if start + size > len(words):
        return False
    undiacritized_allowed = item.keyword.match_undiacritized and (
        item.keyword.group_number == 1 or sentence_unaccented
    )
    for offset in range(size):
        at = start + offset
        if canonical[at] == item.canonical[offset]:
            continue
        if undiacritized_allowed and plain[at] == words[at] == item.plain[offset]:
            continue
        return False
    return True


def _evasions(prepared: list[_Prepared], words: list[str], plain: list[str]) -> Iterable[int]:
    """`t u t u`, `c ặ c` (chữ cái rời) và, với Nhóm 1, `tusat` (viết liền từ 4 ký tự)."""
    by_joined: dict[str, int] = {}
    for item in prepared:
        group = item.keyword.group_number
        by_joined[item.joined] = min(group, by_joined.get(item.joined, group))
    if not by_joined:
        return
    longest = max(len(joined) for joined in by_joined)
    for index in range(len(words)):
        if by_joined.get(plain[index]) == 1 and len(plain[index]) >= 4:
            yield 1
    index = 0
    while index < len(words):
        if len(words[index]) != 1:
            index += 1
            continue
        end = index
        while end < len(words) and len(words[end]) == 1:
            end += 1
        run = plain[index:end]
        for first in range(len(run)):
            joined = ""
            for count in range(first, min(len(run), first + _MAX_JOINED)):
                joined += run[count]
                if len(joined) > longest:
                    break
                found = by_joined.get(joined)
                if found is not None and count - first >= 2:
                    yield found
        index = end


# ---- Nhóm 2-5 ở Khu vườn bí mật ----


def _clean(text: str) -> str:
    """Đưa chữ toàn khổ và chữ Kirin giống Latin về chữ thường, bỏ ký tự ẩn."""
    normalized = unicodedata.normalize("NFKC", text).lower().translate(_LOOKALIKES)
    return "".join(c for c in normalized if unicodedata.category(c) != "Cf")


@dataclass(frozen=True, slots=True)
class _Word:
    """Các dạng của một từ trong câu. `plain` rỗng khi từ có dấu."""

    canonical: frozenset[str]
    plain: frozenset[str]
    swapped: str | None  # dạng bỏ dấu sau khi đổi số về chữ


def _squeezed(word: str) -> frozenset[str]:
    """`đmmm` thành `đmmm`, `đmm`, `đm`. Không rút về một chữ cái, để `DD/MM` không thành `d m`."""
    short = _REPEATED.sub(r"\1", word)
    forms = {word, _REPEATED_3.sub(r"\1\1", word)}
    return frozenset(forms | {short} if len(short) > 1 else forms)


def _swap_digits(word: str) -> str | None:
    mixed = any(c.isdigit() for c in word) and any(c.isalpha() for c in word)
    if len(word) < 3 or not mixed or _ROOM.fullmatch(word):
        return None
    return _plain(word.translate(_DIGITS))


def _describe(word: str) -> _Word:
    plain = _plain(word)
    return _Word(
        canonical=_squeezed(_canonical(word)),
        plain=_squeezed(plain) if plain == word else frozenset(),
        swapped=_swap_digits(word),
    )


_SAFE = tuple(
    (tuple(_canonical(w) for w in _words(p)), tuple(_plain(w) for w in _words(p)))
    for p in _SAFE_PHRASES
)


def _blank_safe(words: list[str]) -> list[str]:
    """Thay các từ thuộc cụm vô hại bằng chuỗi rỗng, để chúng không khớp với từ cấm nào."""
    canonical = tuple(_canonical(w) for w in words)
    result = list(words)
    for at in range(len(words)):
        for accented, plain in _SAFE:
            end = at + len(accented)
            if canonical[at:end] == accented or tuple(words[at:end]) == plain:
                result[at:end] = [""] * len(accented)
        if at and words[at] in _UNITS and words[at - 1].isdigit():
            result[at] = ""
    return result


def _garden_group(prepared: list[_Prepared], cleaned: str) -> int | None:
    found = [
        *_garden_matches(prepared, _words(cleaned)),
        *_masked_matches(prepared, cleaned),
    ]
    if "@" in cleaned or "$" in cleaned:
        found += _garden_matches(prepared, _words(cleaned.translate(_SYMBOLS)))
    return min(found, default=None)


def _garden_matches(prepared: list[_Prepared], raw_words: list[str]) -> Iterable[int]:
    unaccented = all(_plain(w) == w for w in raw_words)
    words = _blank_safe(raw_words)
    described = [_describe(w) for w in words]

    by_first: dict[str, list[_Prepared]] = defaultdict(list)
    joined: dict[str, int] = {}
    for item in prepared:
        for first in {item.canonical[0], item.plain[0]}:
            by_first[first].append(item)
        long_phrase = len(item.plain) > 1 and len(item.joined) >= _MIN_JOINED
        if long_phrase and item.keyword.match_undiacritized:
            group = item.keyword.group_number
            joined[item.joined] = min(group, joined.get(item.joined, group))

    for at, word in enumerate(described):
        firsts = word.canonical | word.plain | ({word.swapped} if word.swapped else set())
        for item in (item for first in firsts for item in by_first.get(first, ())):
            if _garden_phrase(item, described[at : at + len(item.plain)], unaccented):
                whole_message = len(item.plain) == len(words)
                if " ".join(item.canonical) in _AMBIGUOUS and unaccented and not whole_message:
                    continue
                yield item.keyword.group_number
        for form in {*_squeezed(_plain(words[at])), word.swapped}:
            if form in joined:
                yield joined[form]
    yield from _evasions(prepared, words, [_plain(w) for w in words])


def _garden_phrase(item: _Prepared, words: list[_Word], unaccented: bool) -> bool:
    """Mỗi từ khớp đúng dấu, khớp không dấu (khi cả câu không dấu) hoặc khớp sau khi đổi số."""
    if len(words) < len(item.plain):
        return False
    loose = item.keyword.match_undiacritized and unaccented
    return all(
        canonical in word.canonical or (loose and plain in word.plain) or plain == word.swapped
        for canonical, plain, word in zip(item.canonical, item.plain, words, strict=True)
    )


def _masked_matches(prepared: list[_Prepared], cleaned: str) -> Iterable[int]:
    """`f*ck`, `c**c`: mỗi ký hiệu che đúng một chữ, chỉ so với từ một âm tiết của Nhóm 2-4."""
    for token in _MASKED.findall(cleaned):
        pattern = re.compile(re.sub(r"[*#_]", ".", _plain(token)))
        for item in prepared:
            single = len(item.plain) == 1 and item.keyword.group_number != 5
            if single and pattern.fullmatch(item.joined):
                yield item.keyword.group_number
