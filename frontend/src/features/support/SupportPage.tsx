import { Phone } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { HotlineList } from './SosPanel'

/**
 * SCR-PUB-04: hỗ trợ trực tiếp khẩn cấp. Mở được khi chưa đăng nhập.
 * Số 115 luôn hiện kể cả khi không tải được danh sách: đây là lưới an toàn cuối cùng.
 */
export function SupportPage() {
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    document.title = 'Hỗ trợ khẩn cấp · Seahorses'
    // Đưa focus tới tiêu đề để trình đọc màn hình đọc ngay (khi mở tự động do SOS).
    heading.current?.focus()
  }, [])

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none">
        Hỗ trợ trực tiếp khẩn cấp
      </h1>

      <div className="rounded-lg border-2 border-sos bg-sos-bg p-5 text-sos">
        <p className="text-lg font-bold">Nếu bạn hoặc ai đó đang gặp nguy hiểm ngay lúc này, hãy gọi 115.</p>
        <a
          href="tel:115"
          className="mt-3 inline-flex h-12 items-center gap-2 rounded-md bg-sos px-5 text-base font-bold text-sos-bg"
        >
          <Phone className="size-5" aria-hidden />
          Gọi 115
        </a>
      </div>

      <section aria-labelledby="hotlines-title" className="grid gap-3">
        <h2 id="hotlines-title" className="text-lg font-semibold">
          Đường dây hỗ trợ
        </h2>
        <HotlineList skip115 />
      </section>

      <p className="text-sm text-muted-foreground">
        Seahorses không theo dõi 24/7. Tin nhắn gửi ngoài giờ làm việc sẽ được Tâm lý viên phản hồi vào giờ làm việc kế
        tiếp.
      </p>
    </div>
  )
}
