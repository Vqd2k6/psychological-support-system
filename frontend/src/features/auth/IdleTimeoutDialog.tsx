import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { lastApiActivity, subscribeApiActivity } from '@/lib/api/client'
import { errorMessage } from '@/lib/api/errors'
import { clearUserStorage } from '@/lib/userStorage'

import { formatCountdown } from './countdown'
import { meQuery } from './session'
import { useLogout } from './useLogout'

/** Cảnh báo trước khi hết phiên 2 phút (FR-AUTH-03, `idleTimeoutSeconds` trong `/me`). */
const WARN_SECONDS = 120

/**
 * Server gia hạn phiên ở mỗi request đã đăng nhập, nên đồng hồ ở đây tính từ lần gọi API cuối,
 * không tính thao tác chuột hay bàn phím.
 */
export function IdleTimeoutDialog({ idleSeconds }: { idleSeconds: number }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const logout = useLogout()
  const last = useSyncExternalStore(subscribeApiActivity, lastApiActivity)
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState<string | null>(null)
  const [extending, setExtending] = useState(false)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const remaining = Math.ceil(idleSeconds - (now - last) / 1000)
  const expired = remaining <= 0

  useEffect(() => {
    if (!expired) return
    queryClient.clear()
    clearUserStorage()
    void navigate('/login?expired=1', { replace: true })
  }, [expired, navigate, queryClient])

  async function stayActive() {
    setExtending(true)
    setError(null)
    try {
      // Gọi API là đủ để server gia hạn phiên.
      await queryClient.fetchQuery({ ...meQuery, staleTime: 0 })
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setExtending(false)
    }
  }

  const open = !expired && remaining <= WARN_SECONDS

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) void stayActive()
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Phiên làm việc sắp kết thúc</DialogTitle>
          <DialogDescription>
            Bạn chưa thao tác một lúc. Để bảo vệ thông tin, hệ thống sẽ tự đăng xuất sau{' '}
            <strong className="font-semibold text-foreground">{formatCountdown(remaining)}</strong>.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => logout.mutate()} disabled={logout.isPending}>
            Đăng xuất
          </Button>
          <Button onClick={() => void stayActive()} disabled={extending}>
            Tiếp tục làm việc
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
