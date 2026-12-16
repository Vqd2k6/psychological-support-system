import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Flower2, History, Inbox, ShoppingBasket, Sprout } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { meQuery } from '@/features/auth/session'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { motionReduced } from '@/lib/motion'

import { GameShell } from '../GameShell'
import { BasketView } from './BasketView'
import { isFlowerType, type FlowerType, type MyFlower, type PickedFlower, type ReefItem } from './flowers'
import { HistoryView } from './HistoryView'
import { InboxView } from './InboxView'
import { PickConfirm, ReadingDialog } from './PickDialogs'
import { PlantDialog } from './PlantDialog'
import { PlantTray } from './PlantTray'
import { gardenKeys, reefQuery, statsQuery } from './queries'
import { freeSpot, zoneOf, type Spot } from './reef'
import { ReefMap, type Pending } from './ReefMap'
import { addSeedPick, readSeedPicks } from './seedBasket'

type Mode = 'plant' | 'pick'
type View = 'basket' | 'inbox' | 'history'

const PICK_LIMIT = 'Hôm nay bạn đã hái đủ số hoa. Hẹn gặp lại bạn vào ngày mai nhé!'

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

/** Loài vừa lớn lên ở Khu vườn nhỏ, gửi sang bằng `state` của router. */
function handoff(state: unknown): FlowerType | null {
  const plant = (state as { plant?: unknown } | null)?.plant
  return isFlowerType(plant) ? plant : null
}

/** Bông bay lên rồi mờ đi khi được hái. `undo` cho bông hiện lại nếu hái không thành. */
function flyAway(id: string): { done: Promise<void>; undo: () => void } {
  const element = document.querySelector<HTMLElement>(`[data-flower-id="${id}"]`)
  if (!element || motionReduced() || typeof element.animate !== 'function') {
    return { done: Promise.resolve(), undo: () => {} }
  }
  const animation = element.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: 'translateY(-70%) scale(0.5) rotate(-12deg)', opacity: 0 },
    ],
    { duration: 650, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' },
  )
  return {
    done: animation.finished.then(
      () => undefined,
      () => undefined,
    ),
    undo: () => animation.cancel(),
  }
}

