"""Bảng của Milestone 3: phần việc của Tâm lý viên trên hồ sơ, yêu cầu xóa sớm, quyết định ẩn ô.

Viết SQL tay theo docs/08 mục 3.2 và 3.3, cùng lý do như 0001.
"""

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

_TABLES = (
    """
    CREATE TABLE psychologist_advice (
        id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id             UUID NOT NULL REFERENCES psychology_cases(id) ON DELETE CASCADE,
        psychologist_id     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        content_encrypted   TEXT NOT NULL,
        created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    "CREATE INDEX idx_advice_case ON psychologist_advice (case_id, created_at)",
    """
    CREATE TABLE psychologist_evaluations (
        id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id               UUID NOT NULL REFERENCES psychology_cases(id) ON DELETE CASCADE,
        psychologist_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        issue_category_codes  TEXT[] NOT NULL CHECK (cardinality(issue_category_codes) >= 1),
        severity_level        VARCHAR(20) NOT NULL CHECK (severity_level IN (
                                  'L1_STABLE', 'L2_MILD', 'L3_MODERATE', 'L4_HIGH', 'L5_CRITICAL'
                              )),
        progress_status       VARCHAR(20) NOT NULL CHECK (progress_status IN (
                                  'NEW', 'IN_PROGRESS', 'IMPROVING', 'STABILIZED', 'NEEDS_FOLLOWUP'
                              )),
        sources               TEXT[] NOT NULL DEFAULT '{}',
        evaluated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    "CREATE INDEX idx_evaluations_case ON psychologist_evaluations (case_id, evaluated_at DESC)",
    """
    CREATE TABLE appointments (
        id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id             UUID NOT NULL UNIQUE
                            REFERENCES psychology_cases(id) ON DELETE CASCADE,
        scheduled_at        TIMESTAMPTZ NOT NULL,
        details_encrypted   TEXT NOT NULL,
        -- Ngày đã gửi nhắc lịch, để tác vụ email không nhắc hai lần.
        reminded_on         DATE,
        created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    "CREATE INDEX idx_appointments_time ON appointments (scheduled_at)",
    """
    CREATE TABLE support_plans (
        id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id                      UUID NOT NULL UNIQUE
                                     REFERENCES psychology_cases(id) ON DELETE CASCADE,
        goal_encrypted               TEXT NOT NULL,
        employee_actions_encrypted   TEXT NOT NULL,
        specialist_support_encrypted TEXT NOT NULL,
        review_date                  DATE NOT NULL,
        -- Ngày rà soát đã được nhắc, để không nhắc lại mỗi sáng.
        review_notified_on           DATE,
        created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    """
    CREATE TABLE progress_checkins (
        id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        plan_id                  UUID NOT NULL REFERENCES support_plans(id) ON DELETE CASCADE,
        progress_note_encrypted  TEXT NOT NULL,
        barriers_note_encrypted  TEXT,
        created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    "CREATE INDEX idx_checkins_plan ON progress_checkins (plan_id, created_at DESC)",
    """
    CREATE TABLE erasure_requests (
        id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        assigned_psy_id      UUID REFERENCES users(id) ON DELETE SET NULL,
        status               VARCHAR(25) NOT NULL DEFAULT 'RECEIVED'
                             CHECK (status IN (
                                 'RECEIVED', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_RETAINED'
                             )),
        legal_retention_note TEXT,
        requested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        due_at               TIMESTAMPTZ NOT NULL,
        completed_at         TIMESTAMPTZ,
        due_notified_on      DATE
    )
    """,
    """
    CREATE UNIQUE INDEX uq_one_open_erasure_per_user ON erasure_requests (user_id)
        WHERE status IN ('RECEIVED', 'IN_PROGRESS')
    """,
    "CREATE INDEX idx_erasure_psychologist ON erasure_requests (assigned_psy_id)",
    # Ô Dashboard đã từng bị ẩn thì ẩn mãi (docs/08 mục 4.1).
    """
    CREATE TABLE dashboard_suppressions (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        scope_key   VARCHAR(60) NOT NULL,
        period_key  VARCHAR(40) NOT NULL,
        dimension   VARCHAR(30) NOT NULL,
        code        VARCHAR(40) NOT NULL,
        reason      VARCHAR(30) NOT NULL
                    CHECK (reason IN ('BELOW_K_THRESHOLD', 'COMPLEMENTARY_SUPPRESSION')),
        decided_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (scope_key, period_key, dimension, code)
    )
    """,
)

_APP_TABLES = (
    "psychologist_advice",
    "psychologist_evaluations",
    "appointments",
    "support_plans",
    "progress_checkins",
    "erasure_requests",
    "dashboard_suppressions",
)

_GRANTS = (f"GRANT SELECT, INSERT, UPDATE, DELETE ON {', '.join(_APP_TABLES)} TO ww_app",)


# Nhật ký hồ sơ đọc theo `case_id` trên màn hình chi tiết.
_INDEXES = (
    "CREATE INDEX idx_audit_case ON audit_logs (case_id, created_at) WHERE case_id IS NOT NULL",
)


def upgrade() -> None:
    for statement in (*_TABLES, *_INDEXES, *_GRANTS):
        op.execute(statement)


def downgrade() -> None:
    op.execute("DROP INDEX idx_audit_case")
    op.execute(f"DROP TABLE {', '.join(reversed(_APP_TABLES))}")
