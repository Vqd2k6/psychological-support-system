import { LifeBuoy } from 'lucide-react'
import { Link } from 'react-router'

import { cn } from 'cn'

/**
 * Nút "Hỗ trợ ngay" ghim trên header của mọi trang (SCR-PUB-01, SCR-PUB-04).
 * Màn hẹp hơn 360 px chỉ hiện "Hỗ trợ" để header không tràn; tên đọc cho trình đọc màn hình
 * vẫn là "Hỗ trợ ngay".
 */
export function SupportButton({ className }: { className?: string }) {
  return (
    <Link
      to="/support"
      className={cn(
        'inline-flex h-11 shrink-0 items-center gap-2 rounded-md bg-sos-bg px-3 text-sm font-semibold whitespace-nowrap text-sos sm:px-4',
        'border border-sos/40 hover:bg-sos-bg/80',
        className,
      )}
    >
      <LifeBuoy className="size-4" aria-hidden />
      <span>
        {'Hỗ trợ '}
        <span className="max-[360px]:sr-only">ngay</span>
      </span>
    </Link>
  )
}
