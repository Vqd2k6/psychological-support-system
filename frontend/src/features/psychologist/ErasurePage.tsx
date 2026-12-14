import { useMutation, useQuery } from '@tanstack/react-query'
import { Eraser } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { SelectField } from '@/components/FormField'
import { PageTitle } from '@/components/PageTitle'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'

import { Badge } from './CaseList'
import { ERASURE_STATUS_LABEL } from './labels'
import { erasuresQuery, useRefreshPortal, type ErasureRequest, type ErasureStatus } from './queries'

const FILTERS: (ErasureStatus | 'ALL')[] = ['ALL', 'RECEIVED', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_RETAINED']
const DONE: ReadonlySet<ErasureStatus> = new Set(['COMPLETED', 'PARTIALLY_RETAINED'])

/** Thực hiện xóa, xác nhận 2 bước. Kết quả do hệ thống tự quyết theo việc có ca SOS hay không (D25). */
function ExecuteDialog({ request }: { request: ErasureRequest }) {
  const refresh = useRefreshPortal()
  const execute = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/psychologist/erasure-requests/{reqId}/execute', { params: { path: { reqId: request.id } } }),
      ),
    onSuccess: async ({ data }) => {
      toast.success(
        data.status === 'PARTIALLY_RETAINED'
          ? 'Đã xóa dữ liệu tâm lý. Metadata ca SOS được giữ theo quy định.'
          : 'Đã xóa dữ liệu tâm lý của người này.',
      )
      await refresh()
    },
  })
  const openSos = execute.error instanceof ApiError && execute.error.code === 'ERR-ERA-003'

  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive">
          <Eraser aria-hidden />
          Thực hiện xóa/ẩn danh
        </Button>
      }
      title={`Xóa dữ liệu tâm lý của ${request.employee.fullName}?`}
      description={
        'Xóa tin nhắn chat, bài tự đánh giá, ghi chú, lời khuyên, lịch hẹn, kế hoạch, check-in và phiếu đánh giá.' +
        (request.hasSosRecords
          ? ' Người này có ca SOS nên metadata ca (không nội dung) được giữ 24 tháng theo quy định.'
          : '')
      }
      confirmDescription="Không khôi phục được sau khi xóa."
      confirmLabel="Xóa vĩnh viễn"
      destructive
      pending={execute.isPending}
      onConfirm={() => execute.mutateAsync()}
      onReset={() => execute.reset()}
      error={
        execute.isError ? (
          <>
            {errorMessage(execute.error)}
            {openSos ? (
              <>
                {' '}
                <Link to="/psychologist" className="font-semibold underline underline-offset-4">
                  Xem ca SOS chưa kết luận
                </Link>
              </>
            ) : null}
          </>
        ) : null
      }
    />
  )
}

function RequestCard({ request }: { request: ErasureRequest }) {
  const done = DONE.has(request.status)
  return (
    <li className="grid gap-2 rounded-xl border bg-card p-4">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{request.employee.fullName}</span>
        <span className="flex flex-wrap gap-1">
          <Badge>{ERASURE_STATUS_LABEL[request.status]}</Badge>
          {request.overdue && !done ? <Badge className="border-destructive text-destructive">Quá hạn</Badge> : null}
        </span>
      </span>
      <span className="text-sm text-muted-foreground">
        Nhận lúc {formatDateTime(request.requestedAt)} · Hạn xử lý {formatDateTime(request.dueAt)}
        {request.completedAt ? ` · Xong lúc ${formatDateTime(request.completedAt)}` : ''}
      </span>
      {done ? null : (
        <>
          <span className="text-sm">
            Kết quả sẽ là:{' '}
            <strong>
              {request.hasSosRecords ? 'xóa dữ liệu, giữ metadata ca SOS 24 tháng' : 'xóa toàn bộ dữ liệu tâm lý'}
            </strong>
          </span>
          <ExecuteDialog request={request} />
        </>
      )}
    </li>
  )
}

/** SCR-PSY-05: yêu cầu xóa sớm Quản trị giao cho mình. Chưa xong và gần hạn lên trước. */
export function ErasurePage() {
  const [filter, setFilter] = useState<ErasureStatus | 'ALL'>('ALL')
  const list = useQuery(erasuresQuery(filter))

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <PageTitle>Yêu cầu xóa sớm</PageTitle>
        <p className="text-muted-foreground">
          Quản trị chuyển yêu cầu của người đã nghỉ việc sang bạn. Hệ thống tự chọn kết quả theo việc người đó có ca SOS
          hay không.
        </p>
      </div>
      <SelectField
        label="Trạng thái"
        className="w-fit"
        value={filter}
        onChange={(event) => setFilter(event.target.value as ErasureStatus | 'ALL')}
      >
        {FILTERS.map((value) => (
          <option key={value} value={value}>
            {value === 'ALL' ? 'Tất cả' : ERASURE_STATUS_LABEL[value]}
          </option>
        ))}
      </SelectField>
      {list.isPending ? (
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      ) : list.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(list.error)}
        </p>
      ) : list.data.length === 0 ? (
        <p className="text-muted-foreground">Không có yêu cầu nào.</p>
      ) : (
        <ul className="grid gap-3">
          {list.data.map((request) => (
            <RequestCard key={request.id} request={request} />
          ))}
        </ul>
      )}
    </div>
  )
}
