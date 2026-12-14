import { useQuery } from '@tanstack/react-query'
import { Filter } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { FormError } from '@/components/FormAlert'
import { FormField, SelectField } from '@/components/FormField'
import { PageTitle } from '@/components/PageTitle'
import { Pagination } from '@/components/Pagination'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'

import { AUDIT_ACTION_LABEL, AUDIT_CATEGORY_LABEL } from './labels'
import { auditQuery, PAGE_SIZE, type AuditFilters, type AuditLog } from './queries'

type Category = keyof typeof AUDIT_CATEGORY_LABEL
type Draft = { category: Category | ''; actionCode: string; from: string; to: string }

const CATEGORIES = Object.keys(AUDIT_CATEGORY_LABEL) as Category[]
const ACTIONS = Object.entries(AUDIT_ACTION_LABEL).sort(([, left], [, right]) => left.localeCompare(right, 'vi'))
const DAY = /^\d{4}-\d{2}-\d{2}$/

function readDraft(params: URLSearchParams): Draft {
  const category = params.get('category') as Category | null
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  return {
    category: category && CATEGORIES.includes(category) ? category : '',
    actionCode: params.get('actionCode') ?? '',
    from: DAY.test(from) ? from : '',
    to: DAY.test(to) ? to : '',
  }
}

/** Ngày chọn theo giờ Việt Nam: từ đầu ngày `from` đến hết ngày `to`. */
function toFilters(draft: Draft, page: number): AuditFilters {
  return {
    page,
    limit: PAGE_SIZE,
    sort: '-createdAt',
    ...(draft.category ? { category: draft.category } : {}),
    ...(draft.actionCode ? { actionCode: draft.actionCode } : {}),
    ...(draft.from ? { from: `${draft.from}T00:00:00+07:00` } : {}),
    ...(draft.to ? { to: `${draft.to}T23:59:59.999+07:00` } : {}),
  }
}

function Row({ log }: { log: AuditLog }) {
  const label = AUDIT_ACTION_LABEL[log.actionCode]
  const hasMetadata = Object.keys(log.metadata).length > 0
  return (
    <li className="grid gap-1 rounded-xl border bg-card p-4">
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold">{label ?? log.actionCode}</span>
        {label ? <code className="text-xs text-muted-foreground">{log.actionCode}</code> : null}
      </span>
      <span className="text-sm text-muted-foreground">
        {formatDateTime(log.createdAt)} · {AUDIT_CATEGORY_LABEL[log.category]} · {log.actor?.fullName ?? 'Hệ thống'}
      </span>
      {hasMetadata ? (
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer content-center text-primary">Chi tiết</summary>
          <pre className="overflow-x-auto rounded-lg bg-muted p-2 text-xs">{JSON.stringify(log.metadata, null, 2)}</pre>
        </details>
      ) : null}
    </li>
  )
}

/**
 * Nhật ký hệ thống: thao tác Bảo mật và Quản trị, chỉ đọc. Backend không trả sự kiện tâm lý (có hồ sơ, gửi phiên,
 * SOS), vì chỉ riêng việc ai có sự kiện đó đã lộ người đang được hỗ trợ.
 */
export function AuditLogPage() {
  const [params, setParams] = useSearchParams()
  const applied = readDraft(params)
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [draft, setDraft] = useState(applied)
  const [problem, setProblem] = useState<string | null>(null)
  const list = useQuery(auditQuery(toFilters(applied, page)))
  const go = (next: Draft, nextPage = 1) =>
    setParams({
      ...Object.fromEntries(Object.entries(next).filter(([, value]) => value)),
      ...(nextPage > 1 ? { page: String(nextPage) } : {}),
    })

  return (
    <div className="grid gap-4">
      <PageTitle>Nhật ký hệ thống</PageTitle>
      <p className="text-muted-foreground">
        Các thao tác bảo mật và quản trị, mới nhất trước. Nhật ký không có sự kiện tâm lý của nhân viên.
      </p>
      <form
        noValidate
        aria-label="Lọc nhật ký"
        className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          if (draft.from && draft.to && draft.from > draft.to)
            return setProblem('Ngày bắt đầu phải trước ngày kết thúc.')
          setProblem(null)
          go(draft)
        }}
      >
        <SelectField
          label="Nhóm"
          value={draft.category}
          onChange={(event) => setDraft({ ...draft, category: event.target.value as Category | '' })}
        >
          <option value="">Tất cả</option>
          {CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {AUDIT_CATEGORY_LABEL[value]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Hành động"
          value={draft.actionCode}
          onChange={(event) => setDraft({ ...draft, actionCode: event.target.value })}
        >
          <option value="">Tất cả</option>
          {draft.actionCode && !AUDIT_ACTION_LABEL[draft.actionCode] ? (
            <option value={draft.actionCode}>{draft.actionCode}</option>
          ) : null}
          {ACTIONS.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </SelectField>
        <FormField
          label="Từ ngày"
          type="date"
          value={draft.from}
          onChange={(event) => setDraft({ ...draft, from: event.target.value })}
        />
        <FormField
          label="Đến ngày"
          type="date"
          value={draft.to}
          onChange={(event) => setDraft({ ...draft, to: event.target.value })}
        />
        <Button type="submit" className="min-h-11">
          <Filter aria-hidden />
          Lọc
        </Button>
      </form>
      {problem ? <FormError>{problem}</FormError> : null}
      {list.isPending ? (
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      ) : list.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(list.error)}
        </p>
      ) : list.data.data.length === 0 ? (
        <p className="text-muted-foreground">Không có mục nào khớp bộ lọc.</p>
      ) : (
        <>
          <ul className="grid gap-2">
            {list.data.data.map((log) => (
              <Row key={log.id} log={log} />
            ))}
          </ul>
          <Pagination
            page={page}
            limit={PAGE_SIZE}
            total={list.data.meta.total}
            onPage={(value) => go(applied, value)}
            label="Trang nhật ký"
          />
        </>
      )}
    </div>
  )
}
