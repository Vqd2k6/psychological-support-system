import { useState, type ReactElement, type ReactNode } from 'react'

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

type Props = {
  /** Nút mở hộp thoại (một phần tử, gắn qua `asChild`). */
  trigger: ReactElement
  title: ReactNode
  description: ReactNode
  /** Bước 2. Bỏ trống thì chỉ có một bước. */
  confirmDescription?: ReactNode
  confirmLabel: string
  destructive?: boolean
  /** Trả về khi xong thì đóng hộp thoại; lỗi (reject) thì giữ hộp thoại để hiện `error`. */
  onConfirm: () => Promise<unknown>
  pending: boolean
  error?: ReactNode
  /** Gọi khi mở hoặc đóng, để xóa lỗi của lần trước. */
  onReset?: () => void
}

/** Hộp xác nhận cho thao tác khó hoàn tác: bước 1 nói rõ hậu quả, bước 2 hỏi lại. */
export function ConfirmDialog(props: Props) {
  const { trigger, title, description, confirmDescription, confirmLabel, destructive, pending, error } = props
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const twoSteps = confirmDescription !== undefined
  const last = twoSteps ? 2 : 1
  const variant = destructive ? 'destructive' : 'default'

  async function confirm() {
    try {
      await props.onConfirm()
      setStep(0)
    } catch {
      // Lỗi hiện qua `error`; hộp thoại giữ nguyên để người dùng đọc.
    }
  }

  return (
    <Dialog
      open={step > 0}
      onOpenChange={(next) => {
        setStep(next ? 1 : 0)
        props.onReset?.()
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{step === 2 ? 'Bạn chắc chắn chứ?' : title}</DialogTitle>
          <DialogDescription>{step === 2 ? confirmDescription : description}</DialogDescription>
        </DialogHeader>
        {step === last && error ? <FormError>{error}</FormError> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Để sau</Button>
          </DialogClose>
          {step === last ? (
            <Button variant={variant} disabled={pending} onClick={() => void confirm()}>
              {confirmLabel}
            </Button>
          ) : (
            <Button variant={variant} onClick={() => setStep(2)}>
              Tiếp tục
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
