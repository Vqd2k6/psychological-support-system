import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Flag } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { SosPanel } from '@/features/support/SosPanel'
import { api, newIdempotencyKey } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'

import { REPORT_LOCKED, REPORT_REASONS, type ReportReason, type ReportTarget } from './flowers'
import { gardenKeys } from './queries'

/** Hộp thoại dịu dàng khi lời nhắn cho thấy người viết có thể đang gặp nguy hiểm (FR-GAME-04). */
export function SafetyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bạn không một mình</DialogTitle>
          <DialogDescription>
            Có vẻ bạn đang trải qua khoảng thời gian khó khăn. Lời nhắn chưa được đăng và không được lưu lại. Nếu muốn,
            bạn có thể gọi ngay một trong các số dưới đây.
          </DialogDescription>
        </DialogHeader>
        <SosPanel title="Hỗ trợ ngay" />
        <DialogFooter>
          <Button asChild variant="outline">
            <Link to="/support">Mở trang Hỗ trợ ngay</Link>
          </Button>
          <DialogClose asChild>
            <Button>Quay lại khu vườn</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type ReportProps = {
  target: ReportTarget
  targetId: string
  canReport: boolean
  onReported: () => void
}

/** Báo cáo một bông hoa hoặc lời đáp với 4 lý do nhanh. Đang bị khóa thì chỉ hiện câu thông báo. */
export function ReportDialog({ target, targetId, canReport, onReported }: ReportProps) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ReportReason>('NEGATIVE')
  const queryClient = useQueryClient()
  const report = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/games/secret-garden/reports', {
          params: { header: { 'Idempotency-Key': newIdempotencyKey() } },
          body: { targetType: target, targetId, reason },
        }),
      ),
    onSuccess: async () => {
      setOpen(false)
      toast.success('Cảm ơn bạn. Nội dung này sẽ không hiện với bạn nữa.')
      onReported()
      await queryClient.invalidateQueries({ queryKey: gardenKeys.stats })
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.code === 'ERR-GAME-005') {
        await queryClient.invalidateQueries({ queryKey: gardenKeys.stats })
      }
    },
  })

  if (!canReport) return <p className="text-sm text-muted-foreground">{REPORT_LOCKED}</p>

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        report.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" className="min-h-11">
          <Flag aria-hidden />
          Báo cáo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Báo cáo {target === 'FLOWER' ? 'bông hoa' : 'lời đáp'} này</DialogTitle>
          <DialogDescription>Nội dung sẽ ẩn với bạn ngay. Không ai biết bạn đã báo cáo.</DialogDescription>
        </DialogHeader>
        <RadioGroup
          aria-label="Lý do báo cáo"
          value={reason}
          onValueChange={(value) => setReason(value as ReportReason)}
          className="grid gap-2"
        >
          {REPORT_REASONS.map((item) => (
            <Label
              key={item.value}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-3 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-secondary"
            >
              <RadioGroupItem value={item.value} />
              {item.label}
            </Label>
          ))}
        </RadioGroup>
        {report.error ? <FormError>{errorMessage(report.error)}</FormError> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Hủy</Button>
          </DialogClose>
          <Button disabled={report.isPending} onClick={() => report.mutate()}>
            Gửi báo cáo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
