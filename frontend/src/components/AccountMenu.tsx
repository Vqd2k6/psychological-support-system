import { CircleUserRound, LogOut, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useLogout } from '@/features/auth/useLogout'
import { ROLE_LABEL, type Role } from '@/lib/roles'

const ITEM =
  'flex h-11 w-full items-center gap-2 rounded-md px-3 text-left font-display font-semibold hover:bg-accent hover:text-accent-foreground disabled:opacity-50'

/** Nút tài khoản ở đầu trang: tên, vai trò, Thông tin cá nhân (Nhân viên) và Đăng xuất. */
export function AccountMenu({ role, fullName, email }: { role: Role; fullName: string; email: string }) {
  const [open, setOpen] = useState(false)
  const logout = useLogout()

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="sm:w-auto sm:max-w-48 sm:px-3">
          <CircleUserRound aria-hidden className="size-5" />
          <span className="hidden truncate sm:inline">{fullName}</span>
          <span className="sr-only sm:hidden">Tài khoản</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="paper w-64 p-2">
        <div className="grid gap-0.5 px-3 py-2">
          <p className="truncate font-semibold">{fullName}</p>
          <p className="truncate text-sm text-muted-foreground">
            {ROLE_LABEL[role]} · {email}
          </p>
        </div>
        <ul className="grid gap-0.5 border-t pt-1">
          {role === 'EMPLOYEE' ? (
            <li>
              <Link to="/employee/settings" className={ITEM} onClick={() => setOpen(false)}>
                <UserRound aria-hidden className="size-4" />
                Thông tin cá nhân
              </Link>
            </li>
          ) : null}
          <li>
            <button type="button" className={ITEM} onClick={() => logout.mutate()} disabled={logout.isPending}>
              <LogOut aria-hidden className="size-4" />
              Đăng xuất
            </button>
          </li>
        </ul>
      </PopoverContent>
    </Popover>
  )
}
