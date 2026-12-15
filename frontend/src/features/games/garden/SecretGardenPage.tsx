import { useQuery } from '@tanstack/react-query'
import { Flower2, History, Inbox, Sprout } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'

import { GameShell } from '../GameShell'
import { HistoryView } from './HistoryView'
import { InboxView } from './InboxView'
import { PickView } from './PickView'
import { PlantForm } from './PlantForm'
import { statsQuery } from './queries'

type View = 'plant' | 'pick' | 'inbox' | 'history'

/** Vị trí (phần trăm) và độ trễ đung đưa của hoa trên đồng cỏ. Chỉ để trang trí. */
const MEADOW = [
  { emoji: '🌼', left: 8, bottom: 14, delay: 0 },
  { emoji: '🌷', left: 20, bottom: 26, delay: 0.6 },
  { emoji: '🌻', left: 33, bottom: 10, delay: 1.2 },
  { emoji: '🪻', left: 46, bottom: 30, delay: 0.3 },
  { emoji: '🌸', left: 58, bottom: 12, delay: 0.9 },
  { emoji: '🌼', left: 70, bottom: 28, delay: 1.5 },
  { emoji: '🌷', left: 82, bottom: 16, delay: 0.4 },
  { emoji: '🪻', left: 92, bottom: 32, delay: 1.1 },
]

function Meadow({ count }: { count: number | undefined }) {
  return (
    <div className="relative h-44 overflow-hidden rounded-2xl border bg-gradient-to-b from-sky/50 via-sunny/30 to-secondary sm:h-56">
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 rounded-t-[50%] bg-secondary/80" />
      {MEADOW.map((flower, index) => (
        <span
          key={index}
          aria-hidden
          className="absolute origin-bottom animate-sway text-3xl motion-reduce:animate-none sm:text-4xl"
          style={{ left: `${flower.left}%`, bottom: `${flower.bottom}%`, animationDelay: `${flower.delay}s` }}
        >
          {flower.emoji}
        </span>
      ))}
      <p
        role="status"
        className="absolute top-3 left-3 rounded-full bg-card/90 px-4 py-1.5 text-sm font-semibold shadow-sm"
      >
        {count === undefined ? 'Đang đếm hoa…' : `🌸 ${count} bông hoa đang nở`}
      </p>
    </div>
  )
}

function ViewButton({
  active,
  onClick,
  icon,
  children,
  primary = false,
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  children: ReactNode
  primary?: boolean
}) {
  return (
    <Button
      variant={primary ? 'default' : 'outline'}
      aria-pressed={active}
      className="min-h-11 aria-pressed:ring-2 aria-pressed:ring-ring"
      onClick={onClick}
    >
      {icon}
      {children}
    </Button>
  )
}

/** SCR-EMP-09: Khu vườn bí mật (FR-GAME-04). */
export function SecretGardenPage() {
  const [view, setView] = useState<View | null>(null)
  const { data: stats } = useQuery(statsQuery)
  const toggle = (next: View) => setView(view === next ? null : next)

  return (
    <GameShell game="SECRET_GARDEN" title="Khu vườn bí mật" intro="Gửi điều chưa nói vào gió. Không ai biết đó là bạn.">
      <Meadow count={stats?.bloomingCount} />
      <div className="flex flex-wrap gap-2">
        <ViewButton primary active={view === 'plant'} onClick={() => toggle('plant')} icon={<Sprout aria-hidden />}>
          Trồng bông hoa
        </ViewButton>
        <ViewButton primary active={view === 'pick'} onClick={() => toggle('pick')} icon={<Flower2 aria-hidden />}>
          Hái bông hoa
        </ViewButton>
        <ViewButton active={view === 'inbox'} onClick={() => toggle('inbox')} icon={<Inbox aria-hidden />}>
          Hộp thư lời đáp
        </ViewButton>
        <ViewButton active={view === 'history'} onClick={() => toggle('history')} icon={<History aria-hidden />}>
          Lịch sử hoa đã trồng
        </ViewButton>
      </div>
      {view === 'plant' ? <PlantForm left={stats?.flowersLeftToday} onPlanted={() => setView('history')} /> : null}
      {view === 'pick' ? <PickView canReport={stats?.canReport ?? true} /> : null}
      {view === 'inbox' ? <InboxView canReport={stats?.canReport ?? true} /> : null}
      {view === 'history' ? <HistoryView /> : null}
      {stats ? (
        <p className="text-sm text-muted-foreground">
          Hôm nay bạn còn {stats.flowersLeftToday} lượt trồng hoa và {stats.repliesLeftToday} lời đáp.
        </p>
      ) : null}
    </GameShell>
  )
}
