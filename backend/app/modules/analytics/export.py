"""Xuất Dashboard ra CSV hoặc PDF. Chỉ nhận số liệu đã ẩn ô, nên tệp không thể lộ hơn màn hình."""

import csv
import html
import io
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.modules.analytics.schemas import SENSITIVE_SUMMARY, DashboardCell, DashboardOverview

# Font có dấu tiếng Việt (giấy phép trong thư mục fonts/).
_FONT = "DejaVuSans"
_FONT_FILE = Path(__file__).parent / "fonts" / "DejaVuSans.ttf"

_SUMMARY_LABELS = (
    ("unique_ai_employees", "Số nhân viên đã trò chuyện với AI"),
    ("ai_adoption_rate_percent", "Tỷ lệ độ phủ AI (%)"),
    ("total_ai_sessions", "Tổng số phiên trò chuyện AI"),
    ("submitted_chat_sessions", "Phiên nhân viên chủ động gửi"),
    ("confirmed_sos_sessions", "Ca an toàn đã xác nhận"),
    ("structured_assessments", "Bài tự đánh giá đã nộp"),
    ("unique_submitters", "Số nhân viên đã gửi Tâm lý viên"),
    ("submission_rate_percent", "Tỷ lệ chuyển gửi (%)"),
    ("active_plans", "Kế hoạch hỗ trợ lập trong kỳ"),
)
_CODE_LABELS = {
    "WORKLOAD": "Khối lượng công việc",
    "MOTIVATION": "Động lực",
    "ROLE_AUTONOMY": "Vai trò và quyền tự chủ",
    "RECOGNITION_FAIRNESS": "Ghi nhận và công bằng",
    "RELATIONSHIP_ENV": "Quan hệ và môi trường",
    "FATIGUE_HEALTH": "Mệt mỏi và sức khỏe",
    "PERSONAL_EXTERNAL": "Chuyện cá nhân, bên ngoài",
    "SAFETY_RISK": "Nguy cơ an toàn",
    "STABLE_OTHER": "Ổn định hoặc khác",
    "L1_STABLE": "Mức 1 - Ổn định",
    "L2_MILD": "Mức 2 - Nhẹ",
    "L3_MODERATE": "Mức 3 - Vừa",
    "L4_HIGH": "Mức 4 - Cao",
    "L5_CRITICAL": "Mức 5 - Rất cao",
    "NEW": "Mới",
    "IN_PROGRESS": "Đang hỗ trợ",
    "IMPROVING": "Đang cải thiện",
    "STABILIZED": "Đã ổn định",
    "NEEDS_FOLLOWUP": "Cần theo dõi thêm",
}

RESTRICTED_NOTICE = (
    "Số liệu về hỗ trợ tâm lý chỉ xem theo Tháng hoặc Quý để bảo vệ riêng tư, "
    "nên tệp này không có các số đó."
)

Row = tuple[str, str, str]


def _text(value: object) -> str:
    return "-" if value is None else str(value)


def rows_of(data: DashboardOverview) -> list[Row]:
    """(nhóm, chỉ số, giá trị) — một nguồn cho cả CSV và PDF."""
    rows: list[Row] = [("Tổng quan", "Nhân viên đang làm việc", _text(data.scope.active_employees))]
    rows += [
        ("Tổng quan", label, _text(getattr(data.summary, name)))
        for name, label in _SUMMARY_LABELS
        if not (data.sensitive_restricted and name in SENSITIVE_SUMMARY)
    ]
    series: tuple[tuple[str, list[DashboardCell]], ...] = (
        ("Nhóm vấn đề", data.issue_category_distribution),
        ("Mức độ cần hỗ trợ", data.severity_distribution_latest_per_case),
        ("Tiến triển", data.progress_distribution_latest_per_case),
    )
    rows += [
        (group, _CODE_LABELS.get(cell.code, cell.code), str(cell.count))
        for group, cells in series
        for cell in cells
    ]
    rows += [
        ("Thư giãn và trò chơi", "Bài thư giãn hoàn thành", str(data.wellness.relax_completed)),
        ("Thư giãn và trò chơi", "Lượt chơi trò chơi", str(data.wellness.games_played)),
    ]
    return rows


def _header(data: DashboardOverview) -> list[str]:
    period = data.period
    lines = [
        f"Phạm vi: {data.scope.name}",
        f"Kỳ: {period.from_:%d/%m/%Y} - {period.to:%d/%m/%Y}",
        f"Ô dưới {data.k_threshold} người được ẩn để bảo vệ quyền riêng tư.",
    ]
    if data.sensitive_restricted:
        lines.append(RESTRICTED_NOTICE)
    return lines


def _safe(cell: str) -> str:
    """Bảng tính coi ô bắt đầu bằng = + - @ là công thức; tên phòng ban do người dùng nhập."""
    return f"'{cell}" if cell.startswith(("=", "+", "@")) else cell


def to_csv(data: DashboardOverview) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    for line in _header(data):
        writer.writerow([_safe(line)])
    writer.writerow(["Nhóm", "Chỉ số", "Giá trị"])
    writer.writerows([[_safe(value) for value in row] for row in rows_of(data)])
    # BOM để Excel đọc đúng dấu tiếng Việt.
    return buffer.getvalue().encode("utf-8-sig")


def to_pdf(data: DashboardOverview) -> bytes:
    if _FONT not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont(_FONT, str(_FONT_FILE)))
    title = ParagraphStyle("title", fontName=_FONT, fontSize=15, leading=20)
    body = ParagraphStyle("body", fontName=_FONT, fontSize=9, leading=13)
    table = Table(
        [["Nhóm", "Chỉ số", "Giá trị"], *[list(row) for row in rows_of(data)]],
        colWidths=[110, 260, 80],
        repeatRows=1,
    )
    table.setStyle(
        TableStyle(
            [
                ("FONT", (0, 0), (-1, -1), _FONT, 9),
                ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("ALIGN", (2, 0), (2, -1), "RIGHT"),
            ]
        )
    )
    buffer = io.BytesIO()
    document = SimpleDocTemplate(buffer, pagesize=A4, title="Seahorses - Báo cáo thống kê ẩn danh")
    # Paragraph đọc chuỗi như XML, nên tên phòng ban phải được thoát ký tự.
    lines = [Paragraph(html.escape(line), body) for line in _header(data)]
    document.build([Paragraph("Báo cáo thống kê ẩn danh", title), *lines, Spacer(1, 10), table])
    return buffer.getvalue()
