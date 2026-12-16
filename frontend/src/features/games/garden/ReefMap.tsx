import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from 'cn'

import { labelOf, type FlowerType, type ReefItem } from './flowers'
import { placement, visibleZone, ZONES, type Spot } from './reef'
import { ReefFlower } from './ReefArt'
import { CreatureLayer, ZoneScene } from './ReefScenery'

import './garden.css'

export type Pending = Spot & { type: FlowerType }

type Props = {
  flowers: ReefItem[] | undefined
  /** Bông đang chờ viết lời nhắn, hiện mờ ở chỗ vừa thả. */
  pending: Pending | null
  /** Bông vừa trồng xong: mọc lên từ cát. */
  fresh: ReadonlySet<string>
  /** Đang ở chế độ hái: bông hái được phát sáng. */
  highlight: boolean
  /** Hôm nay còn lượt hái không (hoa mầm không tốn lượt). */
  canPick: boolean
  zone: number
  onZone: (zone: number) => void
  onPick: (flower: ReefItem) => void
  frameRef: RefObject<HTMLDivElement | null>
  stripRef: RefObject<HTMLDivElement | null>
  /** Phủ lên góc rạn, không cuộn theo: bộ đếm hoa. */
  children?: ReactNode
}

function Bloom({ type, index, fresh, glow }: { type: FlowerType; index: number; fresh: boolean; glow: boolean }) {
  return (
    <span
      className={cn(
        'relative block h-full',
        fresh && 'animate-[garden-sprout_0.9s_ease-out_both]',
        glow && 'garden-glow',
      )}
    >
      <ReefFlower
        type={type}
        className="h-full w-auto origin-[50%_86%] animate-sway motion-reduce:animate-none"
        // Độ trễ âm để các bông không đung đưa cùng nhịp ngay khi mở trang.
        style={{ animationDelay: `-${(index % 7) * 0.6}s` }}
      />
      {fresh ? (
        <span aria-hidden className="pointer-events-none absolute inset-0">
          {[18, 50, 80].map((left, n) => (
            <span
              key={left}
              className="absolute size-2 rounded-full bg-[#fff6d8] shadow-[0_0_6px_#fff6d8] opacity-0 animate-[garden-sparkle_1.2s_ease-in-out_2]"
              style={{ left: `${left}%`, top: `${20 + n * 12}%`, animationDelay: `${0.3 + n * 0.2}s` }}
            />
          ))}
        </span>
      ) : null}
    </span>
  )
}

/**
 * Rạn của Khu vườn bí mật: các khu nằm ngang, cuộn sang hai bên để tới khu khác. Hoa nằm đúng chỗ
 * người trồng thả; chạm vào bông của đồng nghiệp để hái.
 */
