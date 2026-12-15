import { useQuery } from '@tanstack/react-query'
import { Flower2, History, Inbox, Sprout } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'

import { GameShell } from '../GameShell'
import { HistoryView } from './HistoryView'
import { InboxView } from './InboxView'
import { PickView } from './PickView'
import { PlantForm } from './PlantForm'
import { ReefScene } from './ReefArt'
import { statsQuery } from './queries'

type View = 'plant' | 'pick' | 'inbox' | 'history'

function Reef({ count }: { count: number | undefined }) {
  return (
    <ReefScene>
      <p
        role="status"
        className="absolute top-3 left-3 rounded-full bg-card/95 px-4 py-1.5 font-display text-sm font-semibold text-heading shadow-sm"
      >
        {count === undefined ? 'Đang đếm hoa…' : `🌸 ${count} bông hoa đang nở`}
      </p>
    </ReefScene>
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
    <GameShell
      game="SECRET_GARDEN"
      title="Khu vườn bí mật"
      intro="Thả điều chưa nói xuống rạn san hô. Không ai biết đó là bạn."
    >
      <Reef count={stats?.bloomingCount} />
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
