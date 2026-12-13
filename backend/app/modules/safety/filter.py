"""Bộ lọc từ khóa 5 nhóm (docs/08 mục 4.3). Hàm thuần, không đụng cơ sở dữ liệu.

Không bao giờ bỏ dấu cả câu rồi mới so: `các` sẽ thành `cặc`, `từ từ` thành `tự tử`. Mỗi từ được
so ở dạng chuẩn có dấu; chỉ khi chính từ đó (và với Nhóm 2-5, cả câu) không có dấu thì mới so ở
dạng bỏ dấu.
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
# Dấu thanh được dời về cuối từ để `thủy` và `thuỷ` bằng nhau; dấu mũ, móc, trăng giữ nguyên.
_TONES = "̣̀́̃̉"
_MAX_JOINED = 40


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
    contact = channel == Channel.SECRET_GARDEN and _has_contact(text)
    if not words:
        return ScanResult(contact=contact)
    best = _best_group(prepared, words)
    return ScanResult(group_number=best, contact=contact)


def _has_contact(text: str) -> bool:
    lowered = text.lower()
    return bool(_URL.search(lowered) or _EMAIL.search(lowered) or _PHONE.search(lowered))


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
