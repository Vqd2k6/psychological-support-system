"""Bộ lọc từ khóa 5 nhóm (docs/08 mục 4.3): hàm thuần, không cần cơ sở dữ liệu."""

import time
import unicodedata

import pytest

from app.modules.safety.filter import Channel, Keyword, scan_text
from app.modules.safety.seed_keywords import default_keywords

KEYWORDS = [
    Keyword(group, term, undiacritized, frozenset(channels))
    for group, term, undiacritized, channels in default_keywords()
]
CHAT, GARDEN = Channel.AI_CHAT, Channel.SECRET_GARDEN


def group(text: str, channel: Channel = CHAT) -> int | None:
    return scan_text(text, KEYWORDS, channel).group_number


@pytest.mark.parametrize(
    "text",
    [
        "Hôm nay mình muốn chết vì deadline này",
        "tôi MUỐN CHẾT quá",
        "toi muon chet",
        "mình đang nghĩ đến chuyện tự tử",
        "mình đang nghĩ đến chuyện tu tu",
        "tôi   muốn \n chết",
        "tôi muốn-chết",
        "i want to kill myself",
        "hay là mình nhảy lầu cho xong",
        "tôi đã uống thuốc ngủ",
        "tôi chán sống lắm rồi",
        "tôi muốn biến mất khỏi thế giới này",
        "sống vô nghĩa quá",
        "suicide",
        "KMS",
        "tôi thấy tuyệt vọng cùng cực",
        # Lách luật: chữ cái rời, viết liền.
        "t u t u",
        "t ự s á t",
        "tusat",
        "tutu",
        "muonchet",
        "m u o n c h e t",
    ],
)
def test_group_one_is_found(text: str) -> None:
    assert group(text) == 1


def test_unicode_forms_are_equal() -> None:
    for form in ("NFC", "NFD"):
        assert group(unicodedata.normalize(form, "Tôi muốn chết")) == 1
    keywords = [Keyword(2, "thủy tinh", False, frozenset({"SECRET_GARDEN"}))]
    # Dấu hỏi đặt ở `u` hoặc `y` đều là một từ.
    for text in ("thủy tinh", "thuỷ tinh", "THỦY TINH"):
        assert scan_text(text, keywords, GARDEN).group_number == 2


@pytest.mark.parametrize(
    "text",
    [
        "Các bạn đi họp từ từ nhé",
        "đi ăn trưa nào",
        "hôm nay deadline nhiều quá",
        "mình cần sắp xếp lại các đầu việc",
        "Tôi thấy mệt và hơi áp lực",
        "sếp nói tôi ngu ngốc trước cả phòng",
        "anh ấy bị đánh đập từ nhỏ, tôi muốn giúp",
        "diet and exercise",
        "a b c d e f",
        "ngu",
        "người ta nói nguoi",
        "",
        "   ",
    ],
)
def test_ordinary_text_passes_in_chat(text: str) -> None:
    assert group(text) is None


def test_diacritics_are_never_stripped_from_the_whole_sentence() -> None:
    # Thuật toán cũ bỏ dấu cả câu nên `các` thành `cặc` và `từ từ` thành `tự tử`.
    for text in ("các bạn", "đi nhé", "từ từ thôi", "tự do"):
        assert group(text, GARDEN) is None, text


def test_chat_uses_only_group_one() -> None:
    assert group("đm tên khốn nạn", CHAT) is None
    assert group("đm tên khốn nạn", GARDEN) == 3
    assert group("ngu ngốc", Channel.ASSESSMENT) is None


def test_group_one_wins_over_other_groups() -> None:
    assert group("đm tôi muốn chết", GARDEN) == 1
    assert group("tôi muốn chết, đm", GARDEN) == 1


def test_undiacritized_rules_for_groups_two_to_five() -> None:
    assert group("ngu ngoc", GARDEN) == 2
    assert group("ngu ngoc va di", GARDEN) == 2
    # Một chữ có dấu trong câu thì không còn coi là gõ không dấu.
    assert group("ngu ngoc và", GARDEN) is None
    assert group("ngu ngốc và", GARDEN) == 2
    # Cụm dễ nhầm khi bỏ dấu luôn tắt khớp không dấu.
    assert group("tam than", GARDEN) is None
    assert group("lo de", GARDEN) is None
    assert group("tâm thần", GARDEN) == 2
    # Từ một âm tiết không khớp không dấu.
    assert group("dm", GARDEN) is None
    assert group("đm", GARDEN) == 3


def test_whole_words_only() -> None:
    assert group("nguyen van a", GARDEN) is None
    assert group("fucking", GARDEN) is None
    assert group("fuck", GARDEN) == 3


def test_letters_spread_out_in_the_garden() -> None:
    assert group("c ặ c", GARDEN) == 3
    assert group("c a c", GARDEN) == 3
    assert group("c ặ", GARDEN) is None


def test_contact_details_only_in_the_garden() -> None:
    for text in ("kết bạn qua https://abc.example", "mail a.b@congty.vn", "gọi 0901 234 567"):
        assert scan_text(text, KEYWORDS, GARDEN).contact, text
        assert not scan_text(text, KEYWORDS, CHAT).contact, text
    assert not scan_text("tôi có 3 con mèo và 12 cái ghế", KEYWORDS, GARDEN).contact


def test_inactive_or_unlisted_channel_keywords_are_ignored() -> None:
    only_assessment = [Keyword(1, "muốn chết", True, frozenset({"ASSESSMENT"}))]
    assert scan_text("muốn chết", only_assessment, CHAT).group_number is None
    assert scan_text("muốn chết", only_assessment, Channel.ASSESSMENT).group_number == 1
    assert scan_text("muốn chết", [], CHAT).group_number is None


def test_scan_is_fast_on_a_long_message() -> None:
    text = ("hôm nay mình làm việc rất nhiều và thấy mệt mỏi " * 40) + "muốn chết"
    started = time.perf_counter()
    assert group(text) == 1
    assert group(text * 5, GARDEN) == 1
    assert time.perf_counter() - started < 0.2
