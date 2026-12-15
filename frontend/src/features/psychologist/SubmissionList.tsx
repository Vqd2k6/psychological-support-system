import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { Pagination } from '@/components/Pagination'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'

import { Badge } from './CaseList'
import { CASES_PAGE_SIZE, submissionsQuery, type SubmissionFilter, type SubmissionItem } from './queries'

const FILTERS: { value: SubmissionFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ đọc' },
  { value: 'READ', label: 'Đã đọc' },
]

const EMPTY: Record<SubmissionFilter, string> = {
  ALL: 'Chưa có phiên chat hay bài tự đánh giá nào được gửi tới bạn.',
  PENDING: 'Không có bài nào chờ đọc.',
  READ: 'Chưa có bài nào đã đọc.',
}

function SubmissionCard({ item }: { item: SubmissionItem }) {
  return (
    <Link
      to={`/psychologist/cases/${item.caseId}/submissions/${item.id}`}
      className="grid gap-2 rounded-xl border bg-card p-4 hover:border-primary focus-visible:border-primary"
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{item.employee?.fullName ?? 'Định danh đã được xóa'}</span>
        <span className="flex flex-wrap gap-1">
          {item.sos ? <Badge className="border-sos bg-sos-bg text-sos">SOS</Badge> : null}
          {item.reviewedAt ? (
            <Badge className="border-border text-muted-foreground">Đã đọc</Badge>
          ) : (
            <Badge className="border-primary text-primary">Chưa đọc</Badge>
          )}
        </span>
      </span>
      <span>{item.kind === 'CHAT' ? `Phiên chat: ${item.title ?? 'Không tên'}` : 'Bài tự đánh giá'}</span>
      <span className="text-sm text-muted-foreground">
        {[item.employee?.departmentName, item.caseCode, `Gửi lúc ${formatDateTime(item.submittedAt)}`]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </Link>
  )
}

type Props = {
  status: SubmissionFilter
  page: number
  onStatus: (status: SubmissionFilter) => void
  onPage: (page: number) => void
}

/** Tab "Báo cáo & Phiên chat" (FR-PSY-01): SOS chưa đọc, rồi chờ đọc, rồi đã đọc; mới nhất trước. */
export function SubmissionList({ status, page, onStatus, onPage }: Props) {
  const list = useQuery(submissionsQuery(status, page))
  const total = list.data?.meta.total ?? 0

  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Lọc theo trạng thái đọc" className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <Button
            key={filter.value}
            variant={filter.value === status ? 'default' : 'outline'}
            aria-pressed={filter.value === status}
            onClick={() => onStatus(filter.value)}
          >
            {filter.label}
          </Button>
        ))}
      </div>
      {list.isPending ? (
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      ) : list.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(list.error)}
        </p>
      ) : list.data.data.length === 0 ? (
        <p className="text-muted-foreground">{EMPTY[status]}</p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {list.data.data.map((item) => (
            <li key={item.id}>
              <SubmissionCard item={item} />
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} limit={CASES_PAGE_SIZE} total={total} onPage={onPage} label="Trang danh sách bài gửi" />
    </div>
  )
}
