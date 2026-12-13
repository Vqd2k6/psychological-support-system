"""Bảng của Milestone 2: chat AI, tự đánh giá, ca SOS, từ cấm, câu hỏi mẫu, thống kê ẩn danh.

Viết SQL tay theo docs/08 mục 3.2 và 3.3, cùng lý do như 0001.
"""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

_TABLES = (
    """
    CREATE TABLE ai_chat_sessions (
        id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        employee_id                  UUID REFERENCES users(id) ON DELETE CASCADE,
        case_id                      UUID REFERENCES psychology_cases(id) ON DELETE SET NULL,
        title                        VARCHAR(200) NOT NULL,
        visibility                   VARCHAR(25) NOT NULL DEFAULT 'PRIVATE'
                                     CHECK (visibility IN (
                                         'PRIVATE', 'SUBMITTED', 'SOS_PENDING_CONFIRM', 'SOS_ESCALATED'
                                     )),
        message_count                INTEGER NOT NULL DEFAULT 0,
        reply_expires_at             TIMESTAMPTZ,
        ai_signal_summary_encrypted  TEXT,
        submitted_at                 TIMESTAMPTZ,
        reviewed_at                  TIMESTAMPTZ,
        created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    "CREATE INDEX idx_chat_sessions_employee ON ai_chat_sessions (employee_id, updated_at DESC)",
    "CREATE INDEX idx_chat_sessions_case ON ai_chat_sessions (case_id) WHERE case_id IS NOT NULL",
    """
    CREATE TABLE ai_chat_messages (
        id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id          UUID NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
        sender              VARCHAR(15) NOT NULL CHECK (sender IN ('EMPLOYEE', 'AI')),
        content_encrypted   TEXT NOT NULL,
        client_key          VARCHAR(80),
        triggered_sos       BOOLEAN NOT NULL DEFAULT FALSE,
        created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    "CREATE INDEX idx_chat_messages_session ON ai_chat_messages (session_id, created_at)",
    """
    CREATE UNIQUE INDEX uq_chat_msg_client_key ON ai_chat_messages (session_id, client_key)
        WHERE client_key IS NOT NULL AND sender = 'EMPLOYEE'
    """,
    """
    CREATE TABLE assessment_submissions (
        id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        employee_id             UUID REFERENCES users(id) ON DELETE SET NULL,
        case_id                 UUID REFERENCES psychology_cases(id) ON DELETE CASCADE,
        status                  VARCHAR(12) NOT NULL DEFAULT 'SUBMITTED'
                                CHECK (status IN ('DRAFT', 'SUBMITTED')),
        open_answers_encrypted  TEXT NOT NULL,
        sos_answer_encrypted    TEXT,
        quiz_choices            JSONB,
        not_ready_count         INTEGER NOT NULL DEFAULT 0,
        triggered_sos           BOOLEAN NOT NULL DEFAULT FALSE,
        submitted_at            TIMESTAMPTZ,
        created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        reviewed_at             TIMESTAMPTZ,
        CONSTRAINT chk_submitted_is_complete CHECK (
            status = 'DRAFT'
            OR (case_id IS NOT NULL AND quiz_choices IS NOT NULL AND submitted_at IS NOT NULL)
        )
    )
    """,
    """
    CREATE UNIQUE INDEX uq_one_draft_per_employee ON assessment_submissions (employee_id)
        WHERE status = 'DRAFT'
    """,
    "CREATE INDEX idx_assessments_case ON assessment_submissions (case_id) WHERE case_id IS NOT NULL",
    """
    CREATE TABLE sos_escalations (
        id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id              UUID REFERENCES ai_chat_sessions(id) ON DELETE SET NULL,
        assessment_id           UUID REFERENCES assessment_submissions(id) ON DELETE SET NULL,
        case_id                 UUID REFERENCES psychology_cases(id) ON DELETE SET NULL,
        employee_id             UUID REFERENCES users(id) ON DELETE SET NULL,
        primary_psychologist_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        backup_psychologist_id  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        state                   VARCHAR(30) NOT NULL DEFAULT 'PENDING_AI_CONFIRM'
                                CHECK (state IN (
                                    'PENDING_AI_CONFIRM', 'SENT_PRIMARY', 'PRIMARY_ESCALATED',
                                    'ADMIN_NOTIFIED', 'ACCEPTED', 'ACKNOWLEDGED'
                                )),
        ai_risk_level           VARCHAR(20)
                                CHECK (ai_risk_level IN ('HIGH_RISK', 'UNCERTAIN', 'TIMEOUT_FALLBACK')),
        review_outcome          VARCHAR(20) CHECK (review_outcome IN ('CONFIRMED_RISK', 'FALSE_POSITIVE')),
        level_started_at        TIMESTAMPTZ,
        keyword_matched_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        ai_confirmed_at         TIMESTAMPTZ,
        sent_at                 TIMESTAMPTZ,
        escalated_at            TIMESTAMPTZ,
        admin_notified_at       TIMESTAMPTZ,
        accepted_at             TIMESTAMPTZ,
        accepted_by_id          UUID REFERENCES users(id) ON DELETE SET NULL,
        acknowledged_at         TIMESTAMPTZ,
        acknowledged_by_id      UUID REFERENCES users(id) ON DELETE SET NULL,
        legal_retain_until      TIMESTAMPTZ,
        -- Cả hai cùng trống khi phiên hoặc bài bị xóa: biên bản vẫn giữ theo D25.
        CONSTRAINT chk_one_subject CHECK (session_id IS NULL OR assessment_id IS NULL)
    )
    """,
    """
    CREATE UNIQUE INDEX uq_sos_open_session ON sos_escalations (session_id)
        WHERE session_id IS NOT NULL AND state <> 'ACKNOWLEDGED'
    """,
    """
    CREATE UNIQUE INDEX uq_sos_open_assessment ON sos_escalations (assessment_id)
        WHERE assessment_id IS NOT NULL AND state <> 'ACKNOWLEDGED'
    """,
    """
    CREATE INDEX idx_sos_clock ON sos_escalations (state)
        WHERE state IN ('PENDING_AI_CONFIRM', 'SENT_PRIMARY', 'PRIMARY_ESCALATED')
    """,
    "CREATE INDEX idx_sos_primary ON sos_escalations (primary_psychologist_id)",
    "CREATE INDEX idx_sos_backup ON sos_escalations (backup_psychologist_id)",
    """
    CREATE TABLE banned_keywords (
        id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        group_number        SMALLINT NOT NULL CHECK (group_number BETWEEN 1 AND 5),
        term                VARCHAR(150) NOT NULL,
        match_undiacritized BOOLEAN NOT NULL DEFAULT FALSE,
        channels            TEXT[] NOT NULL CHECK (
                                cardinality(channels) >= 1
                                AND channels <@ ARRAY['AI_CHAT', 'ASSESSMENT', 'SECRET_GARDEN']),
        is_active           BOOLEAN NOT NULL DEFAULT TRUE,
        UNIQUE (group_number, term),
        CONSTRAINT chk_group_channel CHECK (group_number = 1 OR channels = ARRAY['SECRET_GARDEN'])
    )
    """,
    """
    CREATE TABLE quick_prompts (
        id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        topic_code   VARCHAR(40) NOT NULL,
        prompt_text  VARCHAR(300) NOT NULL,
        sort_order   INTEGER NOT NULL DEFAULT 0,
        is_active    BOOLEAN NOT NULL DEFAULT TRUE
    )
    """,
    """
    CREATE TABLE anonymized_stat_events (
        id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        department_id       UUID REFERENCES departments(id) ON DELETE SET NULL,
        group_id            UUID REFERENCES department_groups(id) ON DELETE SET NULL,
        employee_anon_hash  CHAR(64),
        case_anon_hash      CHAR(64),
        event_type          VARCHAR(40) NOT NULL CHECK (event_type IN (
                                'AI_SESSION', 'CHAT_SUBMITTED', 'SOS_CONFIRMED',
                                'SOS_FALSE_POSITIVE', 'SOS_KEYWORD_DISMISSED',
                                'ASSESSMENT_SUBMITTED', 'EVALUATION_SAVED',
                                'PLAN_ACTIVE', 'RELAX_DONE', 'GAME_PLAYED'
                            )),
        metadata_codes      JSONB NOT NULL DEFAULT '{}'::jsonb,
        event_date          DATE NOT NULL,
        seq                 BIGINT GENERATED ALWAYS AS IDENTITY,
        CONSTRAINT chk_dismissed_no_hash CHECK (
            event_type <> 'SOS_KEYWORD_DISMISSED'
            OR (employee_anon_hash IS NULL AND department_id IS NULL
                AND group_id IS NULL AND case_anon_hash IS NULL)
        ),
        CONSTRAINT chk_other_has_hash CHECK (
            event_type = 'SOS_KEYWORD_DISMISSED' OR employee_anon_hash IS NOT NULL
        )
    )
    """,
    """
    CREATE INDEX idx_stat_events_filter
        ON anonymized_stat_events (event_date, group_id, department_id, event_type)
    """,
    """
    CREATE INDEX idx_stat_events_case ON anonymized_stat_events (case_anon_hash, seq DESC)
        WHERE event_type = 'EVALUATION_SAVED'
    """,
    """
    CREATE INDEX idx_stat_events_submitted ON anonymized_stat_events (employee_anon_hash, seq DESC)
        WHERE event_type = 'CHAT_SUBMITTED'
    """,
)

_OUTBOX = (
    # Email SOS đi trước mọi email khác; một lượt import 500 người không được làm nó chậm.
    "ALTER TABLE email_outbox ADD COLUMN priority SMALLINT NOT NULL DEFAULT 0",
    "DROP INDEX idx_outbox_pending",
    "CREATE INDEX idx_outbox_pending ON email_outbox (priority DESC, next_attempt_at) "
    "WHERE status = 'PENDING'",
    "CREATE SEQUENCE case_code_seq",
    "DELETE FROM system_configs WHERE config_key = 'ai_backend'",
)

_APP_TABLES = (
    "ai_chat_sessions",
    "ai_chat_messages",
    "assessment_submissions",
    "sos_escalations",
    "banned_keywords",
    "quick_prompts",
    "anonymized_stat_events",
)

_GRANTS = (
    f"GRANT SELECT, INSERT, UPDATE, DELETE ON {', '.join(_APP_TABLES)} TO ww_app",
    "GRANT USAGE, SELECT ON SEQUENCE case_code_seq TO ww_app",
)


def upgrade() -> None:
    for statement in (*_TABLES, *_OUTBOX, *_GRANTS):
        op.execute(statement)


def downgrade() -> None:
    op.execute(f"DROP TABLE {', '.join(reversed(_APP_TABLES))}")
    op.execute("DROP SEQUENCE case_code_seq")
    op.execute("DROP INDEX idx_outbox_pending")
    op.execute("ALTER TABLE email_outbox DROP COLUMN priority")
    op.execute(
        "CREATE INDEX idx_outbox_pending ON email_outbox (next_attempt_at) WHERE status = 'PENDING'"
    )
