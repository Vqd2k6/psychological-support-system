import { Link } from 'react-router'

import { SeaIcon } from '@/components/SeaIcon'

/**
 * Logo Seahorses dẫn về trang chủ. Màn hẹp hơn 400 px chỉ hiện chú cá ngựa để chừa chỗ cho chuông,
 * đổi giao diện và nút "Hỗ trợ ngay"; trình đọc màn hình vẫn đọc "Seahorses".
 */
export function Brand() {
  return (
    <Link
      to="/"
      className="flex shrink-0 items-center gap-1.5 rounded-md font-display text-xl font-bold tracking-tight text-heading"
    >
      <span aria-hidden className="grid size-9 place-content-center rounded-full bg-card shadow-paper">
        <SeaIcon name="seahorse" className="size-7" />
      </span>
      <span className="sr-only min-[400px]:not-sr-only">Seahorses</span>
    </Link>
  )
}
