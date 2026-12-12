"""Nội dung email. Không nhắc tới tình trạng tâm lý của ai, vì hộp thư công ty có thể bị xem."""

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from enum import StrEnum


class EmailTemplate(StrEnum):
    INVITATION = "INVITATION"
    PASSWORD_RESET = "PASSWORD_RESET"  # noqa: S105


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


_RENDERERS: Mapping[EmailTemplate, Callable[[Mapping[str, str]], RenderedEmail]] = {
    EmailTemplate.INVITATION: _invitation,
    EmailTemplate.PASSWORD_RESET: _password_reset,
}


def render(template: EmailTemplate, values: Mapping[str, str]) -> RenderedEmail:
    return _RENDERERS[template](values)
