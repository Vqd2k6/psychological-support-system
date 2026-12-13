import { CircleAlert, CircleCheck } from 'lucide-react'
import type { ReactNode } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'

/** Thông báo lỗi của cả form. `role="alert"` để trình đọc màn hình đọc ngay. */
export function FormError({ children }: { children: ReactNode }) {
  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )
}

/** Thông báo thành công, dùng `role="status"` để không ngắt lời trình đọc màn hình. */
export function FormSuccess({ children }: { children: ReactNode }) {
  return (
    <Alert role="status">
      <CircleCheck aria-hidden />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )
}
