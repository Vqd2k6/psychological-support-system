"""Cửa duy nhất để module khác gửi email và ghi thông báo trong ứng dụng."""

from app.modules.notifications.bus import SESSION_KEY as BUS_SESSION_KEY
from app.modules.notifications.bus import NotificationBus
from app.modules.notifications.mailer import Mailer, SmtpMailer
from app.modules.notifications.service import (
    URGENT,
    EmailQueue,
    NotificationChannel,
    NotificationPriority,
    add_notification,
    delete_all_for,
    delete_unread,
    dispatch_outbox,
    mark_emailed,
    pending_digest,
)
from app.modules.notifications.templates import EmailTemplate

__all__ = [
    "BUS_SESSION_KEY",
    "URGENT",
    "EmailQueue",
    "EmailTemplate",
    "Mailer",
    "NotificationBus",
    "NotificationChannel",
    "NotificationPriority",
    "SmtpMailer",
    "add_notification",
    "delete_all_for",
    "delete_unread",
    "dispatch_outbox",
    "mark_emailed",
    "pending_digest",
]
