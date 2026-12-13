import { infiniteQueryOptions, type InfiniteData, type QueryClient } from '@tanstack/react-query'

import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'
import type { components } from '@/lib/api/schema'

export type Notification = components['schemas']['Notification']
type NotificationPage = components['schemas']['NotificationListResponse']

export const NOTIFICATIONS_PAGE_SIZE = 20
export const STREAM_URL = '/api/v1/notifications/stream'

export const notificationKeys = {
  all: ['notifications'] as const,
  list: ['notifications', 'list'] as const,
  /** Số chưa đọc: lấy từ luồng SSE và từ trang đầu của danh sách, không tự gọi API. */
  unread: ['notifications', 'unread'] as const,
}

export function notificationsQuery(queryClient: QueryClient) {
  return infiniteQueryOptions({
    queryKey: notificationKeys.list,
    queryFn: async ({ pageParam }) => {
      const page = unwrap(
        await api.GET('/notifications', { params: { query: { page: pageParam, limit: NOTIFICATIONS_PAGE_SIZE } } }),
      )
      queryClient.setQueryData(notificationKeys.unread, page.data.unreadCount)
      return page
    },
    initialPageParam: 1,
    getNextPageParam: ({ meta }) => (meta.page * meta.limit < meta.total ? meta.page + 1 : undefined),
  })
}

type ListData = InfiniteData<NotificationPage, number>

/** Chèn thông báo mới vào đầu danh sách đã tải (nếu có); không tải gì thêm. */
export function prependNotification(queryClient: QueryClient, notification: Notification, unreadCount: number) {
  queryClient.setQueryData(notificationKeys.unread, unreadCount)
  queryClient.setQueryData<ListData>(notificationKeys.list, (old) => {
    const [first, ...rest] = old?.pages ?? []
    if (!old || !first) return old
    const items = [notification, ...first.data.items.filter((item) => item.id !== notification.id)]
    return { ...old, pages: [{ ...first, data: { items, unreadCount } }, ...rest] }
  })
}

/** Đánh dấu đã đọc trong danh sách đã tải, để giao diện đổi ngay khi bấm. */
export function markReadInCache(queryClient: QueryClient, ids: ReadonlySet<string> | 'all') {
  queryClient.setQueryData<ListData>(notificationKeys.list, (old) =>
    old
      ? {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            data: {
              ...page.data,
              items: page.data.items.map((item) =>
                ids === 'all' || ids.has(item.id) ? { ...item, isRead: true } : item,
              ),
            },
          })),
        }
      : old,
  )
}

/** Chỉ đi theo đường dẫn trong ứng dụng; bỏ qua mọi thứ khác (`//host`, `https:`). */
export function safeRoute(route: string | null): string | null {
  return route && route.startsWith('/') && !route.startsWith('//') ? route : null
}

/** Thông báo cần người xử lý ngay: ca SOS của Tâm lý viên, việc khẩn của Quản trị. */
export function isUrgent(notification: Notification): boolean {
  return notification.priority === 'HIGH_SOS' || notification.priority === 'ADMIN_NO_CONTENT'
}
