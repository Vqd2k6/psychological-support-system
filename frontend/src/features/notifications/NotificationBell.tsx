import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'
import { cn } from 'cn'

import {
  isUrgent,
  markReadInCache,
  notificationKeys,
  notificationsQuery,
  safeRoute,
  type Notification,
} from './queries'
import { useNotificationStream } from './useNotificationStream'

function unreadLabel(count: number): string {
  return count > 0 ? `Thông báo, ${count} chưa đọc` : 'Thông báo'
}

/** Chuông thông báo trên đầu trang của cả 4 cổng. Chỉ hiện tiêu đề trung tính do backend viết. */
export function NotificationBell() {
  useNotificationStream()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const { data: unread = 0 } = useQuery({
    queryKey: notificationKeys.unread,
    queryFn: () => queryClient.getQueryData<number>(notificationKeys.unread) ?? 0,
    enabled: false,
    staleTime: Infinity,
  })
  const list = useInfiniteQuery({ ...notificationsQuery(queryClient), enabled: open })
  const items = list.data?.pages.flatMap((page) => page.data.items) ?? []

  const markOne = useMutation({
    mutationFn: async (id: string) =>
      unwrap(await api.PATCH('/notifications/{id}', { params: { path: { id } }, body: { isRead: true } })),
  })
  const markAll = useMutation({
    mutationFn: async () => unwrap(await api.PATCH('/notifications/batch', { body: { isRead: true } })),
    onSuccess: () => {
      markReadInCache(queryClient, 'all')
      queryClient.setQueryData(notificationKeys.unread, 0)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const openItem = (notification: Notification) => {
    if (!notification.isRead) {
      markReadInCache(queryClient, new Set([notification.id]))
      queryClient.setQueryData<number>(notificationKeys.unread, (count) => Math.max(0, (count ?? 1) - 1))
      markOne.mutate(notification.id)
    }
    const route = safeRoute(notification.targetRoute)
    setOpen(false)
    if (route) void navigate(route)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unreadLabel(unread)}>
          <Bell aria-hidden />
          {unread > 0 ? (
            <span
              aria-hidden
              className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-sos px-1 text-[0.65rem] leading-4 font-bold text-background"
            >
              {unread > 99 ? '99+' : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
          <h2 className="font-semibold">Thông báo</h2>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11"
            disabled={unread === 0 || markAll.isPending}
            onClick={() => markAll.mutate()}
          >
            <CheckCheck aria-hidden />
            Đánh dấu đã đọc hết
          </Button>
        </div>
        <div className="max-h-[60dvh] overflow-y-auto">
          {list.isPending ? (
            <p role="status" className="p-4 text-sm text-muted-foreground">
              Đang tải…
            </p>
          ) : list.isError ? (
            <p role="alert" className="p-4 text-sm text-destructive">
              {errorMessage(list.error)}
            </p>
          ) : items.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Chưa có thông báo nào.</p>
          ) : (
            <ul className="divide-y">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => openItem(item)}
                    aria-label={`${item.neutralTitle}${item.isRead ? '' : ' (chưa đọc)'}, ${formatDateTime(item.createdAt)}`}
                    className={cn(
                      'flex min-h-11 w-full items-start gap-3 px-4 py-3 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none',
                      isUrgent(item) && 'border-l-4 border-sos',
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'mt-1.5 size-2 shrink-0 rounded-full',
                        item.isRead ? 'bg-transparent' : 'bg-primary',
                      )}
                    />
                    <span className="grid gap-0.5">
                      <span className={cn(!item.isRead && 'font-semibold')}>{item.neutralTitle}</span>
                      <span className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {list.hasNextPage ? (
            <div className="border-t p-2">
              <Button
                variant="ghost"
                className="w-full"
                disabled={list.isFetchingNextPage}
                onClick={() => void list.fetchNextPage()}
              >
                Xem thêm
              </Button>
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}
