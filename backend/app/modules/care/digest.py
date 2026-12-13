"""Email gom đầu ca và nhắc việc theo lịch (FR-NOTIF-02).

Chạy mỗi phút và chạy lại được: thông báo đã vào email thì có `email_sent_at`, lịch hẹn và kế hoạch
đã nhắc thì có ngày nhắc. Worker ngừng thì lần chạy sau gửi bù.
"""

from collections import defaultdict
from collections.abc import Collection
from datetime import date, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Clock
from app.core.db import unit_of_work
from app.modules.care import repository
from app.modules.care.erasure import ERASURE_ROUTE
from app.modules.configuration.public import email_digest_times
from app.modules.identity.public import Account, Accounts, UserStatus
from app.modules.notifications.public import (
    EmailQueue,
    EmailTemplate,
    NotificationChannel,
    add_notification,
    mark_emailed,
    pending_digest,
)

_TIMEZONE = ZoneInfo("Asia/Ho_Chi_Minh")
APPOINTMENT_NOTICE = "Bạn có một lịch trao đổi trong hôm nay"
REVIEW_NOTICE = "Có kế hoạch hỗ trợ đến hạn rà soát"
ERASURE_DUE_NOTICE = "Có yêu cầu xử lý dữ liệu đến hạn"


def latest_slot(now: datetime, times: list[str]) -> datetime:
    """Mốc gom gần nhất đã qua, theo giờ Việt Nam."""
    local = now.astimezone(_TIMEZONE)
    clocks = sorted(time.fromisoformat(value) for value in times)
    for day, clock in (
        *((local.date(), clock) for clock in reversed(clocks)),
        (local.date() - timedelta(days=1), clocks[-1]),
    ):
        slot = datetime.combine(day, clock, _TIMEZONE)
        if slot <= local:
            return slot
    raise AssertionError("mốc cuối của hôm qua luôn đã qua")


class Digest:
    def __init__(
        self, *, accounts: Accounts, emails: EmailQueue, clock: Clock, public_base_url: str
    ) -> None:
        self._accounts = accounts
        self._emails = emails
        self._clock = clock
        self._login_url = f"{public_base_url}/login"

    async def run(self, db: AsyncSession, *, everything: bool = False) -> int:
        """Trả số email vừa xếp vào hàng đợi. `everything` gom ngay, không đợi mốc (lệnh tay)."""
        async with unit_of_work(db):
            now = self._clock.now()
            times = await email_digest_times(db)
            today = now.astimezone(_TIMEZONE).date()
            queued = 0
            reviews: list[UUID] = []
            # Nhắc việc trong ngày đi cùng đợt gom đầu tiên, không sớm hơn.
            morning = datetime.combine(today, time.fromisoformat(min(times)), _TIMEZONE)
            if now >= morning:
                queued += await self._remind_appointments(db, today, now)
                reviews = await self._remind_reviews(db, today)
                reviews += await self._remind_erasures(db, today)
            before = now + timedelta(minutes=1) if everything else latest_slot(now, times)
            return queued + await self._send(db, before, reviews, now)

    async def _active(self, db: AsyncSession, ids: Collection[UUID]) -> dict[UUID, Account]:
        found = await self._accounts.find_many(db, ids)
        return {k: v for k, v in found.items() if v.status is UserStatus.ACTIVE}

    def _email(
        self, db: AsyncSession, person: Account, template: EmailTemplate, **values: str
    ) -> None:
        self._emails.enqueue(
            db,
            recipient_user_id=person.id,
            to=person.email,
            template=template,
            values={"fullName": person.full_name, "loginUrl": self._login_url, **values},
        )

    async def _remind_appointments(self, db: AsyncSession, today: date, now: datetime) -> int:
        end = datetime.combine(today + timedelta(days=1), time(), _TIMEZONE)
        due = await repository.appointments_to_remind(db, now, end, today)
        ids = {person for _, case in due for person in (case.employee_id, case.psychologist_id)}
        people = await self._active(db, [i for i in ids if i is not None])
        queued = 0
        for appointment, case in due:
            appointment.reminded_on = today
            for user_id, route in (
                (case.employee_id, "/employee/progress"),
                (case.psychologist_id, f"/psychologist/cases/{case.id}"),
            ):
                if user_id is None or user_id not in people:
                    continue
                add_notification(
                    db, recipient_id=user_id, neutral_title=APPOINTMENT_NOTICE, target_route=route
                )
                self._email(db, people[user_id], EmailTemplate.APPOINTMENT_REMINDER)
                queued += 1
        return queued

    async def _remind_reviews(self, db: AsyncSession, today: date) -> list[UUID]:
        notices = []
        for plan, case in await repository.plans_to_review(db, today):
            plan.review_notified_on = today
            if case.psychologist_id is not None:
                notices.append(
                    add_notification(
                        db,
                        recipient_id=case.psychologist_id,
                        neutral_title=REVIEW_NOTICE,
                        target_route=f"/psychologist/cases/{case.id}",
                        channel=NotificationChannel.EMAIL_DIGEST,
                    )
                )
        return notices

    async def _remind_erasures(self, db: AsyncSession, today: date) -> list[UUID]:
        """Yêu cầu xóa sớm tới hạn trong hôm nay: nhắc người thực hiện và Quản trị, một lần."""
        end = datetime.combine(today + timedelta(days=1), time(), _TIMEZONE)
        due = await repository.erasures_due(db, end)
        if not due:
            return []
        admins = await self._accounts.lock_active_admins(db)
        recipients = {admin: "/admin/erasure-requests" for admin in admins}
        for row in due:
            row.due_notified_on = today
            if row.assigned_psy_id is not None:
                recipients[row.assigned_psy_id] = ERASURE_ROUTE
        return [
            add_notification(
                db,
                recipient_id=user_id,
                neutral_title=ERASURE_DUE_NOTICE,
                target_route=route,
                channel=NotificationChannel.EMAIL_DIGEST,
            )
            for user_id, route in recipients.items()
        ]

    async def _send(
        self, db: AsyncSession, before: datetime, also: list[UUID], now: datetime
    ) -> int:
        """Mỗi người một email, gộp mọi thông báo chờ gom."""
        rows = await pending_digest(db, before, also)
        unread: defaultdict[UUID, int] = defaultdict(int)
        for row in rows:
            if not row.is_read:
                unread[row.recipient_id] += 1
        people = await self._active(db, unread.keys())
        for user_id, person in people.items():
            self._email(db, person, EmailTemplate.DIGEST, count=str(unread[user_id]))
        # Đã đọc trong ứng dụng hoặc người nhận bị khóa thì không cần email nữa.
        await mark_emailed(db, [row.id for row in rows], now)
        return len(people)
