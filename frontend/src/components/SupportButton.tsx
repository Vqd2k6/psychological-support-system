import { LifeBuoy } from 'lucide-react'
import { Link } from 'react-router'

import { cn } from 'cn'

/** Nút "Hỗ trợ ngay" ghim trên header của mọi trang (SCR-PUB-01, SCR-PUB-04). */
export function SupportButton({ className }: { className?: string }) {
  return (
    <Link
      to="/support"
      className={cn(
        'inline-flex h-11 items-center gap-2 rounded-md bg-sos-bg px-4 text-sm font-semibold text-sos',
        'border border-sos/40 hover:bg-sos-bg/80',
        className,
      )}
    >
      <LifeBuoy className="size-4" aria-hidden />
      Hỗ trợ ngay
    </Link>
  )
}
