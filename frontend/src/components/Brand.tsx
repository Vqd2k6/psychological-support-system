import { Link } from 'react-router'

/**
 * Logo ở đầu trang. Màn hẹp hơn 400 px chỉ hiện chữ "W" trong vòng tròn để chừa chỗ cho
 * chuông, đổi giao diện và nút "Hỗ trợ ngay"; trình đọc màn hình vẫn đọc "WorkWell".
 */
export function Brand() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2 rounded-md text-lg font-bold text-primary">
      <span
        aria-hidden
        className="grid size-8 place-content-center rounded-full bg-secondary text-secondary-foreground"
      >
        W
      </span>
      <span className="sr-only min-[400px]:not-sr-only">WorkWell</span>
    </Link>
  )
}
