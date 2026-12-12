"""Cửa duy nhất để module khác gửi email."""

from app.modules.notifications.mailer import Mailer, SmtpMailer
from app.modules.notifications.service import EmailQueue, dispatch_outbox
from app.modules.notifications.templates import EmailTemplate

__all__ = ["EmailQueue", "EmailTemplate", "Mailer", "SmtpMailer", "dispatch_outbox"]
