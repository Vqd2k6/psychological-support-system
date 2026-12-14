import { Siren } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/format'

import { SOS_SOURCE_LABEL } from './labels'
import type { SosSummary } from './queries'
import { AcceptButton } from './SosActions'

/** Một dòng mốc thời gian của ca: gửi, leo thang (vai dự phòng), tiếp nhận. */
export function SosTimes({ sos }: { sos: SosSummary }) {
  return (
    <span className="text-sm">
      Gửi lúc {formatDateTime(sos.sentAt)}
      {sos.myRole === 'BACKUP' && sos.escalatedAt ? ` · Leo thang tới bạn lúc ${formatDateTime(sos.escalatedAt)}` : ''}
      {sos.acceptedAt
        ? ` · ${sos.acceptedByMe ? 'Bạn đã tiếp nhận' : 'Đã được tiếp nhận'} lúc ${formatDateTime(sos.acceptedAt)}`
        : ''}
    </span>
  )
}

export function RoleBadge({ sos }: { sos: SosSummary }) {
  return sos.myRole === 'BACKUP' ? (
    <span className="rounded-full border border-sos px-2 py-0.5 text-xs font-semibold text-sos">Dự phòng</span>
  ) : null
}

/**
 * Banner đỏ ghim đầu bảng điều khiển (D32): mọi ca SOS chưa kết luận của mình, cả vai chính lẫn dự phòng.
 * Vùng `aria-live` chỉ đọc khi có dòng mới, không đọc lại mỗi lần bảng điều khiển tự làm mới.
 */
export function SosBanner({ cases }: { cases: SosSummary[] }) {
  return (
    <section
      aria-labelledby="sos-banner-title"
      aria-live="assertive"
      aria-relevant="additions"
      className="grid gap-3 rounded-xl border-2 border-sos bg-card p-4"
    >
      <h2 id="sos-banner-title" className="flex items-center gap-2 text-lg font-bold text-sos">
        <Siren className="size-5" aria-hidden />
        {cases.length} ca SOS chưa có kết luận
      </h2>
      <ul className="grid gap-2">
        {cases.map((sos) => (
          <li
            key={sos.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-sos-bg px-3 py-2 text-foreground"
          >
            <span className="grid gap-0.5">
              <span className="flex flex-wrap items-center gap-2 font-semibold">
                {sos.employeeName}
                <span className="font-normal">· {SOS_SOURCE_LABEL[sos.source]}</span>
                <RoleBadge sos={sos} />
              </span>
              <SosTimes sos={sos} />
            </span>
            <span className="flex flex-wrap gap-2">
              <AcceptButton sos={sos} />
              <Button variant="outline" asChild>
                <Link to={`/psychologist/sos-escalations/${sos.id}`}>Mở ca</Link>
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
