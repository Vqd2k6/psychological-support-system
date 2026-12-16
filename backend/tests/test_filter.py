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
    assert group("oc cho và", GARDEN) is None
    assert group("óc chó và", GARDEN) == 2
    # Cụm dễ nhầm khi bỏ dấu luôn tắt khớp không dấu.
    assert group("tam than", GARDEN) is None
    assert group("lo de", GARDEN) is None
    assert group("tâm thần", GARDEN) == 2
    # Từ một âm tiết không khớp không dấu: `cac` còn là `các`, `cut` còn là `cụt`.
    assert group("cac", GARDEN) is None
    assert group("cut", GARDEN) is None
    assert group("cặc", GARDEN) == 3


def test_whole_words_only() -> None:
    assert group("nguyen van a", GARDEN) is None
    assert group("shitake", GARDEN) is None
    assert group("shit", GARDEN) == 3


def test_letters_spread_out_in_the_garden() -> None:
    assert group("c ặ c", GARDEN) == 3
    assert group("c a c", GARDEN) == 3
    assert group("c ặ", GARDEN) is None


BLOCKED_IN_GARDEN = [
    # Từ phổ biến.
    *("cc", "địt", "đụ má", "đcm", "vkl", "clgt", "cút", "cứt", "đồ ngu", "thằng ngu", "ngu"),
    *("thằng điên", "đồ khốn", "mẹ mày", "chịch", "gái gọi", "fucking", "Mày ngu quá!"),
    # Không dấu, kể cả lẫn chữ có dấu.
    *("dm", "vai lon", "dit me may", "dit me mày", "do ngu", "con cac", "đồ con cac"),
    # Kéo dài chữ.
    *("đmm", "đmmmm", "vãiiii", "đéooo", "cặcccc", "cccc", "fuckkkk", "ngu ngốcccc"),
    # Tách chữ, số thay chữ, che bằng ký hiệu, viết liền.
    *("đ.m", "đ m", "d.i.t m.e", "l0n", "sh1t", "$hit", "c@c", "thằng ch0", "f*ck", "đ*t", "f**k"),
    *("occho", "khốnnạn", "ngungoc", "vailon", "vai_lon"),
    # Chữ toàn khổ, ký tự ẩn, chữ Kirin.
    *("ｆｕｃｋ", "fu\u200bck", "c\u1eb7\u0441"),
    # Cụm vô hại không che cho từ cấm bên cạnh.
    *("đi làm tình nguyện với lũ ngu", "cc mail cái đm"),
]
ALLOWED_IN_GARDEN = [
    *("các bạn", "từ từ thôi", "mình mua lon nước", "buổi sáng vui vẻ", "buoi sang vui ve"),
    *("toi buon ngu qua", "toi qua ngu duoc 3 tieng", "chúc cả nhà ngủ ngon", "ngu ngơ một chút"),
    *("mình yêu chó mèo", "điên đầu vì deadline", "mình đi làm tình nguyện", "di lam tinh nguyen"),
    *("trả thù lao xứng đáng", "uống thêm 500 ml nước", "con gái gọi điện về", "ăn trứng cút"),
    *("con cac ban thi sao", "dau buoi hop minh hoi run", "uong vai lon bia", "mua cai lon hon"),
    *("đội D1 cố lên", "họp ở phòng D41", "5 * 3 = 15", "goood morning", "chữ a*b"),
    *(
        "hẹn 16.12.2026",
        "ghi ngày theo DD/MM/YYYY",
        "tiết kiệm 1.000.000.000 đồng",
        "Mình vừa xong một việc khó 🌿",
    ),
]


@pytest.mark.parametrize("text", BLOCKED_IN_GARDEN)
def test_the_garden_blocks_rude_words_and_ways_around(text: str) -> None:
    found = group(text, GARDEN)
    assert found is not None
    assert found > 1


@pytest.mark.parametrize("text", ALLOWED_IN_GARDEN)
def test_the_garden_lets_ordinary_messages_through(text: str) -> None:
    assert not scan_text(text, KEYWORDS, GARDEN).matched


@pytest.mark.parametrize("channel", [Channel.AI_CHAT, Channel.ASSESSMENT])
def test_stricter_garden_rules_never_reach_sos_channels(channel: Channel) -> None:
    for text in (*BLOCKED_IN_GARDEN, *ALLOWED_IN_GARDEN):
        assert not scan_text(text, KEYWORDS, channel).matched, text


def test_safe_phrases_never_hide_group_one() -> None:
    assert group("đi làm tình nguyện mà vẫn muốn chết", GARDEN) == 1
    assert group("buon ngu va muon chet", GARDEN) == 1


def test_admin_can_switch_a_word_off() -> None:
    without = [k for k in KEYWORDS if k.term != "cc"]
    assert scan_text("cc", without, GARDEN).group_number is None


def test_phone_numbers_with_dots() -> None:
    for text in ("0901.234.567", "gọi +84.901.234.567", "０９０１２３４５６７"):
        assert scan_text(text, KEYWORDS, GARDEN).contact, text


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


def test_the_garden_scan_is_fast_on_the_longest_message() -> None:
    started = time.perf_counter()
    for text in ("ngu ngơ các bạn ơi " * 15, "c*" * 140, "a " * 140, "đ" * 280):
        scan_text(text, KEYWORDS, GARDEN)
    assert time.perf_counter() - started < 0.2
