import { Outlet } from 'react-router'

import { Brand } from '@/components/Brand'
import { DemoNotice } from '@/components/DemoNotice'
import { SkipLink } from '@/components/SkipLink'
import { SupportButton } from '@/components/SupportButton'
import { ThemeToggle } from '@/components/ThemeToggle'

/** Khung các trang không cần đăng nhập: đăng nhập, kích hoạt, mật khẩu, hỗ trợ khẩn cấp. */
export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <DemoNotice />
      <header className="border-b bg-header">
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
