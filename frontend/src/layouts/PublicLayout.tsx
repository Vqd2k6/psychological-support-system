import { Link, Outlet } from 'react-router'

import { DemoNotice } from '@/components/DemoNotice'
import { SkipLink } from '@/components/SkipLink'
import { SupportButton } from '@/components/SupportButton'
import { ThemeToggle } from '@/components/ThemeToggle'

export function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2 rounded-md text-lg font-bold text-primary">
      <span
        aria-hidden
        className="grid size-8 place-content-center rounded-full bg-secondary text-secondary-foreground"
      >
        W
      </span>
      WorkWell
    </Link>
  )
}

/** Khung các trang không cần đăng nhập: đăng nhập, kích hoạt, mật khẩu, hỗ trợ khẩn cấp. */
export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <DemoNotice />
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Brand />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <SupportButton />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 outline-none">
        <Outlet />
      </main>
    </div>
  )
}