/** SCR-EMP-09: Khu vườn bí mật (FR-GAME-04, D51). */
export function SecretGardenPage() {
  const location = useLocation()
  const [preferred, setPreferred] = useState(() => handoff(location.state))
  const [mode, setMode] = useState<Mode | null>(() => (preferred ? 'plant' : null))
  const [view, setView] = useState<View | null>(null)
  const [zone, setZone] = useState(0)
  const [pending, setPending] = useState<Pending | null>(null)
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set())
  // Hoa mầm đã đọc: ẩn trong lần mở trang này, không tốn lượt.
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set())
  const [confirming, setConfirming] = useState<ReefItem | null>(null)
  const [reading, setReading] = useState<PickedFlower | null>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()
  const { data: me } = useQuery(meQuery)
  const [seedPicks, setSeedPicks] = useState(() => (me ? readSeedPicks(me.id) : []))
  const { data: stats } = useQuery(statsQuery)
  const { data: reef } = useQuery(reefQuery)
  const flowers = reef?.filter((flower) => !seen.has(flower.id))
  const canReport = stats?.canReport ?? true
  const picksLeft = stats?.picksLeftToday

  const pick = useMutation({
    mutationFn: async (flower: ReefItem) =>
      unwrap(await api.POST('/games/secret-garden/flowers/{id}/pick', { params: { path: { id: flower.id } } })).data,
  })

  function goZone(next: number) {
    const frame = frameRef.current
    if (frame) frame.scrollLeft = next * frame.clientWidth
    setZone(next)
  }

  /** Khu đang xem không còn bông nào để hái thì cuộn tới khu gần nhất còn bông. */
  function showPickable() {
    const zones = (flowers ?? []).filter((flower) => !flower.mine).map((flower) => zoneOf(flower.x))
    if (zones.length === 0 || zones.includes(zone)) return
    goZone(zones.reduce((best, next) => (Math.abs(next - zone) < Math.abs(best - zone) ? next : best)))
  }

  function toggleMode(next: Mode) {
    const on = mode !== next
    setMode(on ? next : null)
    if (on && next === 'pick') showPickable()
  }

  function removeFromReef(id: string) {
    queryClient.setQueryData(reefQuery.queryKey, (old) => old?.filter((item) => item.id !== id))
  }

  async function confirmPick(flower: ReefItem) {
    setConfirming(null)
    const flight = flyAway(flower.id)
    try {
      const picked = await pick.mutateAsync(flower)
      await flight.done
      if (flower.isSeed) {
        setSeen((old) => new Set(old).add(flower.id))
        if (me) setSeedPicks(addSeedPick(me.id, picked))
      } else removeFromReef(flower.id)
      setReading(picked)
      await queryClient.invalidateQueries({ queryKey: gardenKeys.stats })
      await queryClient.invalidateQueries({ queryKey: gardenKeys.picks })
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        // Một đồng nghiệp vừa hái trước: bông đã rời rạn.
        await flight.done
        removeFromReef(flower.id)
        toast.error('Bông hoa này vừa được người khác hái.')
        await queryClient.invalidateQueries({ queryKey: gardenKeys.reef })
      } else {
        flight.undo()
        toast.error(errorMessage(error))
      }
      await queryClient.invalidateQueries({ queryKey: gardenKeys.stats })
    }
  }

  function place(type: FlowerType, spot: Spot) {
    setPending({ type, ...spot })
  }

  function planted(flower: MyFlower) {
    if (pending) {
      // Hiện ngay ở chỗ vừa thả, trước khi rạn tải lại.
      const item: ReefItem = {
        id: flower.id,
        flowerType: flower.flowerType,
        x: pending.x,
        y: pending.y,
        mine: true,
        isSeed: false,
      }
      queryClient.setQueryData(reefQuery.queryKey, (old) => (old ? [...old, item] : [item]))
    }
    setFresh((old) => new Set(old).add(flower.id))
    setPending(null)
    setMode(null)
    setPreferred(null)
  }

  return (
    <GameShell
      game="SECRET_GARDEN"
      title="Khu vườn bí mật"
      intro="Thả điều chưa nói xuống rạn san hô. Không ai biết đó là bạn."
    >
      <ReefMap
        flowers={flowers}
        pending={pending}
        fresh={fresh}
        highlight={mode === 'pick'}
        canPick={picksLeft !== 0}
        zone={zone}
        onZone={setZone}
        onPick={setConfirming}
        frameRef={frameRef}
        stripRef={stripRef}
      >
        <p
          role="status"
          className="rounded-full bg-card/95 px-4 py-1.5 font-display text-sm font-semibold text-heading shadow-sm"
        >
          {stats === undefined ? 'Đang đếm hoa…' : `🌸 ${stats.bloomingCount} bông hoa đang nở`}
        </p>
      </ReefMap>

      {mode === 'plant' ? (
        <PlantTray
          left={stats?.flowersLeftToday}
          preferred={preferred}
          frameRef={frameRef}
          stripRef={stripRef}
          freeSpot={() => freeSpot(flowers ?? [], zone)}
          onZone={setZone}
          onPlace={place}
        />
      ) : null}
      {mode === 'pick' ? (
        <p role="status" className="paper px-4 py-3 font-medium text-heading">
          {picksLeft === 0
            ? PICK_LIMIT
            : `Chạm vào một bông hoa đang phát sáng trên rạn để hái. Hôm nay bạn còn ${picksLeft ?? '…'} lượt hái.`}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <ViewButton primary active={mode === 'plant'} onClick={() => toggleMode('plant')} icon={<Sprout aria-hidden />}>
          Trồng bông hoa
        </ViewButton>
        <ViewButton primary active={mode === 'pick'} onClick={() => toggleMode('pick')} icon={<Flower2 aria-hidden />}>
          Hái bông hoa
        </ViewButton>
        <ViewButton
          active={view === 'basket'}
          onClick={() => setView(view === 'basket' ? null : 'basket')}
          icon={<ShoppingBasket aria-hidden />}
        >
          Giỏ hoa đã hái
        </ViewButton>
        <ViewButton
          active={view === 'inbox'}
          onClick={() => setView(view === 'inbox' ? null : 'inbox')}
          icon={<Inbox aria-hidden />}
        >
          Hộp thư lời đáp
        </ViewButton>
        <ViewButton
          active={view === 'history'}
          onClick={() => setView(view === 'history' ? null : 'history')}
          icon={<History aria-hidden />}
        >
          Lịch sử hoa đã trồng
        </ViewButton>
      </div>
      {view === 'basket' ? <BasketView canReport={canReport} seeds={seedPicks} /> : null}
      {view === 'inbox' ? <InboxView canReport={canReport} /> : null}
      {view === 'history' ? <HistoryView /> : null}
      {stats ? (
        <p className="text-sm text-muted-foreground">
          Hôm nay bạn còn {stats.flowersLeftToday} lượt trồng hoa, {stats.picksLeftToday} lượt hái hoa và{' '}
          {stats.repliesLeftToday} lời đáp.
        </p>
      ) : null}

      <PlantDialog pending={pending} onCancel={() => setPending(null)} onPlanted={planted} />
      <PickConfirm
        target={confirming}
        picksLeft={picksLeft}
        onCancel={() => setConfirming(null)}
        onConfirm={(flower) => void confirmPick(flower)}
      />
      <ReadingDialog
        flower={reading}
        canReport={canReport}
        onClose={() => {
          setReading(null)
          void queryClient.invalidateQueries({ queryKey: gardenKeys.picks })
        }}
      />
    </GameShell>
  )
}
