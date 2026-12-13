import { useQuery } from '@tanstack/react-query'
import { ExternalLink, Phone } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { Card, CardContent } from '@/components/ui/card'

import { hotlinesQuery, safeExternalUrl, telHref } from './hotlines'

/**
 * SCR-PUB-04: hỗ trợ trực tiếp khẩn cấp. Mở được khi chưa đăng nhập.
 * Số 115 luôn hiện kể cả khi không tải được danh sách: đây là lưới an toàn cuối cùng.
 */
export function SupportPage() {
  const heading = useRef<HTMLHeadingElement>(null)
  const hotlines = useQuery(hotlinesQuery)

  useEffect(() => {
    document.title = 'Hỗ trợ khẩn cấp · WorkWell'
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
        {hotlines.isPending ? (
          <p role="status" className="text-muted-foreground">
            Đang tải danh sách…
          </p>
        ) : hotlines.isError ? (
          <p role="alert" className="text-muted-foreground">
            Chưa tải được danh sách đường dây. Bạn vẫn có thể gọi 115 ngay.
          </p>
        ) : (
          <>
            <ul className="grid gap-3">
              {hotlines.data.hotlines.map((line) => {
                const info = safeExternalUrl(line.infoUrl)
                return (
                  <li key={`${line.label}-${line.phone}`}>
                    <Card className="gap-2 py-4">
                      <CardContent className="grid gap-2 px-4">
                        <p className="font-semibold">{line.label}</p>
                        {line.hoursNote ? <p className="text-sm text-muted-foreground">{line.hoursNote}</p> : null}
                        <div className="flex flex-wrap gap-2">
                          <a
                            href={telHref(line.phone)}
                            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-4 font-semibold text-primary-foreground"
                          >
                            <Phone className="size-4" aria-hidden />
                            Gọi {line.phone}
                          </a>
                          {info ? (
                            <a
                              href={info}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-11 items-center gap-2 rounded-md border px-4 text-sm font-medium"
                            >
                              Thông tin thêm
                              <ExternalLink className="size-4" aria-hidden />
                              <span className="sr-only">(mở thẻ mới)</span>
                            </a>
                          ) : null}
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                )
              })}
            </ul>
            <p className="text-sm text-muted-foreground">{hotlines.data.workingHoursNotice}</p>
          </>
        )}
      </section>

      <p className="text-sm text-muted-foreground">
        WorkWell không theo dõi 24/7. Tin nhắn gửi ngoài giờ làm việc sẽ được Tâm lý viên phản hồi vào giờ làm việc kế
        tiếp.
      </p>
    </div>
  )
}
