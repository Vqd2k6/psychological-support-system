"""Ứng dụng Celery và lịch chạy định kỳ."""

from celery import Celery
from celery.schedules import crontab

from app.core.config import get_settings
from app.core.redis import CELERY_DB


def create_celery() -> Celery:
    settings = get_settings()
    celery = Celery("workwell", broker=settings.redis_db(CELERY_DB), include=["app.workers.tasks"])
    celery.conf.update(
        timezone="Asia/Ho_Chi_Minh",
        enable_utc=True,
        task_ignore_result=True,
        # Worker chết giữa chừng thì task được giao lại, nên mọi task phải chạy lại được.
        task_acks_late=True,
        task_reject_on_worker_lost=True,
        worker_prefetch_multiplier=1,
        worker_hijack_root_logger=False,
        broker_connection_retry_on_startup=True,
        broker_transport_options={
            "visibility_timeout": 3600,
            "socket_timeout": 3,
            "socket_connect_timeout": 3,
        },
        beat_schedule={
            "dispatch-email-outbox": {
                "task": "dispatch_email_outbox",
                "schedule": 60.0,
                # Lượt quét cũ hơn một phút là thừa; không để dồn lại khi worker ngừng lâu.
                "options": {"expires": 55},
            },
            # Đồng hồ SOS: chốt ca chờ AI quá 30 giây và leo thang ca quá giờ (docs/08 mục 4.2).
            "tick-sos-escalations": {
                "task": "tick_sos_escalations",
                "schedule": 60.0,
                "options": {"expires": 55},
            },
            # Email gom đầu ca và nhắc việc: task tự biết mốc gom nào đã qua.
            "send-email-digest": {
                "task": "send_email_digest",
                "schedule": 60.0,
                "options": {"expires": 55},
            },
            # Xóa dữ liệu của người nghỉ việc đã hết hạn lưu trữ.
            "purge-offboarded": {
                "task": "purge_offboarded",
                "schedule": crontab(hour="2", minute="0"),
            },
            "generate-signal-summaries": {
                "task": "generate_signal_summaries",
                "schedule": 60.0,
                "options": {"expires": 55},
            },
            "purge-expired-data": {
                "task": "purge_expired_data",
                "schedule": crontab(minute="17"),
            },
            "maintain-audit-partitions": {
                "task": "maintain_audit_partitions",
                "schedule": crontab(hour="2", minute="30"),
            },
        },
    )
    return celery


celery_app = create_celery()
