import { formatCount } from './numbers'
import type { Cell } from './queries'

type BarListProps = {
  cells: Cell[]
  label: (code: string) => string
  /** Xếp ô có số lớn lên trước (ô bị che ở cuối). Mặc định giữ thứ tự của API. */
  sorted?: boolean
}

/**
 * Thanh ngang một màu cho một chuỗi số theo danh mục. Mỗi dòng ghi tên và số bằng chữ nên trình đọc màn hình
 * đọc được đủ; thanh chỉ để nhìn nhanh (`aria-hidden`). Ô bị che không vẽ thanh, chỉ hiện chữ.
 */
export function BarList({ cells, label, sorted = false }: BarListProps) {
  const rows = sorted
    ? [...cells].sort(
        (a, b) => (typeof b.count === 'number' ? b.count : -1) - (typeof a.count === 'number' ? a.count : -1),
      )
    : cells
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
