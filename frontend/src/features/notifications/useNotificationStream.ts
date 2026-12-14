import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { api } from '@/lib/api/client'

import { isUrgent, notificationKeys, prependNotification, safeRoute, STREAM_URL, type Notification } from './queries'

const FIRST_RETRY_MS = 2_000
const MAX_RETRY_MS = 30_000

function parse<T>(event: Event): T | null {
  try {
    return JSON.parse((event as MessageEvent<string>).data) as T
  } catch {
    return null
  }
}

/**
 * Giữ một kết nối `GET /notifications/stream` khi đang ở trong cổng.
 *
 * - `unread_count` cập nhật số trên chuông; `notification` chèn vào danh sách.
 * - Thông báo khẩn (ca SOS, việc khẩn của Quản trị) hiện toast giữ tới khi đóng, và làm mới
 *   dữ liệu của bảng điều khiển Tâm lý viên.
 * - Trình duyệt tự nối lại khi mạng chập chờn. Khi luồng bị đóng hẳn (hết phiên nhận 401), hỏi lại API:
 *   401 thì middleware đưa về trang đăng nhập; còn phiên thì nối lại sau 2 → 30 giây.
 *   Luồng không gửi lại sự kiện đã lỡ, nên mỗi lần nối lại thì tải lại danh sách.
 */
export function useNotificationStream(): void {
  const queryClient = useQueryClient()
  // Router dạng data giữ `navigate` cố định, nên luồng không bị nối lại mỗi lần vẽ lại.
  const navigate = useNavigate()

  useEffect(() => {
    let source: EventSource | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let delay = FIRST_RETRY_MS
    let opened = false
    let stopped = false

    const onNotification = (event: Event) => {
      const payload = parse<{ notification: Notification; unreadCount: number }>(event)
      if (!payload) return
      const { notification, unreadCount } = payload
      prependNotification(queryClient, notification, unreadCount)
      if (!isUrgent(notification)) return
      // Ca khẩn: làm mới bảng điều khiển Tâm lý viên và trang ca SOS quá hạn của Quản trị.
      void queryClient.invalidateQueries({ queryKey: ['psychologist'] })
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
      const route = safeRoute(notification.targetRoute)
      toast.error(notification.neutralTitle, {
        id: notification.id,
        duration: Infinity,
        closeButton: true,
        classNames: { toast: '!border-2 !border-sos', title: '!font-semibold' },
        ...(route
          ? {
              action: {
                label: 'Mở ngay',
                onClick: () => {
                  // Sonner trả focus về chỗ cũ khi focus rời vùng toast; rời trước khi chuyển trang
                  // để trang ca SOS giữ được focus ở tiêu đề.
                  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
                  void navigate(route)
                },
              },
            }
          : {}),
      })
    }

    const recover = async () => {
      try {
        const result = await api.GET('/notifications', { params: { query: { page: 1, limit: 1 } } })
        if (result.response.status === 401) return
      } catch {
        // Mất mạng: vẫn thử nối lại.
      }
      if (stopped) return
      timer = setTimeout(connect, delay)
      delay = Math.min(delay * 2, MAX_RETRY_MS)
    }

    function connect() {
      if (stopped) return
      const current = new EventSource(STREAM_URL)
      source = current
      current.addEventListener('open', () => {
        delay = FIRST_RETRY_MS
        if (opened) void queryClient.invalidateQueries({ queryKey: notificationKeys.list })
        opened = true
      })
      current.addEventListener('unread_count', (event) => {
        const payload = parse<{ unreadCount: number }>(event)
        if (payload) queryClient.setQueryData(notificationKeys.unread, payload.unreadCount)
      })
      current.addEventListener('notification', onNotification)
      current.addEventListener('error', () => {
        if (current.readyState !== EventSource.CLOSED) return
        current.close()
        void recover()
      })
    }

    connect()
    return () => {
      stopped = true
      clearTimeout(timer)
      source?.close()
    }
  }, [queryClient, navigate])
}
