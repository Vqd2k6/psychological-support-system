import { useQuery } from '@tanstack/react-query'
import { Eraser, Siren, UserPlus, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'

import { adminKeys, SOS_POLL_MS } from './queries'

type Card = {
  name: string
  title: string
  to: string
  icon: LucideIcon
  count: () => Promise<number>
  note: (count: number) => string
  urgent?: boolean
}

const CARDS: Card[] = [
  {
    name: 'sos',
    title: 'Ca SOS quá hạn',
    to: '/admin/sos-monitor',
    icon: Siren,
    urgent: true,
    count: async () => unwrap(await api.GET('/admin/sos-escalations', { params: { query: { limit: 1 } } })).meta.total,
    note: (count) => (count > 0 ? 'Cần liên hệ Tâm lý viên ngay' : 'Không có ca nào quá hạn'),
  },
  {
    name: 'erasures',
    title: 'Yêu cầu xóa sớm chưa xong',
    to: '/admin/erasure-requests',
    icon: Eraser,
    count: async () => {
      const [received, inProgress] = await Promise.all(
        (['RECEIVED', 'IN_PROGRESS'] as const).map(async (status) =>
          unwrap(await api.GET('/admin/erasure-requests', { params: { query: { status, limit: 1 } } })),
        ),
      )
      return (received?.meta.total ?? 0) + (inProgress?.meta.total ?? 0)
    },
    note: () => 'Đã tiếp nhận hoặc đang xử lý',
  },
  {
    name: 'pending-users',
    title: 'Tài khoản chờ kích hoạt',
    to: '/admin/users?status=PENDING',
    icon: UserPlus,
    count: async () =>
      unwrap(await api.GET('/admin/users', { params: { query: { status: 'PENDING', limit: 1 } } })).meta.total,
    note: () => 'Đã gửi mã mời, chưa đăng nhập lần đầu',
  },
]

function CountCard({ card }: { card: Card }) {
  const count = useQuery({
    queryKey: adminKeys.count(card.name),
    queryFn: card.count,
    ...(card.urgent ? { refetchInterval: SOS_POLL_MS } : {}),
  })
  const urgent = card.urgent && (count.data ?? 0) > 0
  return (
    <li>
      <Link
        to={card.to}
        className={`grid h-full gap-1 rounded-xl border bg-card p-4 hover:border-primary focus-visible:border-primary ${urgent ? 'border-2 border-sos' : ''}`}
      >
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <card.icon aria-hidden className="size-4" />
          {card.title}
        </span>
        <span className={`text-3xl font-bold tabular-nums ${urgent ? 'text-sos' : ''}`}>
          {count.isPending ? '…' : count.isError ? '—' : count.data}
        </span>
        {count.data !== undefined ? (
          <span className="text-sm text-muted-foreground">{card.note(count.data)}</span>
        ) : null}
      </Link>
    </li>
  )
}

/** Trang đầu của Quản trị: ba việc cần để mắt tới, mỗi thẻ dẫn vào mục tương ứng. */
export function AdminOverviewPage() {
  return (
    <div className="grid gap-4">
      <PageTitle>Tổng quan quản trị</PageTitle>
      <ul aria-label="Việc cần để mắt" className="grid gap-3 md:grid-cols-3">
        {CARDS.map((card) => (
          <CountCard key={card.name} card={card} />
        ))}
      </ul>
    </div>
  )
}
