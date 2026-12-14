import { Pencil, Plus } from 'lucide-react'
import type { ComponentProps, ReactElement, ReactNode } from 'react'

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
  title: string
  description: ReactNode
  open: boolean
  /** Gọi cả khi mở và khi đóng: nơi dùng đặt lại nháp và lỗi của lần trước. */
  onOpenChange: (open: boolean) => void
  /** Kiểm tra ở giao diện rồi gửi. */
  onSubmit: () => void
  pending: boolean
  submitLabel: string
  error?: string | null
  children: ReactNode
}

/** Hộp thoại chứa một form tạo hoặc sửa: tiêu đề, các ô, lỗi chung, nút "Để sau" và nút gửi. */
export function FormDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogTrigger asChild>{props.trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.description}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            props.onSubmit()
          }}
        >
          {props.children}
          {props.error ? <FormError>{props.error}</FormError> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Để sau
              </Button>
            </DialogClose>
            <Button type="submit" disabled={props.pending}>
              {props.submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** "Đang bật" / "Đang tắt" cho từ khóa, câu gợi ý, đường dây nóng. */
export function ActiveLabel({ active }: { active: boolean }) {
  return active ? (
    <span className="text-primary">Đang bật</span>
  ) : (
    <span className="text-muted-foreground">Đang tắt</span>
  )
}

/** Nút "Sửa" của một dòng. Tên trong `aria-label` để trình đọc màn hình phân biệt các dòng. */
export function EditButton({ name, ...props }: { name: string } & ComponentProps<typeof Button>) {
  return (
    <Button variant="outline" size="sm" className="min-h-11" aria-label={`Sửa ${name}`} {...props}>
      <Pencil aria-hidden />
      Sửa
    </Button>
  )
}

/** Nút "Thêm …" ở đầu danh sách. */
export function AddButton({ children, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button {...props}>
      <Plus aria-hidden />
      {children}
    </Button>
  )
}
