"""Bản đồ rạn của Khu vườn bí mật (D51): vị trí hoa, người hái, 5 loài mới.

Mỗi bông chỉ một người hái và đọc, nên một báo cáo là đủ để ẩn: bỏ ngưỡng tự ẩn 3 báo cáo.
"""

from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

_OLD_TYPES = "'DAISY', 'TULIP', 'SUNFLOWER', 'LAVENDER', 'CHERRY'"
_ADDED_TYPES = "'KELP', 'SEA_FAN', 'MUSHROOM', 'SEA_LILY', 'PEARL'"


def _types(allowed: str) -> None:
    op.execute(
        "ALTER TABLE secret_garden_flowers"
        " DROP CONSTRAINT secret_garden_flowers_flower_type_check,"
        f" ADD CONSTRAINT secret_garden_flowers_flower_type_check CHECK (flower_type IN ({allowed}))"
    )


def upgrade() -> None:
    op.execute(
        "ALTER TABLE secret_garden_flowers"
        " ADD COLUMN pos_x REAL,"
        " ADD COLUMN pos_y REAL,"
        " ADD COLUMN picked_by UUID REFERENCES users(id) ON DELETE SET NULL,"
        " ADD COLUMN picked_at TIMESTAMPTZ"
    )
    # Hoa trồng trước khi có bản đồ được rải ngẫu nhiên trên rạn.
    op.execute("UPDATE secret_garden_flowers SET pos_x = random(), pos_y = random()")
    op.execute(
        "ALTER TABLE secret_garden_flowers"
        " ALTER COLUMN pos_x SET NOT NULL,"
        " ALTER COLUMN pos_y SET NOT NULL,"
        " ADD CONSTRAINT chk_flower_position"
        "     CHECK (pos_x BETWEEN 0 AND 1 AND pos_y BETWEEN 0 AND 1),"
        " ADD CONSTRAINT chk_flower_picked CHECK (picked_by IS NULL OR picked_at IS NOT NULL)"
    )
    _types(f"{_OLD_TYPES}, {_ADDED_TYPES}")
    op.execute("CREATE INDEX idx_flowers_picked_by ON secret_garden_flowers (picked_by, picked_at)")
    op.execute(
        "CREATE INDEX idx_flowers_on_reef ON secret_garden_flowers (created_at)"
        " WHERE status = 'VISIBLE' AND picked_at IS NULL"
    )
    op.execute("DELETE FROM system_configs WHERE config_key = 'secret_garden_auto_hide_reports'")


def downgrade() -> None:
    # Chỉ dùng khi phát triển: hoa thuộc loài mới bị bỏ, hoa đã hái lại nở trên rạn.
    op.execute(
        "DELETE FROM secret_garden_flowers"
        " WHERE flower_type IN ('KELP', 'SEA_FAN', 'MUSHROOM', 'SEA_LILY', 'PEARL')"
    )
    _types(_OLD_TYPES)
    op.execute("DROP INDEX idx_flowers_on_reef")
    op.execute("DROP INDEX idx_flowers_picked_by")
    op.execute(
        "ALTER TABLE secret_garden_flowers"
        " DROP CONSTRAINT chk_flower_picked,"
        " DROP CONSTRAINT chk_flower_position,"
        " DROP COLUMN picked_at,"
        " DROP COLUMN picked_by,"
        " DROP COLUMN pos_y,"
        " DROP COLUMN pos_x"
    )
