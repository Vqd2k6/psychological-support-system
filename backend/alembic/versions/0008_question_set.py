"""Đánh phiên bản bộ câu hỏi của bài tự đánh giá (D53).

Bài chỉ lưu chỉ số phương án, nên phải biết nó thuộc bộ câu nào mới đọc đúng. Bài đã có thuộc bộ 1.
Nháp đang mở chuyển sang `EXPIRED`: câu trả lời cho câu hỏi cũ không được hoàn tất thành bài bộ 2.
Ca SOS của nháp vẫn đọc được như thường.
"""

from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE assessment_submissions"
        " ADD COLUMN question_set SMALLINT NOT NULL DEFAULT 1"
        " CONSTRAINT assessment_submissions_question_set_check CHECK (question_set IN (1, 2))"
    )
    op.execute("UPDATE assessment_submissions SET status = 'EXPIRED' WHERE status = 'DRAFT'")


def downgrade() -> None:
    # Phiên bản cũ đọc mọi bài bằng bộ câu 1. Chỉ dùng khi phát triển: bài bộ 2 bị bỏ.
    op.execute("DELETE FROM assessment_submissions WHERE question_set <> 1")
    op.execute("ALTER TABLE assessment_submissions DROP COLUMN question_set")
