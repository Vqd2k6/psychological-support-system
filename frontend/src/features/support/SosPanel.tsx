import { useQuery } from '@tanstack/react-query'
import { ExternalLink, Phone } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

import { Card, CardContent } from '@/components/ui/card'
import type { components } from '@/lib/api/schema'

import { hotlinesQuery, safeExternalUrl, telHref } from './hotlines'

/** Khối SOS backend trả về (sự kiện `sos_triggered` của chat, kết quả kiểm câu mở). */
export type SosBlock = Omit<components['schemas']['SosBlock'], 'state'>

interface Line {
  label: string
  phone: string
  hours: string | null
  infoUrl: string | null
}

/**
 * Danh sách đường dây nóng. Có `lines` (từ khối SOS) thì hiện đúng danh sách đó;
 * không có thì tải danh sách công khai. Tải lỗi vẫn còn số 115 ở khối bao ngoài.
 * `skip115`: bỏ dòng 115 khi khối bao ngoài đã có nút "Gọi 115" riêng, để không hiện hai lần.
 */
export function HotlineList({ lines, skip115 = false }: { lines?: SosBlock['hotlines']; skip115?: boolean }) {
  const publicList = useQuery({ ...hotlinesQuery, enabled: lines === undefined })

  if (lines !== undefined) {
    return (
      <Lines skip115={skip115} lines={lines.map((line) => ({ ...line, hours: line.hours ?? null, infoUrl: null }))} />
    )
  }
  if (publicList.isPending) {
    return (
      <p role="status" className="text-muted-foreground">
        Đang tải danh sách…
      </p>
    )
  }
  if (publicList.isError) {
    return (
      <p role="alert" className="text-muted-foreground">
        Chưa tải được danh sách đường dây. Bạn vẫn có thể gọi 115 ngay.
      </p>
    )
  }
  return (
    <>
      <Lines
        skip115={skip115}
        lines={publicList.data.hotlines.map((line) => ({
          label: line.label,
          phone: line.phone,
          hours: line.hoursNote,
          infoUrl: line.infoUrl,
        }))}
      />
      <p className="text-sm text-muted-foreground">{publicList.data.workingHoursNotice}</p>
    </>
  )
}

function Lines({ lines, skip115 }: { lines: Line[]; skip115: boolean }) {
  const shown = skip115 ? lines.filter((line) => telHref(line.phone) !== 'tel:115') : lines
  if (shown.length === 0) return null
  return (
    <ul className="grid gap-3">
      {shown.map((line) => {
        const info = safeExternalUrl(line.infoUrl)
        return (
          <li key={`${line.label}-${line.phone}`}>
            <Card className="gap-2 py-4">
              <CardContent className="grid gap-2 px-4">
                <p className="font-semibold">{line.label}</p>
                {line.hours ? <p className="text-sm text-muted-foreground">{line.hours}</p> : null}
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
  )
}

const DEFAULT_MESSAGE = 'Nếu bạn hoặc ai đó đang gặp nguy hiểm ngay lúc này, hãy gọi 115 hoặc đến cơ sở y tế gần nhất.'

interface SosPanelProps {
  /** Nội dung từ backend. Không có (ví dụ tải lại trang giữa ca SOS) thì dùng câu mặc định và danh sách công khai. */
  block?: SosBlock
  title?: string
  /** Chuyển focus tới tiêu đề khi khối tự mở, để trình đọc màn hình đọc ngay (SCR-PUB-04). */
  focusOnMount?: boolean
  /** Phần thêm ở cuối khối, ví dụ trạng thái và nút "Tiếp tục khi bạn thấy an toàn". */
  children?: ReactNode
}

/** Khối Hỗ trợ trực tiếp (FR-SOS-01) nhúng trong chat và bài tự đánh giá. Số 115 luôn hiện. */
export function SosPanel({ block, title = 'Hỗ trợ trực tiếp', focusOnMount = false, children }: SosPanelProps) {
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (focusOnMount) heading.current?.focus()
  }, [focusOnMount])

  return (
    // Nền thẻ, không dùng nền hồng: viền SOS dày đã đủ nổi bật, nền thẻ giữ chữ phụ và các thẻ đường dây nóng dễ đọc.
    <section aria-labelledby={headingId} className="grid gap-4 rounded-xl border-2 border-sos bg-card p-5">
      <h2 id={headingId} ref={heading} tabIndex={-1} className="text-lg font-bold text-sos outline-none">
        {title}
      </h2>
      <p className="font-semibold">{block?.message ?? DEFAULT_MESSAGE}</p>
      <a
        href="tel:115"
        className="inline-flex h-12 w-fit items-center gap-2 rounded-md bg-sos px-5 text-base font-bold text-sos-bg"
      >
        <Phone className="size-5" aria-hidden />
        Gọi 115
      </a>
      <HotlineList lines={block?.hotlines} skip115 />
      {block ? <p className="text-sm">{block.responseNotice}</p> : null}
      {children}
    </section>
  )
}
