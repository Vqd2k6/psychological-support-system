"""Nháp tự đánh giá quá 24 giờ chuyển sang `EXPIRED` thay vì nằm mãi ở `DRAFT`.

Nháp hết hạn vẫn giữ nguyên câu đã kích hoạt SOS, để Tâm lý viên đọc được từ ca SOS.
"""

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def _constraints(statuses: str, complete_unless: str) -> None:
    op.execute(
        "ALTER TABLE assessment_submissions"
        " DROP CONSTRAINT assessment_submissions_status_check,"
        " DROP CONSTRAINT chk_submitted_is_complete,"
        f" ADD CONSTRAINT assessment_submissions_status_check CHECK (status IN ({statuses})),"
        " ADD CONSTRAINT chk_submitted_is_complete CHECK ("
        f"     {complete_unless}"
        "     OR (case_id IS NOT NULL AND quiz_choices IS NOT NULL AND submitted_at IS NOT NULL)"
        " )"
    )


def upgrade() -> None:
    _constraints("'DRAFT', 'SUBMITTED', 'EXPIRED'", "status <> 'SUBMITTED'")


def downgrade() -> None:
    # Phiên bản cũ không có trạng thái này. Chỉ dùng khi phát triển: nháp hết hạn bị bỏ.
    op.execute("DELETE FROM assessment_submissions WHERE status = 'EXPIRED'")
    _constraints("'DRAFT', 'SUBMITTED'", "status = 'DRAFT'")
