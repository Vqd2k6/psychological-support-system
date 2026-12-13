import { useInfiniteQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink } from 'react-router'

import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { errorMessage } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'

import { SENT_VISIBILITIES, sessionsQuery, VISIBILITY_LABEL, type ChatSession } from './queries'

type Tab = 'private' | 'sent'

function Items({ sessions, empty }: { sessions: ChatSession[]; empty: string }) {
  if (sessions.length === 0) return <p className="px-1 py-3 text-sm text-muted-foreground">{empty}</p>
  return (
    <ul className="grid gap-1">
      {sessions.map((session) => (
        <li key={session.id}>
          <NavLink
            to={`/employee/chat/${session.id}`}
            className={({ isActive }) =>
              cn(
                'grid min-h-11 gap-0.5 rounded-md px-3 py-2 hover:bg-accent',
                isActive && 'bg-accent font-semibold text-accent-foreground',
              )
            }
          >
            <span className="truncate">{session.title}</span>
            <span className="text-xs text-muted-foreground">
              {formatDateTime(session.updatedAt)}
              {session.visibility === 'PRIVATE' ? null : ` · ${VISIBILITY_LABEL[session.visibility]}`}
            </span>
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

/** Lịch sử phiên chat, 2 tab: Lưu nội bộ và Đã gửi Tâm lý viên (FR-EMP-02). */
export function SessionList({ activeId }: { activeId: string | undefined }) {
  const sessions = useInfiniteQuery(sessionsQuery)
  const all = sessions.data?.pages.flatMap((page) => page.data) ?? []
  const active = all.find((session) => session.id === activeId)
  const [chosen, setChosen] = useState<Tab | null>(null)
  const tab: Tab = chosen ?? (active && active.visibility !== 'PRIVATE' ? 'sent' : 'private')

  return (
    <div className="grid gap-3">
      <Button asChild variant="outline">
        <Link to="/employee/chat">
          <Plus aria-hidden />
          Cuộc trò chuyện mới
        </Link>
      </Button>

      {sessions.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Đang tải lịch sử…
        </p>
      ) : sessions.isError ? (
        <p role="alert" className="text-sm text-muted-foreground">
          {errorMessage(sessions.error)}
        </p>
      ) : (
        <Tabs value={tab} onValueChange={(value) => setChosen(value as Tab)}>
          <TabsList className="w-full">
            <TabsTrigger value="private">Lưu nội bộ</TabsTrigger>
            <TabsTrigger value="sent">Đã gửi</TabsTrigger>
          </TabsList>
          <TabsContent value="private">
            <Items
              sessions={all.filter((session) => session.visibility === 'PRIVATE')}
              empty="Chưa có cuộc trò chuyện nào được lưu."
            />
          </TabsContent>
          <TabsContent value="sent">
            <Items
              sessions={all.filter((session) => SENT_VISIBILITIES.has(session.visibility))}
              empty="Bạn chưa gửi cuộc trò chuyện nào cho Tâm lý viên."
            />
          </TabsContent>
          {sessions.hasNextPage ? (
            <Button
              variant="ghost"
              disabled={sessions.isFetchingNextPage}
              onClick={() => void sessions.fetchNextPage()}
            >
              {sessions.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm'}
            </Button>
          ) : null}
        </Tabs>
      )}
    </div>
  )
}
