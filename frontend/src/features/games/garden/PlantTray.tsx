import { useEffect, useRef, type RefObject } from 'react'

import { useTrayDrag } from '@/components/useTrayDrag'
import { motionReduced } from '@/lib/motion'
import { cn } from 'cn'

import { FLOWERS, type FlowerType } from './flowers'
import { dropSpot, edgeZone, flowerSize, type Spot } from './reef'
import { ReefFlower } from './ReefArt'

const HELP_ID = 'plant-tray-help'
/** Sau khi tự cuộn sang khu bên cạnh, chờ chừng này (ms) mới cuộn tiếp. */
const EDGE_PAUSE = 700

type Props = {
  /** Lượt trồng còn lại hôm nay; chưa tải xong thì `undefined`. */
  left: number | undefined
  /** Loài vừa lớn lên ở Khu vườn nhỏ: xếp đầu khay. */
  preferred: FlowerType | null
  frameRef: RefObject<HTMLDivElement | null>
  stripRef: RefObject<HTMLDivElement | null>
  /** Chỗ trống của khu đang xem, cho người bấm thay vì kéo. */
  freeSpot: () => Spot
  onZone: (zone: number) => void
  onPlace: (type: FlowerType, spot: Spot) => void
}

function TrayFlower({
  type,
  label,
  preferred,
  disabled,
  frameRef,
  stripRef,
  freeSpot,
  onZone,
  onPlace,
}: Omit<Props, 'left' | 'preferred'> & { type: FlowerType; label: string; preferred: boolean; disabled: boolean }) {
  const lastEdge = useRef(0)
  const drag = useTrayDrag({
    size: () => flowerSize(stripRef.current),
    onMove: (clientX) => {
      const frame = frameRef.current
      const next = edgeZone(frame, clientX)
      if (frame && next !== null && Date.now() - lastEdge.current > EDGE_PAUSE) {
        lastEdge.current = Date.now()
        frame.scrollLeft = next * frame.clientWidth
        onZone(next)
      }
    },
    onDrop: (clientX, clientY) => {
      const spot = dropSpot(frameRef.current, stripRef.current, clientX, clientY)
      if (spot) onPlace(type, spot)
    },
    onClick: () => onPlace(type, freeSpot()),
  })

  return (
    <>
      <button
        type="button"
        aria-label={`Trồng ${label}`}
        aria-describedby={HELP_ID}
        disabled={disabled}
        className={cn(
          'relative grid min-h-11 w-full touch-none justify-items-center gap-1 rounded-xl border bg-card px-1 pt-2 pb-1.5 text-xs font-medium sm:px-2 sm:text-sm transition-[translate,box-shadow] outline-none hover:-translate-y-0.5 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
          preferred && 'border-primary bg-secondary text-secondary-foreground',
          drag.dragging && 'opacity-50',
        )}
        {...drag.handlers}
      >
        {preferred ? (
          <span className="absolute -top-2.5 rounded-full bg-primary px-2 text-xs whitespace-nowrap text-primary-foreground">
            Từ Khu vườn nhỏ
          </span>
        ) : null}
        <ReefFlower type={type} className="size-9 sm:size-12" />
        <span className="leading-tight">{label}</span>
      </button>
      {drag.ghost(<ReefFlower type={type} className="size-full" />)}
    </>
  )
}

/** Khay trồng hoa: kéo một loài vào rạn để trồng đúng chỗ, hoặc bấm để trồng ở chỗ trống. */
export function PlantTray({ left, preferred, ...rest }: Props) {
  const exhausted = left === 0
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    // Khay mở ra dưới rạn, dễ lọt khỏi màn hình (nhất là điện thoại): cuộn vừa đủ để thấy cả khay.
    section.current?.scrollIntoView?.({ block: 'nearest', behavior: motionReduced() ? 'auto' : 'smooth' })
  }, [])
  const ordered = preferred
    ? [
        ...FLOWERS.filter((flower) => flower.type === preferred),
        ...FLOWERS.filter((flower) => flower.type !== preferred),
      ]
    : FLOWERS

  return (
    <section
      ref={section}
      aria-labelledby="plant-tray-title"
      className="paper grid scroll-mt-20 scroll-mb-24 gap-3 p-4 sm:p-5 md:scroll-mb-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="plant-tray-title" className="text-lg font-semibold">
          Trồng bông hoa
        </h2>
        {left !== undefined ? (
          <span className="text-sm text-muted-foreground">Còn {left} lượt trồng hoa hôm nay</span>
        ) : null}
      </div>
      {exhausted ? (
        <p className="rounded-lg bg-secondary p-3 text-secondary-foreground">
          Hôm nay bạn đã trồng đủ số hoa. Hẹn gặp lại bạn vào ngày mai nhé!
        </p>
      ) : null}
      <p id={HELP_ID} className="text-sm text-muted-foreground">
        Kéo một loài hoa vào rạn để trồng đúng chỗ bạn muốn, hoặc bấm để trồng ở chỗ trống của khu đang xem. Kéo tới mép
        rạn để sang khu bên cạnh.
      </p>
      <ul className="grid grid-cols-5 gap-x-1.5 gap-y-3 pt-1 sm:gap-x-2">
        {ordered.map((flower) => (
          <li key={flower.type}>
            <TrayFlower
              type={flower.type}
              label={flower.label}
              preferred={flower.type === preferred}
              disabled={exhausted}
              {...rest}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
