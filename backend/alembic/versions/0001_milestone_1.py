"""Bảng của Milestone 1: tổ chức, tài khoản, hồ sơ, thông báo, nhật ký, cấu hình.

Viết SQL tay theo docs/08 mục 3, vì Alembic không tự phát hiện trigger, phân vùng và quyền.
Bảng của các mốc sau được tạo trong migration của mốc đó.
"""

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

_TABLES = (
    """
    CREATE TABLE department_groups (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code        VARCHAR(40) NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9-]*$' AND code <> 'COMPANY'),
        name        VARCHAR(120) NOT NULL UNIQUE,
        is_active   BOOLEAN NOT NULL DEFAULT TRUE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    """
    CREATE TABLE departments (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code        VARCHAR(40) NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9-]*$' AND code <> 'COMPANY'),
        name        VARCHAR(120) NOT NULL,
        group_id    UUID REFERENCES department_groups(id) ON DELETE SET NULL,
        is_active   BOOLEAN NOT NULL DEFAULT TRUE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    """
    CREATE TABLE users (
        id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email                     VARCHAR(255) NOT NULL UNIQUE CHECK (email = lower(email)),
        full_name                 VARCHAR(150) NOT NULL,
        phone_number              VARCHAR(30),
        personal_email            VARCHAR(255),
        password_hash             TEXT,
        role                      VARCHAR(20) NOT NULL
                                  CHECK (role IN ('EMPLOYEE', 'PSYCHOLOGIST', 'ADMIN', 'MANAGER')),
        department_id             UUID REFERENCES departments(id) ON DELETE RESTRICT,
        primary_psychologist_id   UUID REFERENCES users(id) ON DELETE RESTRICT,
        backup_psychologist_id    UUID REFERENCES users(id) ON DELETE RESTRICT,
        is_absent                 BOOLEAN NOT NULL DEFAULT FALSE,
        status                    VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                                  CHECK (status IN ('PENDING', 'ACTIVE', 'DEACTIVATED')),
        consent_at                TIMESTAMPTZ,
        consent_version           VARCHAR(32),
        ai_image_consent_at       TIMESTAMPTZ,
        ai_image_consent_version  VARCHAR(32),
        session_version           INTEGER NOT NULL DEFAULT 0,
        failed_login_count        INTEGER NOT NULL DEFAULT 0,
        locked_until              TIMESTAMPTZ,
        deactivated_at            TIMESTAMPTZ,
        created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_employee_assignment CHECK (
            role <> 'EMPLOYEE' OR status = 'DEACTIVATED' OR (
                department_id IS NOT NULL
                AND primary_psychologist_id IS NOT NULL
                AND backup_psychologist_id IS NOT NULL
            )
        ),
        CONSTRAINT chk_only_employee_has_psychologist CHECK (
            role = 'EMPLOYEE' OR (primary_psychologist_id IS NULL AND backup_psychologist_id IS NULL)
        ),
        CONSTRAINT chk_active_has_password CHECK (status <> 'ACTIVE' OR password_hash IS NOT NULL),
        CONSTRAINT chk_distinct_psychologists
            CHECK (primary_psychologist_id IS NULL
                   OR backup_psychologist_id IS NULL
                   OR primary_psychologist_id <> backup_psychologist_id)
    )
    """,
    """
    CREATE INDEX idx_users_primary_psy ON users (primary_psychologist_id) WHERE primary_psychologist_id IS NOT NULL
    """,
    """
    CREATE INDEX idx_users_backup_psy ON users (backup_psychologist_id) WHERE backup_psychologist_id IS NOT NULL
    """,
    """
    CREATE INDEX idx_users_department ON users (department_id)
    """,
    """
    CREATE TABLE manager_scopes (
        id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        manager_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        scope_type      VARCHAR(12) NOT NULL CHECK (scope_type IN ('COMPANY', 'GROUP', 'DEPARTMENT')),
        department_id   UUID REFERENCES departments(id) ON DELETE CASCADE,
        group_id        UUID REFERENCES department_groups(id) ON DELETE CASCADE,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_scope_target CHECK (
            (scope_type = 'COMPANY'    AND department_id IS NULL     AND group_id IS NULL) OR
            (scope_type = 'GROUP'      AND department_id IS NULL     AND group_id IS NOT NULL) OR
            (scope_type = 'DEPARTMENT' AND department_id IS NOT NULL AND group_id IS NULL)
        ),
        CONSTRAINT uq_manager_scope UNIQUE NULLS NOT DISTINCT (manager_user_id, scope_type, department_id, group_id)
    )
    """,
    """
    CREATE TABLE invite_codes (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code_hash   VARCHAR(128) NOT NULL UNIQUE,
        expires_at  TIMESTAMPTZ NOT NULL,
        is_used     BOOLEAN NOT NULL DEFAULT FALSE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    """
    CREATE TABLE password_reset_tokens (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash  VARCHAR(128) NOT NULL UNIQUE,
        expires_at  TIMESTAMPTZ NOT NULL,
        is_used     BOOLEAN NOT NULL DEFAULT FALSE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    """
    CREATE TABLE user_imports (
        id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        created_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        status         VARCHAR(12) NOT NULL CHECK (status IN ('INVALID', 'READY', 'COMMITTED', 'EXPIRED')),
        file_name      VARCHAR(255) NOT NULL,
        total_rows     INTEGER NOT NULL,
        valid_rows     INTEGER NOT NULL,
        errors         JSONB NOT NULL DEFAULT '[]'::jsonb,
        rows_encrypted TEXT,
        expires_at     TIMESTAMPTZ NOT NULL,
        committed_at   TIMESTAMPTZ,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    """
    CREATE TABLE idempotency_keys (
        user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        endpoint                VARCHAR(120) NOT NULL,
        idempotency_key         UUID NOT NULL,
        request_hash            CHAR(64) NOT NULL,
        response_status         SMALLINT,
        response_body_encrypted TEXT,
        created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, endpoint, idempotency_key)
    )
    """,
    """
    CREATE INDEX idx_idempotency_created ON idempotency_keys (created_at)
    """,
    """
    CREATE TABLE psychology_cases (
        id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        case_code               VARCHAR(32) NOT NULL UNIQUE,
        employee_id             UUID REFERENCES users(id) ON DELETE SET NULL,
        psychologist_id         UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        status                  VARCHAR(25) NOT NULL DEFAULT 'PENDING_REVIEW'
                                CHECK (status IN (
                                    'PENDING_REVIEW', 'REVIEWED', 'SCHEDULED',
                                    'PLAN_ACTIVE', 'ARCHIVED', 'FROZEN_OFFBOARDED', 'PURGED'
                                )),
        reason_for_contact_encrypted TEXT,
        private_notes_encrypted TEXT,
        archived_at             TIMESTAMPTZ,
        purge_scheduled_at      TIMESTAMPTZ,
        created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    """
    CREATE UNIQUE INDEX uq_one_open_case_per_employee
        ON psychology_cases (employee_id)
        WHERE employee_id IS NOT NULL
          AND status NOT IN ('ARCHIVED', 'FROZEN_OFFBOARDED', 'PURGED')
    """,
    """
    CREATE TABLE notifications (
        id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        recipient_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        channel        VARCHAR(25) NOT NULL CHECK (channel IN ('IN_APP', 'EMAIL_DIGEST', 'EMAIL_IMMEDIATE')),
        priority       VARCHAR(25) NOT NULL DEFAULT 'NORMAL'
                       CHECK (priority IN ('NORMAL', 'HIGH_SOS', 'ADMIN_NO_CONTENT')),
        neutral_title  VARCHAR(255) NOT NULL,
        target_route   VARCHAR(255),
        is_read        BOOLEAN NOT NULL DEFAULT FALSE,
        email_sent_at  TIMESTAMPTZ,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    """
    CREATE INDEX idx_notif_digest_queue
       ON notifications (recipient_id, channel)
        WHERE channel = 'EMAIL_DIGEST' AND email_sent_at IS NULL
    """,
    """
    CREATE TABLE email_outbox (
        id                UUID PRIMARY KEY,
        notification_id   UUID REFERENCES notifications(id) ON DELETE SET NULL,
        recipient_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        template_code     VARCHAR(40) NOT NULL,
        payload_encrypted TEXT,
        status            VARCHAR(10) NOT NULL DEFAULT 'PENDING'
                          CHECK (status IN ('PENDING', 'SENT', 'CANCELLED', 'FAILED')),
        attempts          SMALLINT NOT NULL DEFAULT 0,
        next_attempt_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at        TIMESTAMPTZ,
        sent_at           TIMESTAMPTZ,
        created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_outbox_payload_cleared CHECK (status = 'PENDING' OR payload_encrypted IS NULL)
    )
    """,
    """
    CREATE INDEX idx_outbox_pending ON email_outbox (next_attempt_at) WHERE status = 'PENDING'
    """,
    """
    CREATE TABLE audit_logs (
        id           UUID NOT NULL DEFAULT gen_random_uuid(),
        category     VARCHAR(15) NOT NULL CHECK (category IN ('SECURITY', 'ADMINISTRATION', 'CLINICAL')),
        case_id      UUID,
        actor_id     UUID,
        action_code  VARCHAR(80) NOT NULL,
        metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (id, created_at),
        CONSTRAINT chk_case_is_clinical CHECK (case_id IS NULL OR category = 'CLINICAL')
    ) PARTITION BY RANGE (created_at)
    """,
    """
    CREATE INDEX idx_audit_category_time ON audit_logs (category, created_at DESC)
    """,
    """
    CREATE TABLE sos_hotlines (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        label       VARCHAR(120) NOT NULL,
        phone       VARCHAR(40) NOT NULL,
        hours_note  VARCHAR(200),
        info_url    VARCHAR(255),
        sort_order  INTEGER NOT NULL DEFAULT 0,
        is_active   BOOLEAN NOT NULL DEFAULT TRUE
    )
    """,
    """
    CREATE TABLE system_configs (
        config_key    VARCHAR(80) PRIMARY KEY,
        config_value  JSONB NOT NULL,
        updated_by    UUID REFERENCES users(id) ON DELETE SET NULL,
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    """
    CREATE INDEX idx_invite_user ON invite_codes (user_id)
    """,
    """
    CREATE INDEX idx_reset_user ON password_reset_tokens (user_id)
    """,
    """
    CREATE INDEX idx_cases_employee ON psychology_cases (employee_id)
    """,
    """
    CREATE INDEX idx_cases_psychologist ON psychology_cases (psychologist_id)
    """,
    """
    CREATE INDEX idx_outbox_recipient ON email_outbox (recipient_user_id) WHERE status = 'PENDING'
    """,
)

# Nhật ký kiểm toán: chỉ thêm mới. Trigger chặn cả chủ sở hữu bảng lỡ tay sửa hoặc xóa.
_AUDIT = (
    """
    CREATE FUNCTION prevent_audit_log_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
        RAISE EXCEPTION 'audit_logs is append-only';
    END;
    $$
    """,
    """
    CREATE TRIGGER trg_audit_logs_immutable
        BEFORE UPDATE OR DELETE ON audit_logs
        FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation()
    """,
    """
    CREATE TRIGGER trg_audit_logs_no_truncate
        BEFORE TRUNCATE ON audit_logs
        FOR EACH STATEMENT EXECUTE FUNCTION prevent_audit_log_mutation()
    """,
    # Phân vùng theo tháng, mốc UTC. Không cấp quyền gì trên từng phân vùng: ứng dụng chỉ được
    # đọc và ghi qua bảng cha.
    """
    CREATE FUNCTION audit_create_partition(month date) RETURNS void
        LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    DECLARE
        first_day date := date_trunc('month', month)::date;
        partition_name text := format('audit_logs_%s', to_char(first_day, 'YYYYMM'));
    BEGIN
        IF to_regclass(format('public.%I', partition_name)) IS NULL THEN
            EXECUTE format(
                'CREATE TABLE public.%I PARTITION OF public.audit_logs FOR VALUES FROM (%L) TO (%L)',
                partition_name,
                first_day::timestamp AT TIME ZONE 'UTC',
                (first_day + interval '1 month') AT TIME ZONE 'UTC'
            );
        END IF;
    END;
    $$
    """,
    # Mốc 24 tháng nằm trong hàm, nên role dọn dữ liệu không thể xóa nhật ký còn hạn lưu.
    """
    CREATE FUNCTION audit_drop_expired_partitions() RETURNS integer
        LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    DECLARE
        partition_name text;
        dropped integer := 0;
    BEGIN
        FOR partition_name IN
            SELECT c.relname
            FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
            WHERE i.inhparent = 'public.audit_logs'::regclass
              AND c.relname ~ '^audit_logs_[0-9]{6}$'
        LOOP
            IF to_date(right(partition_name, 6), 'YYYYMM') + interval '25 months'
               <= now() AT TIME ZONE 'UTC' THEN
                EXECUTE format('DROP TABLE public.%I', partition_name);
                dropped := dropped + 1;
            END IF;
        END LOOP;
        RETURN dropped;
    END;
    $$
    """,
    """
    SELECT audit_create_partition((date_trunc('month', now()) + make_interval(months => n))::date)
    FROM generate_series(-1, 12) AS n
    """,
)

_APP_TABLES = (
    "department_groups",
    "departments",
    "users",
    "manager_scopes",
    "invite_codes",
    "password_reset_tokens",
    "user_imports",
    "idempotency_keys",
    "psychology_cases",
    "notifications",
    "email_outbox",
    "sos_hotlines",
    "system_configs",
)

_GRANTS = (
    f"GRANT SELECT, INSERT, UPDATE, DELETE ON {', '.join(_APP_TABLES)} TO ww_app",
    "GRANT SELECT, INSERT ON audit_logs TO ww_app",
    "REVOKE ALL ON FUNCTION audit_create_partition(date) FROM PUBLIC",
    "REVOKE ALL ON FUNCTION audit_drop_expired_partitions() FROM PUBLIC",
    "GRANT EXECUTE ON FUNCTION audit_create_partition(date) TO ww_retention",
    "GRANT EXECUTE ON FUNCTION audit_drop_expired_partitions() TO ww_retention",
)


def upgrade() -> None:
    for statement in (*_TABLES, *_AUDIT, *_GRANTS):
        op.execute(statement)


def downgrade() -> None:
    op.execute("DROP TABLE audit_logs")
    op.execute("DROP FUNCTION audit_drop_expired_partitions()")
    op.execute("DROP FUNCTION audit_create_partition(date)")
    op.execute("DROP FUNCTION prevent_audit_log_mutation()")
    op.execute(f"DROP TABLE {', '.join(reversed(_APP_TABLES))}")
