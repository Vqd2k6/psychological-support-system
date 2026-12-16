import { cn } from 'cn'

/** Máy demo (build với VITE_DEMO_NOTICE) chạy AI thật khi chưa xác nhận AI không lưu dữ liệu. */
const DEMO = Boolean(import.meta.env.VITE_DEMO_NOTICE)

export function DemoNotice({ shown = DEMO }: { shown?: boolean }) {
  if (!shown) return null
  return (
    <p role="note" data-demo-notice="" className="bg-sunny px-4 py-1.5 text-center text-sm text-sunny-foreground">
      <strong>Bản thử nghiệm:</strong> chỉ dùng thông tin giả, không nhập chuyện thật của bạn.
    </p>
  )
}

/**
 * Máy demo chạy AI bằng gói miễn phí (build với VITE_FREE_AI_NOTICE, đi cùng
 * `ALLOW_GEMINI_API_KEY`). Điều khoản đồng ý nói AI không lưu dữ liệu, điều đó chưa đúng ở đây.
 */
export function DemoAiNotice({
  shown = Boolean(import.meta.env.VITE_FREE_AI_NOTICE),
  className,
}: {
  shown?: boolean
  className?: string
}) {
  if (!shown) return null
  return (
    <p role="note" className={cn('bg-sunny px-4 py-2 text-sm text-sunny-foreground', className)}>
      <strong>Bản thử nghiệm:</strong> trợ lý AI đang chạy gói miễn phí của Google; Google có thể lưu và đọc nội dung.
      Chỉ nhập thông tin giả.
    </p>
  )
}
