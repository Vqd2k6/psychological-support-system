import { isRouteErrorResponse, Link, useRouteError } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Button } from '@/components/ui/button'

export function NotFound() {
  return (
    <div className="mx-auto grid max-w-md gap-4 text-center">
      <PageTitle>Không tìm thấy trang</PageTitle>
      <p className="text-muted-foreground">Đường dẫn này không tồn tại hoặc đã được đổi.</p>
      <Link to="/" className="font-medium text-primary underline-offset-4 hover:underline">
        Về trang chủ
      </Link>
    </div>
  )
}

/**
 * Tab mở từ trước lần cập nhật vẫn trỏ tới tệp mã cũ, đã bị thay khi triển khai.
 * Câu báo lỗi khác nhau theo trình duyệt (Chrome, Safari, Firefox).
 */
function isStaleBuild(error: unknown): boolean {
  return (
    error instanceof TypeError &&
    /dynamically imported module|Importing a module script failed|module script/i.test(error.message)
  )
}

/** Lỗi không lường trước khi tải trang. Không hiện chi tiết kỹ thuật cho người dùng. */
export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <main id="main" className="p-8">
        <NotFound />
      </main>
    )
  }
  const stale = isStaleBuild(error)
  return (
    <main id="main" className="mx-auto grid max-w-md gap-4 p-8 text-center">
      <PageTitle>{stale ? 'Seahorses vừa được cập nhật' : 'Đã có lỗi xảy ra'}</PageTitle>
      <p className="text-muted-foreground">
        {stale
          ? 'Vui lòng tải lại trang để dùng phiên bản mới.'
          : 'Hệ thống đang tạm gián đoạn. Vui lòng thử lại sau ít phút.'}
      </p>
      <div className="flex justify-center gap-2">
        <Button onClick={() => window.location.reload()}>Tải lại trang</Button>
        <Button variant="outline" asChild>
          <Link to="/support">Hỗ trợ ngay</Link>
        </Button>
      </div>
    </main>
  )
}

export function Loading() {
  return (
    <p role="status" className="p-8 text-center text-muted-foreground">
      Đang tải…
    </p>
  )
}
