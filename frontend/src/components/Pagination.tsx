import { Button } from '@/components/ui/button'

type Props = {
  page: number
  limit: number
  total: number
  onPage: (page: number) => void
  /** Nhãn cho vùng điều hướng, ví dụ "Trang danh sách hồ sơ". */
  label: string
}

/** "Trang trước" / "Trang x/y" / "Trang sau". Không hiện khi chỉ có một trang. */
export function Pagination({ page, limit, total, onPage, label }: Props) {
  const pages = Math.max(1, Math.ceil(total / limit))
  if (pages <= 1) return null
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-2">
      <Button variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Trang trước
      </Button>
      <span className="text-sm text-muted-foreground">
        Trang {page}/{pages}
      </span>
      <Button variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Trang sau
      </Button>
    </nav>
  )
}
