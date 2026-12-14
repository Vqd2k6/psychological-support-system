import { useMutation } from '@tanstack/react-query'
import { CheckCircle2, Hand } from 'lucide-react'
import { useId, useState } from 'react'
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
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'

import { OUTCOME_LABEL } from './labels'
import { useRefreshPortal, type SosOutcome, type SosSummary } from './queries'

/** Người khác đã tiếp nhận hoặc đã kết luận khác: báo câu của backend rồi tải lại để thấy trạng thái mới. */
function isConflict(error: unknown): boolean {
  return error instanceof ApiError && (error.code === 'ERR-SOS-001' || error.code === 'ERR-SOS-002')
}

/** "Tiếp nhận" dừng đồng hồ leo thang; banner đỏ vẫn giữ tới khi có kết luận (D32). */
export function AcceptButton({ sos }: { sos: SosSummary }) {
  const refresh = useRefreshPortal()
  const accept = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/psychologist/sos-escalations/{id}/accept', { params: { path: { id: sos.id } } })),
    onSuccess: async () => {
      toast.success('Đã tiếp nhận ca. Đồng hồ leo thang đã dừng.')
      await refresh()
    },
    onError: async (error) => {
      toast.error(errorMessage(error))
      if (isConflict(error)) await refresh()
    },
  })

  if (sos.acceptedAt) return null
  return (
    <Button disabled={accept.isPending} onClick={() => accept.mutate()}>
      <Hand aria-hidden />
      Tiếp nhận
    </Button>
  )
}

/** Kết luận ca (bao hàm tiếp nhận). Chọn một trong hai, rồi xác nhận. */
export function OutcomeDialog({ sos }: { sos: SosSummary }) {
  const [open, setOpen] = useState(false)
  const [outcome, setOutcome] = useState<SosOutcome | null>(null)
  const [missing, setMissing] = useState(false)
  const id = useId()
  const refresh = useRefreshPortal()
  const conclude = useMutation({
    mutationFn: async (value: SosOutcome) =>
      unwrap(
        await api.PUT('/psychologist/sos-escalations/{id}/outcome', {
          params: { path: { id: sos.id } },
          body: { outcome: value },
        }),
      ),
    onSuccess: async () => {
      setOpen(false)
      toast.success('Đã ghi kết luận. Ca không còn trên banner đỏ.')
      await refresh()
    },
    onError: async (error) => {
      if (isConflict(error)) await refresh()
    },
  })

  if (sos.reviewOutcome) return null
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setOutcome(null)
        setMissing(false)
        conclude.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <CheckCircle2 aria-hidden />
          Kết luận ca
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (outcome) conclude.mutate(outcome)
            else setMissing(true)
          }}
        >
          <DialogHeader>
            <DialogTitle>Kết luận ca SOS</DialogTitle>
            <DialogDescription>
              Kết luận tắt banner đỏ và không sửa lại được. Nếu chưa tiếp nhận, hệ thống ghi nhận bạn tiếp nhận luôn.
            </DialogDescription>
          </DialogHeader>
          <RadioGroup
            aria-label="Kết luận"
            aria-describedby={missing ? `${id}-missing` : undefined}
            value={outcome ?? ''}
            onValueChange={(value) => {
              setOutcome(value as SosOutcome)
              setMissing(false)
            }}
            className="gap-2"
          >
            {(['CONFIRMED_RISK', 'FALSE_POSITIVE'] as const).map((value) => (
              <Label
                key={value}
                htmlFor={`${id}-${value}`}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-card px-3 py-2 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-secondary"
              >
                <RadioGroupItem id={`${id}-${value}`} value={value} className="mt-1" />
                <span className="grid gap-0.5">
                  <span className="font-semibold">{OUTCOME_LABEL[value]}</span>
                  <span className="text-sm text-muted-foreground">
                    {value === 'CONFIRMED_RISK'
                      ? 'Có nguy cơ thật; ca được tính vào số liệu SOS ẩn danh.'
                      : 'Không có nguy cơ; ca bị loại khỏi số liệu SOS của Dashboard Quản lý.'}
                  </span>
                </span>
              </Label>
            ))}
          </RadioGroup>
          {missing ? (
            <p id={`${id}-missing`} role="alert" className="text-sm text-destructive">
              Hãy chọn một kết luận.
            </p>
          ) : null}
          {conclude.isError ? <FormError>{errorMessage(conclude.error)}</FormError> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" type="button">
                Để sau
              </Button>
            </DialogClose>
            <Button type="submit" disabled={conclude.isPending}>
              Ghi kết luận
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
