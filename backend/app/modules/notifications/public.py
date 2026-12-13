"""Cửa duy nhất để module khác gửi email và ghi thông báo trong ứng dụng."""

from app.modules.notifications.mailer import Mailer, SmtpMailer
from app.modules.notifications.service import (
    URGENT,
    EmailQueue,
    NotificationChannel,
    NotificationPriority,
    add_notification,
    delete_unread,
    dispatch_outbox,
)
from app.modules.notifications.templates import EmailTemplate

__all__ = [
    "URGENT",
    "EmailQueue",
    "EmailTemplate",
    "Mailer",
    "NotificationChannel",
    "NotificationPriority",
    "SmtpMailer",
    "add_notification",
    "delete_unread",
    "dispatch_outbox",
]
