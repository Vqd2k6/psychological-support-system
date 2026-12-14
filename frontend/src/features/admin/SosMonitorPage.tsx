import { useQuery } from '@tanstack/react-query'
import { Siren } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Pagination } from '@/components/Pagination'
import { errorMessage } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'

import { formatWaiting } from './labels'
import { PAGE_SIZE, sosQuery, type AdminSosEscalation } from './queries'

function PsychologistLink({ name, title }: { name: string; title: string }) {
  const to = `/admin/users?${new URLSearchParams({ role: 'PSYCHOLOGIST', q: name })}`
  return (
    <span>
      {title}:{' '}
      <Link to={to} className="font-medium text-primary underline underline-offset-4">
        {name}
      </Link>
    </span>
  )
}

function Row({ item }: { item: AdminSosEscalation }) {
  return (
    <li className="grid gap-2 rounded-xl border-2 border-sos bg-card p-4">
      <span className="flex items-center gap-2 font-semibold text-sos">
        <Siren aria-hidden className="size-5" />
        Đã chờ {formatWaiting(item.waitingWorkingMinutes)} trong giờ làm việc
      </span>
      <span className="text-sm text-muted-foreground">Báo Quản trị lúc {formatDateTime(item.notifiedAt)}</span>
      <span className="flex flex-wrap gap-x-4 gap-y-1">
        <PsychologistLink title="Tâm lý viên chính" name={item.primaryPsychologist.fullName} />
        <PsychologistLink title="Tâm lý viên dự phòng" name={item.backupPsychologist.fullName} />
      </span>
    </li>
  )
}

/**
 * SCR-ADM-01: ca SOS cả hai Tâm lý viên chưa tiếp nhận. Zero-PII: không có tên, phòng ban hay id của nhân viên,
 * không có nội dung. Việc của Quản trị là liên hệ hai Tâm lý viên, hoặc đánh dấu vắng mặt ở trang nhân sự.
 */
export function SosMonitorPage() {
  const [page, setPage] = useState(1)
  const list = useQuery(sosQuery(page))

  return (
    <div className="grid gap-4">
      <PageTitle>Ca SOS quá hạn</PageTitle>
      <p className="text-muted-foreground">
        Ca khẩn mà cả Tâm lý viên chính và dự phòng chưa tiếp nhận. Hãy liên hệ trực tiếp hai người dưới đây; nếu một
        người vắng mặt, mở trang nhân sự của họ để đánh dấu vắng mặt, hệ thống sẽ chuyển ca sang người còn lại.
      </p>
      {list.isPending ? (
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      ) : list.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(list.error)}
        </p>
      ) : list.data.data.length === 0 ? (
        <p className="text-muted-foreground">Không có ca SOS nào quá hạn.</p>
      ) : (
        <>
          <p aria-live="polite" className="font-semibold">
            {list.data.meta.total} ca đang chờ
          </p>
          <ul className="grid gap-3">
            {list.data.data.map((item, index) => (
              // API không trả id ca (Zero-PII), nên dùng thời điểm báo kèm vị trí làm khóa.
              <Row key={`${item.notifiedAt}-${index}`} item={item} />
            ))}
          </ul>
        </>
      )}
      <Pagination
        page={page}
        limit={PAGE_SIZE}
        total={list.data?.meta.total ?? 0}
        onPage={setPage}
        label="Trang danh sách ca SOS quá hạn"
      />
    </div>
  )
}
