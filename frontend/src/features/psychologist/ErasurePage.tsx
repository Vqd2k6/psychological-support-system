import { useMutation, useQuery } from '@tanstack/react-query'
import { Eraser } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { PageTitle } from '@/components/PageTitle'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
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
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const refresh = useRefreshPortal()
  const execute = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/psychologist/erasure-requests/{reqId}/execute', { params: { path: { reqId: request.id } } }),
      ),
    onSuccess: async ({ data }) => {
      setStep(0)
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
    <Dialog
      open={step > 0}
      onOpenChange={(next) => {
        setStep(next ? 1 : 0)
        execute.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button variant="destructive">
          <Eraser aria-hidden />
          Thực hiện xóa/ẩn danh
        </Button>
      </DialogTrigger>
      <DialogContent>
        {step === 1 ? (
          <>
            <DialogHeader>
              <DialogTitle>Xóa dữ liệu tâm lý của {request.employee.fullName}?</DialogTitle>
              <DialogDescription>
                Xóa tin nhắn chat, bài tự đánh giá, ghi chú, lời khuyên, lịch hẹn, kế hoạch, check-in và phiếu đánh giá.
                {request.hasSosRecords
                  ? ' Người này có ca SOS nên metadata ca (không nội dung) được giữ 24 tháng theo quy định.'
                  : ''}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Để sau</Button>
              </DialogClose>
              <Button variant="destructive" onClick={() => setStep(2)}>
                Tiếp tục
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Bạn chắc chắn chứ?</DialogTitle>
              <DialogDescription>Không khôi phục được sau khi xóa.</DialogDescription>
            </DialogHeader>
            {execute.isError ? (
              <FormError>
                {errorMessage(execute.error)}
                {openSos ? (
                  <>
                    {' '}
                    <Link to="/psychologist" className="font-semibold underline underline-offset-4">
                      Xem ca SOS chưa kết luận
                    </Link>
                  </>
                ) : null}
              </FormError>
            ) : null}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Để sau</Button>
              </DialogClose>
              <Button variant="destructive" disabled={execute.isPending} onClick={() => execute.mutate()}>
                Xóa vĩnh viễn
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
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
      <div className="grid w-fit gap-1.5">
        <Label htmlFor="erasure-filter">Trạng thái</Label>
        <select
          id="erasure-filter"
          value={filter}
          onChange={(event) => setFilter(event.target.value as ErasureStatus | 'ALL')}
          className="h-11 rounded-md border border-input bg-background px-3"
        >
          {FILTERS.map((value) => (
            <option key={value} value={value}>
              {value === 'ALL' ? 'Tất cả' : ERASURE_STATUS_LABEL[value]}
            </option>
          ))}
        </select>
      </div>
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
