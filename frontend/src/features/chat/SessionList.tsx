import { useInfiniteQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { useState } from 'react'
import { NavLink } from 'react-router'

import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { errorMessage } from '@/lib/api/errors'
import { addDays, formatDate, formatDateTime, vnToday } from '@/lib/format'

import { chatPath } from './paths'
import { SENT_VISIBILITIES, sessionsQuery, VISIBILITY_LABEL, type ChatSession } from './queries'
import { SessionMenu } from './SessionActions'

type Tab = 'private' | 'sent'
type Group = 'today' | 'week' | 'older'

const GROUP_LABEL: Record<Group, string> = { today: 'Hôm nay', week: '7 ngày qua', older: 'Cũ hơn' }
const GROUPS: Group[] = ['today', 'week', 'older']

/** Chia phiên theo ngày cập nhật (giờ Việt Nam): hôm nay, 7 ngày trước đó, cũ hơn. Giữ thứ tự của API. */
function groupByDay(sessions: ChatSession[], now: Date = new Date()): Record<Group, ChatSession[]> {
  const today = vnToday(now)
  const weekStart = addDays(today, -7)
  const groups: Record<Group, ChatSession[]> = { today: [], week: [], older: [] }
  for (const session of sessions) {
    const day = vnToday(new Date(session.updatedAt))
    groups[day === today ? 'today' : day >= weekStart ? 'week' : 'older'].push(session)
  }
  return groups
}

function Item({ session, group, activeId }: { session: ChatSession; group: Group; activeId: string | undefined }) {
  const isPrivate = session.visibility === 'PRIVATE'
  return (
    <li className="group flex items-center rounded-md hover:bg-accent has-[[aria-current=page]]:bg-accent">
      <NavLink
        to={chatPath(session.id)}
        title={`${session.title} · ${formatDateTime(session.updatedAt)}`}
        className={({ isActive }) =>
          cn(
            'flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md py-2 pl-3 text-sm',
            isPrivate ? 'pr-1' : 'pr-3',
            isActive && 'font-semibold text-accent-foreground',
          )
        }
      >
        <span className="truncate">{session.title}</span>
        {isPrivate ? (
          group === 'older' ? (
            <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
              {formatDate(vnToday(new Date(session.updatedAt)))}
            </span>
          ) : null
        ) : (
          <span className="ml-auto shrink-0 rounded-full bg-sky px-2 py-0.5 text-xs text-sky-foreground">
            {VISIBILITY_LABEL[session.visibility]}
          </span>
        )}
      </NavLink>
      {isPrivate ? (
        <SessionMenu
          session={session}
          activeId={activeId}
          label={`Tùy chọn: ${session.title}`}
          className="opacity-70 group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
        />
      ) : null}
    </li>
  )
}

function Items({
  sessions,
  empty,
  activeId,
}: {
  sessions: ChatSession[]
  empty: string
  activeId: string | undefined
}) {
  if (sessions.length === 0) return <p className="px-1 py-3 text-sm text-muted-foreground">{empty}</p>
  const groups = groupByDay(sessions)
  return (
    <div className="grid gap-2">
      {GROUPS.filter((group) => groups[group].length > 0).map((group) => (
        <section key={group} aria-label={GROUP_LABEL[group]}>
          <h3 className="px-3 pt-1 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {GROUP_LABEL[group]}
          </h3>
          <ul className="grid gap-0.5">
            {groups[group].map((session) => (
              <Item key={session.id} session={session} group={group} activeId={activeId} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** Lịch sử phiên chat, 2 tab: Lưu nội bộ và Đã gửi Tâm lý viên (FR-EMP-02). Từ 768 px, danh sách cuộn riêng. */
export function SessionList({ activeId }: { activeId: string | undefined }) {
  const sessions = useInfiniteQuery(sessionsQuery)
  const all = sessions.data?.pages.flatMap((page) => page.data) ?? []
  const active = all.find((session) => session.id === activeId)
  const [chosen, setChosen] = useState<Tab | null>(null)
  const tab: Tab = chosen ?? (active && active.visibility !== 'PRIVATE' ? 'sent' : 'private')

  if (sessions.isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Đang tải lịch sử…
      </p>
    )
  }
  if (sessions.isError) {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        {errorMessage(sessions.error)}
      </p>
    )
  }

  const more = sessions.hasNextPage ? (
    <Button variant="ghost" disabled={sessions.isFetchingNextPage} onClick={() => void sessions.fetchNextPage()}>
      {sessions.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm'}
    </Button>
  ) : null

  return (
    <Tabs value={tab} onValueChange={(value) => setChosen(value as Tab)} className="md:min-h-0 md:flex-1">
      <TabsList className="w-full shrink-0">
        <TabsTrigger value="private">Lưu nội bộ</TabsTrigger>
        <TabsTrigger value="sent">Đã gửi</TabsTrigger>
      </TabsList>
      <TabsContent value="private" className="md:min-h-0 md:overflow-y-auto">
        <Items
          sessions={all.filter((session) => session.visibility === 'PRIVATE')}
          empty="Chưa có cuộc trò chuyện nào được lưu."
          activeId={activeId}
        />
        {more}
      </TabsContent>
      <TabsContent value="sent" className="md:min-h-0 md:overflow-y-auto">
        <Items
          sessions={all.filter((session) => SENT_VISIBILITIES.has(session.visibility))}
          empty="Bạn chưa gửi cuộc trò chuyện nào cho Tâm lý viên."
          activeId={activeId}
        />
        {more}
      </TabsContent>
    </Tabs>
  )
}
