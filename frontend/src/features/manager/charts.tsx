import { formatCount } from './numbers'
import type { Cell } from './queries'

/**
 * Thứ tự khi xếp: số hiện ra luôn là 0 hoặc từ ngưỡng k trở lên, còn ô bị che là số từ 1 đến dưới k
 * (hoặc bị ẩn bù), nên ô bị che đứng sau các số dương và trước các ô bằng 0.
 */
function rank(count: Cell['count']): number {
  if (typeof count !== 'number') return 0.5
  return count
}

type BarListProps = {
  cells: Cell[]
  label: (code: string) => string
  /** Xếp ô có số lớn lên trước, rồi ô bị che, rồi ô bằng 0. Mặc định giữ thứ tự của API. */
  sorted?: boolean
}

/**
 * Thanh ngang một màu cho một chuỗi số theo danh mục. Mỗi dòng ghi tên và số bằng chữ nên trình đọc màn hình
 * đọc được đủ; thanh chỉ để nhìn nhanh (`aria-hidden`). Ô bị che không vẽ thanh, chỉ hiện chữ.
 */
export function BarList({ cells, label, sorted = false }: BarListProps) {
  const rows = sorted ? [...cells].sort((a, b) => rank(b.count) - rank(a.count)) : cells
  const max = Math.max(1, ...rows.map((cell) => (typeof cell.count === 'number' ? cell.count : 0)))

  return (
    <ul className="grid gap-3">
      {rows.map((cell) => (
        <li key={cell.code} className="grid gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span>{label(cell.code)}</span>
            <span className={typeof cell.count === 'number' ? 'font-semibold tabular-nums' : 'text-muted-foreground'}>
              {formatCount(cell.count)}
            </span>
          </div>
          <div aria-hidden className="h-2 rounded-sm bg-muted">
            {typeof cell.count === 'number' && cell.count > 0 ? (
              <div className="h-2 rounded-r-sm bg-primary" style={{ width: `${(cell.count / max) * 100}%` }} />
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  )
}
