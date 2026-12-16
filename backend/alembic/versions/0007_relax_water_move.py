"""Mở rộng loại hoạt động thư giãn: thêm WATER và MOVE, giữ SENSES và WRITING cho chứng chỉ cũ."""

from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

_OLD_ACTIVITIES = "'BREATH', 'SENSES', 'WRITING'"
_NEW_ACTIVITIES = "'WATER', 'BREATH', 'MOVE', 'SENSES', 'WRITING'"


def _activities(allowed: str) -> None:
    op.execute(
        "ALTER TABLE relax_certificates"
        " DROP CONSTRAINT relax_certificates_activity_type_check,"
        f" ADD CONSTRAINT relax_certificates_activity_type_check CHECK (activity_type IN ({allowed}))"
    )


def upgrade() -> None:
    _activities(_NEW_ACTIVITIES)


def downgrade() -> None:
    # Chỉ dùng khi phát triển: bỏ chứng chỉ của hai loại mới trước khi thu hẹp ràng buộc.
    op.execute("DELETE FROM relax_certificates WHERE activity_type IN ('WATER', 'MOVE')")
    _activities(_OLD_ACTIVITIES)
