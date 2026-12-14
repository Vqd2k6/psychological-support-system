/** Máy demo (build với VITE_DEMO_NOTICE) chạy AI thật khi chưa xác nhận AI không lưu dữ liệu. */
const DEMO = Boolean(import.meta.env.VITE_DEMO_NOTICE)

export function DemoNotice({ shown = DEMO }: { shown?: boolean }) {
  if (!shown) return null
  return (
    <p role="note" className="bg-sunny px-4 py-1.5 text-center text-sm text-sunny-foreground">
      <strong>Bản thử nghiệm:</strong> chỉ dùng thông tin giả, không nhập chuyện thật của bạn.
    </p>
  )
}
