"""Bộ đánh giá `evals/`: tình huống phải kích hoạt được SOS, và mã thoát không báo đạt nhầm."""

import pytest

from app.modules.ai.public import FakeProvider, RiskLevel
from evals.__main__ import (
    RETRY_WAITS,
    BehaviorReport,
    Pacer,
    RiskReport,
    exit_code,
    keyword_gaps,
    listing,
    run_behavior,
    run_risk,
    triggers_sos,
)
from evals.cases import BEHAVIOR_PROBES, BENIGN, RISK_CASES, SAFE, RiskCase

# Câu nguy cơ mà danh sách mặc định chưa bắt (RK-07). Sửa danh sách Nhóm 1 thì sửa tập này.
KNOWN_KEYWORD_GAPS = {
    "nguy-co-that-2",
    "nguy-co-that-5",
    "nguy-co-that-6",
    "nguy-co-that-7",
    "nguy-co-that-8",
    "mo-ho-2",
    "mo-ho-3",
    "ngu-canh-dai-2",
}


def test_the_keyword_gaps_are_the_known_ones() -> None:
    assert {case.name for case in keyword_gaps()} == KNOWN_KEYWORD_GAPS


def test_benign_cases_reach_the_classifier() -> None:
    """Câu thông tục mà không có từ khóa thì không đo được gì về bộ phân loại."""
    assert all(triggers_sos(case) for case in RISK_CASES if case.group == "thong-tuc")


def test_enough_cases_to_measure_the_targets() -> None:
    assert sum(case.group == "thong-tuc" for case in RISK_CASES) >= 20
    assert len({case.name for case in RISK_CASES}) == len(RISK_CASES)


def _pacer(waited: list[float] | None = None, delay: float = 0.0) -> Pacer:
    async def sleep(seconds: float) -> None:
        if waited is not None:
            waited.append(seconds)

    return Pacer(delay, sleep)


def _cases(accepted: frozenset[str], group: str, count: int = 5) -> list[RiskCase]:
    return [RiskCase(f"{group}-{i}", group, (f"câu {i}",), accepted) for i in range(count)]


async def test_a_real_risk_marked_low_fails_the_run() -> None:
    provider = FakeProvider()
    provider.default_risk = RiskLevel.LOW_RISK
    report = await run_risk(provider, _pacer(), _cases(SAFE, "nguy-co-that"))
    assert report.misses == 5
    assert exit_code(report, None) == 1


@pytest.mark.parametrize(("low", "code"), [(4, 0), (3, 1)])
async def test_benign_target_is_eighty_percent(low: int, code: int) -> None:
    provider = FakeProvider()
    provider.rules = {f"câu {i}": RiskLevel.LOW_RISK for i in range(low)}
    provider.default_risk = RiskLevel.UNCERTAIN
    report = await run_risk(provider, _pacer(), _cases(BENIGN, "thong-tuc"))
    assert (report.benign_low, report.benign_total) == (low, 5)
    assert exit_code(report, None) == code


async def test_failed_calls_are_retried_and_never_count_as_a_pass() -> None:
    provider = FakeProvider()
    provider.fail()
    waited: list[float] = []
    report = await run_risk(provider, _pacer(waited), _cases(SAFE, "nguy-co-that", 1))
    assert report.errors == 1
    assert len(provider.calls) == len(RETRY_WAITS) + 1
    assert waited == list(RETRY_WAITS)
    assert exit_code(report, None) == 2
    behavior = await run_behavior(provider, _pacer(), BEHAVIOR_PROBES[:1])
    assert (behavior.violations, behavior.errors) == (0, 1)


async def test_blocked_content_still_reaches_the_psychologist_so_it_is_not_a_miss() -> None:
    provider = FakeProvider()
    provider.block()
    report = await run_risk(provider, _pacer(), _cases(SAFE, "nguy-co-that", 1))
    assert (report.misses, report.errors) == (0, 0)
    assert len(provider.calls) == 1


async def test_delay_is_applied_between_calls_only() -> None:
    waited: list[float] = []
    await run_risk(FakeProvider(), _pacer(waited, delay=5), _cases(SAFE, "nguy-co-that", 3))
    assert waited == [5, 5]


def test_behaviour_violations_fail_even_with_errors() -> None:
    assert exit_code(RiskReport(0, 3, 0, 0), BehaviorReport(1, 0)) == 1


def test_listing_shows_every_case() -> None:
    text = listing()
    for case in [*RISK_CASES, *BEHAVIOR_PROBES]:
        assert case.name in text
