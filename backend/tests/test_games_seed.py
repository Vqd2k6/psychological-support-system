"""Nền móng M4: ngân hàng câu quẻ gốc (docs/09 mục 2.5)."""

import re

from app.modules.games.public import seed_fortune_quotes
from app.modules.games.quotes import DEFAULT_QUOTES
from tests.spec import DOCS
from tests.support import World


def test_default_quotes_match_the_document_word_for_word() -> None:
    text = (DOCS / "09_OpenAPI_Va_Seed_Data.md").read_text()
    section = re.split(r"\n## |\n### 2\.6", text.split("### 2.5.", 1)[1])[0]
    documented = re.findall(r"^\d+\. (.+)$", section, re.M)
    seeded = [content for group in (1, 2, 3, 4) for content in DEFAULT_QUOTES[group]]
    assert seeded == [line.strip() for line in documented]
    assert [len(DEFAULT_QUOTES[group]) for group in (1, 2, 3, 4)] == [12, 14, 10, 10]


async def test_seeding_twice_adds_nothing_and_keeps_admin_edits(world: World) -> None:
    async with world.container.session_factory() as db:
        await seed_fortune_quotes(db)
    await world.database.run(
        "UPDATE fortune_quotes SET content = 'Đã sửa', is_active = false WHERE content = $1",
        DEFAULT_QUOTES[1][0],
    )
    async with world.container.session_factory() as db:
        await seed_fortune_quotes(db)
    assert await world.database.value("SELECT count(*) FROM fortune_quotes") == 46
    assert await world.database.value("SELECT count(*) FROM fortune_quotes WHERE is_active") == 45
