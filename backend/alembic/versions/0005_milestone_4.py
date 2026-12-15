"""Bảng của Milestone 4: thư giãn, trò chơi và ngân hàng câu quẻ.

Viết SQL tay theo docs/08 mục 3.3, cùng lý do như 0001.
"""

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

_TABLES = (
    """
    CREATE TABLE relax_certificates (
        id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        activity_type   VARCHAR(20) NOT NULL
                        CHECK (activity_type IN ('BREATH', 'SENSES', 'WRITING')),
        completed_date  DATE NOT NULL,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, activity_type, completed_date)
    )
    """,
    """
    CREATE TABLE ai_generation_quotas (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        quota_date  DATE NOT NULL,
        used_count  INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
        UNIQUE (user_id, quota_date)
    )
    """,
    """
    CREATE TABLE secret_garden_flowers (
        id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        author_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        flower_type  VARCHAR(20) NOT NULL
                     CHECK (flower_type IN ('DAISY', 'TULIP', 'SUNFLOWER', 'LAVENDER', 'CHERRY')),
        content      VARCHAR(280) NOT NULL,
        heart_count  INTEGER NOT NULL DEFAULT 0,
        report_count INTEGER NOT NULL DEFAULT 0,
        status       VARCHAR(25) NOT NULL DEFAULT 'VISIBLE'
                     CHECK (status IN ('VISIBLE', 'AUTO_HIDDEN', 'DELETED_BY_AUTHOR')),
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    "CREATE INDEX idx_flowers_visible ON secret_garden_flowers (status, created_at)",
    """
    CREATE TABLE secret_garden_replies (
        id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        flower_id    UUID NOT NULL REFERENCES secret_garden_flowers(id) ON DELETE CASCADE,
        author_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        content      VARCHAR(280) NOT NULL,
        report_count INTEGER NOT NULL DEFAULT 0,
        status       VARCHAR(25) NOT NULL DEFAULT 'VISIBLE'
                     CHECK (status IN ('VISIBLE', 'AUTO_HIDDEN')),
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (flower_id, author_id)
    )
    """,
    """
    CREATE TABLE secret_garden_hearts (
        flower_id   UUID NOT NULL REFERENCES secret_garden_flowers(id) ON DELETE CASCADE,
        user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (flower_id, user_id)
    )
    """,
    """
    CREATE TABLE secret_garden_reports (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        target_type       VARCHAR(10) NOT NULL CHECK (target_type IN ('FLOWER', 'REPLY')),
        target_id         UUID NOT NULL,
        target_author_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reporter_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reason            VARCHAR(60) NOT NULL
                          CHECK (reason IN ('NEGATIVE', 'HARASSMENT', 'SPAM', 'INAPPROPRIATE')),
        created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (target_type, target_id, reporter_id)
    )
    """,
    """
    CREATE TABLE report_restrictions (
        id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        blocked_until  TIMESTAMPTZ NOT NULL,
        reason_code    VARCHAR(50) NOT NULL,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    """
    CREATE TABLE fortune_quotes (
        id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        group_number  SMALLINT NOT NULL CHECK (group_number BETWEEN 1 AND 4),
        content       TEXT NOT NULL,
        is_active     BOOLEAN NOT NULL DEFAULT TRUE,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
)

# Đếm lượt chơi: mỗi người, mỗi trò, mỗi ngày một sự kiện.
_INDEXES = (
    """
    CREATE INDEX idx_stat_events_game ON anonymized_stat_events (employee_anon_hash, event_date)
        WHERE event_type = 'GAME_PLAYED'
    """,
)

_APP_TABLES = (
    "relax_certificates",
    "ai_generation_quotas",
    "secret_garden_flowers",
    "secret_garden_replies",
    "secret_garden_hearts",
    "secret_garden_reports",
    "report_restrictions",
    "fortune_quotes",
)
_GRANTS = (f"GRANT SELECT, INSERT, UPDATE, DELETE ON {', '.join(_APP_TABLES)} TO ww_app",)


def upgrade() -> None:
    for statement in (*_TABLES, *_INDEXES, *_GRANTS):
        op.execute(statement)


def downgrade() -> None:
    op.execute("DROP INDEX idx_stat_events_game")
    op.execute(f"DROP TABLE {', '.join(reversed(_APP_TABLES))}")
