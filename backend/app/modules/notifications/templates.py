"""Nội dung email. Không nhắc tới tình trạng tâm lý của ai, vì hộp thư công ty có thể bị xem."""

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from enum import StrEnum


class EmailTemplate(StrEnum):
    INVITATION = "INVITATION"
    PASSWORD_RESET = "PASSWORD_RESET"  # noqa: S105
    SOS_ALERT = "SOS_ALERT"
    SOS_ESCALATED_NOTICE = "SOS_ESCALATED_NOTICE"
    DIGEST = "DIGEST"
    APPOINTMENT_REMINDER = "APPOINTMENT_REMINDER"
    ERASURE_COMPLETED = "ERASURE_COMPLETED"


@dataclass(frozen=True, slots=True)
class RenderedEmail:
    subject: str
    text: str


def _invitation(values: Mapping[str, str]) -> RenderedEmail:
    return RenderedEmail(
        subject="Mã mời kích hoạt tài khoản WorkWell",
        text=(
            f"Chào {values['fullName']},\n\n"
            "Công ty đã tạo tài khoản WorkWell cho bạn.\n\n"
            f"Mã mời: {values['code']}\n"
            f"Kích hoạt tại: {values['activationUrl']}\n\n"
            "Mã có hiệu lực 72 giờ và chỉ dùng được một lần. "
            "Nếu mã hết hạn, hãy liên hệ Quản trị để nhận mã mới.\n\n"
            "WorkWell\n"
        ),
    )


def _password_reset(values: Mapping[str, str]) -> RenderedEmail:
    return RenderedEmail(
        subject="Đặt lại mật khẩu WorkWell",
        text=(
            f"Chào {values['fullName']},\n\n"
            "Bạn vừa yêu cầu đặt lại mật khẩu. Mở liên kết sau để tiếp tục:\n"
            f"{values['resetUrl']}\n\n"
            "Liên kết có hiệu lực 30 phút và chỉ dùng được một lần. "
            "Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu của bạn không thay đổi.\n\n"
            "WorkWell\n"
        ),
    )


def _sos_alert(values: Mapping[str, str]) -> RenderedEmail:
    # Hộp thư công ty có thể bị người khác xem: không tên nhân viên, không nội dung, không "SOS".
    return RenderedEmail(
        subject="WorkWell: có thông báo cần bạn xem ngay",
        text=(
            f"Chào {values['fullName']},\n\n"
            "Bạn có một thông báo khẩn trong WorkWell. Vui lòng đăng nhập để xem:\n"
            f"{values['loginUrl']}\n\n"
            "WorkWell\n"
        ),
    )


def _sos_escalated_notice(values: Mapping[str, str]) -> RenderedEmail:
    return RenderedEmail(
        subject="WorkWell: có việc cần Quản trị chú ý",
        text=(
            f"Chào {values['fullName']},\n\n"
            "Có một việc khẩn trong WorkWell đang chờ người xử lý. "
            "Vui lòng đăng nhập để xem và nhắc người phụ trách:\n"
            f"{values['loginUrl']}\n\n"
            "WorkWell\n"
        ),
    )


def _digest(values: Mapping[str, str]) -> RenderedEmail:
    return RenderedEmail(
        subject=f"WorkWell: bạn có {values['count']} cập nhật mới đang chờ xem",
        text=(
            f"Chào {values['fullName']},\n\n"
            f"Bạn có {values['count']} cập nhật mới trong WorkWell. Vui lòng đăng nhập để xem:\n"
            f"{values['loginUrl']}\n\n"
            "WorkWell\n"
        ),
    )


def _appointment_reminder(values: Mapping[str, str]) -> RenderedEmail:
    return RenderedEmail(
        subject="WorkWell: bạn có một lịch trao đổi trong hôm nay",
        text=(
            f"Chào {values['fullName']},\n\n"
            "Bạn có một lịch trao đổi trong hôm nay. Vui lòng đăng nhập để xem chi tiết:\n"
            f"{values['loginUrl']}\n\n"
            "WorkWell\n"
        ),
    )


def _erasure_completed(values: Mapping[str, str]) -> RenderedEmail:
    return RenderedEmail(
        subject="WorkWell: yêu cầu xử lý dữ liệu của bạn đã hoàn tất",
        text=(
            f"Chào {values['fullName']},\n\n"
            "Yêu cầu xử lý dữ liệu bạn gửi tới WorkWell đã được thực hiện xong. "
            "Nếu cần trao đổi thêm, hãy liên hệ đầu mối dữ liệu của công ty.\n\n"
            "WorkWell\n"
        ),
    )


_RENDERERS: Mapping[EmailTemplate, Callable[[Mapping[str, str]], RenderedEmail]] = {
    EmailTemplate.INVITATION: _invitation,
    EmailTemplate.PASSWORD_RESET: _password_reset,
    EmailTemplate.SOS_ALERT: _sos_alert,
    EmailTemplate.SOS_ESCALATED_NOTICE: _sos_escalated_notice,
    EmailTemplate.DIGEST: _digest,
    EmailTemplate.APPOINTMENT_REMINDER: _appointment_reminder,
    EmailTemplate.ERASURE_COMPLETED: _erasure_completed,
}


def render(template: EmailTemplate, values: Mapping[str, str]) -> RenderedEmail:
    return _RENDERERS[template](values)
