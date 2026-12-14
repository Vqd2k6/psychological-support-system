import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/api/errors'
import { formatDate, formatDateTime } from '@/lib/format'
import { cn } from 'cn'

import { CASE_STATUS_LABEL, REVIEW_STATE_LABEL } from './labels'
import { CASES_PAGE_SIZE, casesQuery, type CaseSummary, type CaseTab, type PlanReviewState } from './queries'

const REVIEW_TONE: Record<PlanReviewState, string> = {
  OVERDUE: 'border-destructive text-destructive',
  DUE_TODAY: 'border-primary text-primary',
  ON_TRACK: 'border-border text-muted-foreground',
}

export function Badge({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold', className)}>
      {children}
    </span>
  )
}

const CLOSED: ReadonlySet<CaseSummary['status']> = new Set(['ARCHIVED', 'FROZEN_OFFBOARDED', 'PURGED'])

function CaseCard({ item }: { item: CaseSummary }) {
  const name = item.employee?.fullName ?? 'Định danh đã được xóa'
  // Hồ sơ đã đóng không còn việc phải làm: bỏ nhãn chờ đọc và nhãn kế hoạch.
  const open = !CLOSED.has(item.status)
  return (
    <Link
      to={`/psychologist/cases/${item.id}`}
      className="grid gap-2 rounded-xl border bg-card p-4 hover:border-primary focus-visible:border-primary"
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{name}</span>
        <span className="flex flex-wrap gap-1">
          {item.hasOpenSos ? <Badge className="border-sos bg-sos-bg text-sos">SOS</Badge> : null}
          {open && item.pendingSubmissions > 0 ? (
            <Badge className="border-primary text-primary">{item.pendingSubmissions} bài chờ đọc</Badge>
          ) : null}
          {open && item.plan ? (
            <Badge className={REVIEW_TONE[item.plan.reviewState]}>{REVIEW_STATE_LABEL[item.plan.reviewState]}</Badge>
          ) : null}
        </span>
      </span>
      <span className="text-sm text-muted-foreground">
        {[item.employee?.departmentName, item.caseCode, CASE_STATUS_LABEL[item.status]].filter(Boolean).join(' · ')}
      </span>
      <span className="text-sm text-muted-foreground">
        {open && item.plan ? `Rà soát ngày ${formatDate(item.plan.reviewDate)} · ` : ''}
        Hoạt động gần nhất {formatDateTime(item.lastActivityAt)}
      </span>
    </Link>
  )
}

const EMPTY: Record<CaseTab, string> = {
  ACTIVE: 'Chưa có hồ sơ nào đang mở.',
  PLANS: 'Chưa có kế hoạch hỗ trợ nào đang chạy.',
  ARCHIVED: 'Chưa có hồ sơ nào được lưu trữ.',
  FROZEN: 'Không có hồ sơ đóng băng.',
}

type Props = {
  tab: CaseTab
  q: string
  page: number
  onSearch: (q: string) => void
  onPage: (page: number) => void
}

/** Một tab danh sách hồ sơ: tìm theo tên, phân trang theo API. */
export function CaseList({ tab, q, page, onSearch, onPage }: Props) {
  const cases = useQuery(casesQuery(tab, q, page))
  const total = cases.data?.meta.total ?? 0
  const pages = Math.max(1, Math.ceil(total / CASES_PAGE_SIZE))

  return (
    <div className="grid gap-3">
      <form
        role="search"
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          onSearch(String(new FormData(event.currentTarget).get('q') ?? '').trim())
        }}
      >
        <Input
          name="q"
          aria-label="Tìm theo tên nhân viên"
          placeholder="Tìm theo tên"
          defaultValue={q}
          maxLength={100}
        />
        <Button type="submit" variant="outline">
          <Search aria-hidden />
          Tìm
        </Button>
      </form>
      {cases.isPending ? (
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      ) : cases.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(cases.error)}
        </p>
      ) : cases.data.data.length === 0 ? (
        <p className="text-muted-foreground">{q ? `Không có hồ sơ nào khớp “${q}”.` : EMPTY[tab]}</p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {cases.data.data.map((item) => (
            <li key={item.id}>
              <CaseCard item={item} />
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav aria-label="Trang danh sách hồ sơ" className="flex items-center justify-between gap-2">
          <Button variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Trang trước
          </Button>
          <span className="text-sm text-muted-foreground">
            Trang {page}/{pages}
          </span>
          <Button variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>
            Trang sau
          </Button>
        </nav>
      ) : null}
    </div>
  )
}