export function ReefMap({
  flowers,
  pending,
  fresh,
  highlight,
  canPick,
  zone,
  onZone,
  onPick,
  frameRef,
  stripRef,
  children,
}: Props) {
  const go = (next: number) => {
    const frame = frameRef.current
    if (frame) frame.scrollLeft = next * frame.clientWidth
    onZone(next)
  }
  const empty = flowers !== undefined && flowers.length === 0 && !pending

  return (
    <div className="grid gap-2">
      <div className="relative isolate overflow-hidden rounded-paper border border-[#81aab4] shadow-paper">
        <div
          ref={frameRef}
          role="region"
          tabIndex={0}
          aria-label="Rạn san hô của khu vườn. Cuộn ngang để sang khu khác."
          className="h-64 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain bg-[#c8e9eb] outline-none [scrollbar-width:thin] focus-visible:ring-4 focus-visible:ring-ring/60 motion-safe:scroll-smooth sm:h-80"
          onScroll={(event) => {
            const next = visibleZone(event.currentTarget)
            if (next !== zone) onZone(next)
          }}
        >
          <div ref={stripRef} className="relative h-full" style={{ width: `${ZONES.length * 100}%` }}>
            {ZONES.map((name, index) => (
              <div
                key={name}
                className="absolute inset-y-0 snap-start"
                style={{ left: `${(index * 100) / ZONES.length}%`, width: `${100 / ZONES.length}%` }}
              />
            ))}
            {ZONES.map((name, index) => (
              <ZoneScene key={name} index={index} />
            ))}
            <CreatureLayer />
            {flowers?.map((flower, index) => {
              const label = labelOf(flower.flowerType)
              const isFresh = fresh.has(flower.id)
              if (flower.mine) {
                return (
                  <div
                    key={flower.id}
                    data-flower-id={flower.id}
                    role="img"
                    aria-label={`Hoa của bạn: ${label}`}
                    className="absolute aspect-[96/92] -translate-x-1/2 -translate-y-1/2"
                    style={placement(flower)}
                  >
                    <span className="absolute -top-5 left-1/2 -translate-x-1/2 rounded-full bg-card/95 px-2 text-xs font-semibold whitespace-nowrap text-heading shadow-sm">
                      Của bạn
                    </span>
                    <Bloom type={flower.flowerType} index={index} fresh={isFresh} glow={false} />
                  </div>
                )
              }
              const locked = !canPick && !flower.isSeed
              return (
                <button
                  key={flower.id}
                  type="button"
                  data-flower-id={flower.id}
                  aria-label={`Hái bông ${label}${flower.isSeed ? ' (hoa mầm)' : ''}`}
                  aria-disabled={locked || undefined}
                  title={label}
                  className="absolute aspect-[96/92] -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full transition-[translate] outline-none hover:-translate-y-[56%] focus-visible:ring-4 focus-visible:ring-ring/70 aria-disabled:cursor-not-allowed"
                  style={placement(flower)}
                  onClick={() => onPick(flower)}
                >
                  <Bloom type={flower.flowerType} index={index} fresh={isFresh} glow={highlight && !locked} />
                </button>
              )
            })}
            {pending ? (
              <div
                aria-hidden
                className="pointer-events-none absolute aspect-[96/92] -translate-x-1/2 -translate-y-1/2"
                style={{ ...placement(pending), zIndex: 40 }}
              >
                <ReefFlower
                  type={pending.type}
                  className="h-full w-auto opacity-75 animate-[garden-pulse_1.4s_ease-in-out_infinite]"
                />
              </div>
            ) : null}
          </div>
        </div>
        {empty ? (
          <p className="pointer-events-none absolute inset-x-6 top-1/3 z-50 text-center font-display text-lg font-semibold text-heading">
            Rạn đang chờ những bông hoa mới. Hãy trồng bông đầu tiên nhé!
          </p>
        ) : null}
        <div className="pointer-events-none absolute top-3 left-3 z-50">{children}</div>
        <Button
          variant="outline"
          size="icon"
          aria-label="Khu trước"
          disabled={zone === 0}
          className="absolute top-1/2 left-2 z-50 -translate-y-1/2 rounded-full bg-card/90 shadow-sm disabled:opacity-0"
          onClick={() => go(zone - 1)}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Khu tiếp theo"
          disabled={zone === ZONES.length - 1}
          className="absolute top-1/2 right-2 z-50 -translate-y-1/2 rounded-full bg-card/90 shadow-sm disabled:opacity-0"
          onClick={() => go(zone + 1)}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div className="flex gap-1.5">
          {ZONES.map((name, index) => (
            <button
              key={name}
              type="button"
              aria-label={`Tới khu ${name}`}
              aria-current={index === zone ? 'true' : undefined}
              className="grid size-6 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => go(index)}
            >
              <span
                className={cn(
                  'block size-2.5 rounded-full transition-all',
                  index === zone ? 'w-6 bg-primary' : 'bg-muted-foreground/40',
                )}
              />
            </button>
          ))}
        </div>
        <p aria-live="polite" className="text-sm font-semibold text-heading">
          Khu {zone + 1}/{ZONES.length} · {ZONES[zone]}
        </p>
      </div>
    </div>
  )
}
