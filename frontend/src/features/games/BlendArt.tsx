import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'

import { cn } from 'cn'
import { useMotionReduced } from '@/lib/motion'

import { MIN_MASH_HITS, mixSmoothieColors, pickDriftingFruit, type BowlPiece, type Fruit } from './fruits'

/** Hình từng trái, tâm ở gốc tọa độ, rộng khoảng 24 đơn vị. */
const FRUIT_ART: Record<Fruit['id'], ReactNode> = {
  strawberry: (
    <>
      <path fill="#e87683" d="M0-5C-13-14-12 1-7 6L0 11 7 5C14-2 11-13 0-5Z" />
      <path fill="#638d66" d="m0-6-8-2 5-2 3-4 3 4 6 1Z" />
      <path d="M-5-1h1m7 0h1M-2 4h1" stroke="#fff1be" strokeLinecap="round" />
    </>
  ),
  banana: (
    <>
      <path fill="#efc45f" d="M-10-3Q2 4 7-10l4 2Q9 10-3 9q-6-1-8-8Z" />
      <path d="M-8 1Q2 9 8-6" fill="none" stroke="#fff0b1" strokeWidth="2" />
      <path d="m7-10 3-2 2 3m-23 7 1 3" stroke="#966735" strokeWidth="2" />
    </>
  ),
  mango: (
    <>
      <path fill="#f2ac58" d="M-7-7q10-7 16 1 6 9-5 14-9 5-14-2-4-6 3-13Z" />
      <path fill="#e18264" d="M1-9q12 0 10 9-2 6-7 8 4-8-3-17Z" />
      <path fill="#668f69" d="M-2-8q1-7 10-5-3 5-10 5Z" />
    </>
  ),
  pineapple: (
    <>
      <path fill="#eabe64" d="M-7-3q-6 14 7 15 13-1 7-15-3-4-7-4t-7 4Z" />
      <path fill="#668f69" d="m-3-5-7-6 7 1 3-5 3 5 7-1-7 6Z" />
      <path d="m-5 0 9 8m-9-1 9-8m-3-1 6 5" stroke="#c38d49" strokeWidth="1.2" />
    </>
  ),
  blueberry: (
    <>
      <circle cx="-5" cy="0" r="6" fill="#7d85b4" />
      <circle cx="5" cy="-1" r="6" fill="#8c8bbd" />
      <circle cx="1" cy="6" r="6" fill="#666c9b" />
      <path d="m-6-2 2 1m8-2 2 1M0 4l1 2 2-1" stroke="#e3dff3" fill="none" strokeLinecap="round" />
    </>
  ),
  orange: (
    <>
      <circle r="10" fill="#ec9a55" />
      <path fill="#ffbf76" d="M-7 4a8 8 0 0 1 9-11q-8 2-9 11Z" />
      <path fill="#668f69" d="M0-9q3-7 10-5-3 6-10 5Z" />
    </>
  ),
}

/** Biểu tượng nhỏ của một trái cây, dùng trong danh sách và bong bóng trôi nổi. */
export function FruitIcon({ fruit, className }: { fruit: Fruit; className?: string }) {
  return (
    <svg viewBox="-13 -15 26 28" aria-hidden className={cn('size-7 shrink-0', className)}>
      {FRUIT_ART[fruit.id]}
    </svg>
  )
}

/** Dải màu nước cốt trộn theo tỉ lệ số miếng trái cây trong cối. */
function Mixture({ id, stops }: { id: string; stops: readonly [string, string, string] }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor={stops[0]} />
      <stop offset="50%" stopColor={stops[1]} />
      <stop offset="100%" stopColor={stops[2]} />
    </linearGradient>
  )
}

const VIEW_W = 320
const VIEW_H = 200
const BOWL = 'M38 90h82l14-7-9 18-10 41q-3 10-13 10H60q-12 0-15-12Z'

const BOWL_SLOTS = [
  { x: 60, y: 132 },
  { x: 82, y: 134 },
  { x: 102, y: 129 },
  { x: 67, y: 115 },
  { x: 91, y: 116 },
  { x: 54, y: 121 },
  { x: 108, y: 118 },
  { x: 78, y: 123 },
  { x: 96, y: 135 },
] as const

const SPLASHES = [
  { x: 56, y: 84, r: 3.6, anim: 'animate-splash-left', delay: '0ms' },
  { x: 70, y: 80, r: 2.8, anim: 'animate-splash-up', delay: '35ms' },
  { x: 84, y: 82, r: 4, anim: 'animate-splash-up', delay: '0ms' },
  { x: 98, y: 80, r: 3, anim: 'animate-splash-right', delay: '25ms' },
  { x: 112, y: 85, r: 3.4, anim: 'animate-splash-right', delay: '50ms' },
] as const

/** Giọt nước cốt bắn quanh miệng cối theo màu các trái cây đã chọn. */
function SplashDroplets({ fruits }: { fruits: readonly Fruit[] }) {
  const palette = fruits.length ? fruits.map((fruit) => fruit.color) : ['#f07998']
  return (
    <g data-testid="blend-splash">
      {SPLASHES.map((drop, index) => (
        <g key={index} transform={`translate(${drop.x} ${drop.y})`}>
          <circle
            r={drop.r}
            fill={palette[index % palette.length]}
            stroke="#fff7e2"
            strokeWidth="0.9"
            style={{ animationDelay: drop.delay }}
            className={cn(drop.anim, 'motion-reduce:hidden')}
          />
        </g>
      ))}
    </g>
  )
}

type Drifter = {
  uid: number
  fruit: Fruit
  initX: number
  baseY: number
  speed: number
  phase: number
}

const LANE_PRESETS = [
  { x: 196, y: 46, speed: 16, phase: 0.2 },
  { x: 248, y: 96, speed: 13, phase: 2.1 },
  { x: 288, y: 58, speed: 18, phase: 4.0 },
] as const

function initialDrifters(pickedIds: ReadonlySet<Fruit['id']>): Drifter[] {
  const seen = new Set<Fruit['id']>()
  return LANE_PRESETS.map((lane, index) => {
    const fruit = pickDriftingFruit(pickedIds, seen)
    seen.add(fruit.id)
    return {
      uid: index + 1,
      fruit,
      initX: lane.x,
      baseY: lane.y,
      speed: lane.speed,
      phase: lane.phase,
    }
  })
}

function isInBowlZone(svgX: number, svgY: number): boolean {
  return svgX >= 18 && svgX <= 166 && svgY >= 46 && svgY <= 178
}

/**
 * Hoa quả ngẫu nhiên trôi nhẹ theo dòng nước phía sau/bên phải khi đang dầm.
 * Hỗ trợ kéo thả (pointer capture) hoặc chạm/nhấn phím Enter để ném trực tiếp vào cối.
 */
function FloatingFruitsLayer({
  stageRef,
  pickedIds,
  reducedMotion,
  onDropHover,
  onCatch,
}: {
  stageRef: React.RefObject<HTMLDivElement | null>
  pickedIds: ReadonlySet<Fruit['id']>
  reducedMotion: boolean
  onDropHover: (active: boolean) => void
  onCatch: (fruit: Fruit) => void
}) {
  const [drifters, setDrifters] = useState<Drifter[]>(() => initialDrifters(pickedIds))
  const [dragState, setDragState] = useState<{
    uid: number
    startX: number
    startY: number
    moved: boolean
    x: number
    y: number
  } | null>(null)
  const nextUid = useRef(LANE_PRESETS.length + 1)
  const pickedRef = useRef(pickedIds)
  const dragRef = useRef(dragState)
  const driftersRef = useRef(drifters)
  const btnRefs = useRef<Record<number, HTMLButtonElement | null>>({})
  const posRef = useRef<Record<number, { x: number; y: number }>>({})
  const suppressClickUid = useRef<number | null>(null)

  useEffect(() => {
    pickedRef.current = pickedIds
  }, [pickedIds])

  useEffect(() => {
    dragRef.current = dragState
  }, [dragState])

  useEffect(() => {
    driftersRef.current = drifters
    for (const item of drifters) {
      const pos = posRef.current[item.uid] ?? { x: item.initX, y: item.baseY }
      posRef.current[item.uid] = pos
      const btn = btnRefs.current[item.uid]
      if (btn && !(dragRef.current?.moved && dragRef.current.uid === item.uid)) {
        btn.style.left = `${(pos.x / VIEW_W) * 100}%`
        btn.style.top = `${(pos.y / VIEW_H) * 100}%`
      }
    }
  }, [drifters])

  useEffect(() => {
    if (reducedMotion) return
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const draggingUid = dragRef.current?.moved ? dragRef.current.uid : null
      const wrappedUids: number[] = []
      for (const item of driftersRef.current) {
        if (item.uid === draggingUid) continue
        const cur = posRef.current[item.uid] ?? { x: item.initX, y: item.baseY }
        const nextX = cur.x - item.speed * dt
        if (nextX < 164) {
          wrappedUids.push(item.uid)
          continue
        }
        const bob = Math.sin(now / 700 + item.phase) * 5
        const nextY = Math.max(24, Math.min(144, item.baseY + bob))
        posRef.current[item.uid] = { x: nextX, y: nextY }
        const btn = btnRefs.current[item.uid]
        if (btn) {
          btn.style.left = `${(nextX / VIEW_W) * 100}%`
          btn.style.top = `${(nextY / VIEW_H) * 100}%`
        }
      }
      if (wrappedUids.length > 0) {
        setDrifters((current) => {
          const driftingIds = new Set(current.map((item) => item.fruit.id))
          return current.map((item) => {
            if (!wrappedUids.includes(item.uid)) return item
            driftingIds.delete(item.fruit.id)
            const freshFruit = pickDriftingFruit(pickedRef.current, driftingIds)
            driftingIds.add(freshFruit.id)
            const lane = LANE_PRESETS[item.uid % LANE_PRESETS.length]!
            posRef.current[item.uid] = { x: 300, y: lane.y }
            return { ...item, fruit: freshFruit, initX: 300, baseY: lane.y }
          })
        })
      }
      raf = window.requestAnimationFrame(step)
    }
    raf = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(raf)
  }, [reducedMotion])

  function toSvgPoint(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return null
    const x = ((clientX - rect.left) / rect.width) * VIEW_W
    const y = ((clientY - rect.top) / rect.height) * VIEW_H
    return {
      x: Math.max(16, Math.min(VIEW_W - 16, x)),
      y: Math.max(18, Math.min(VIEW_H - 18, y)),
    }
  }

  function catchAndRespawn(drifter: Drifter) {
    onCatch(drifter.fruit)
    delete posRef.current[drifter.uid]
    setDrifters((current) => {
      const others = new Set(current.filter((item) => item.uid !== drifter.uid).map((item) => item.fruit.id))
      const nextPicked = new Set([...pickedRef.current, drifter.fruit.id])
      const replacement = pickDriftingFruit(nextPicked, others)
      const uid = nextUid.current++
      const lane = LANE_PRESETS[uid % LANE_PRESETS.length]!
      posRef.current[uid] = { x: 296, y: lane.y }
      return current.map((item) =>
        item.uid === drifter.uid
          ? {
              uid,
              fruit: replacement,
              initX: 296,
              baseY: lane.y,
              speed: lane.speed,
              phase: lane.phase,
            }
          : item,
      )
    })
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>, item: Drifter) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const cur = posRef.current[item.uid] ?? { x: item.initX, y: item.baseY }
    setDragState({
      uid: item.uid,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      x: cur.x,
      y: cur.y,
    })
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>, item: Drifter) {
    const active = dragRef.current
    if (!active || active.uid !== item.uid) return
    const dist = Math.hypot(event.clientX - active.startX, event.clientY - active.startY)
    const moved = active.moved || dist >= 4
    const point = toSvgPoint(event.clientX, event.clientY)
    const nextX = point?.x ?? active.x
    const nextY = point?.y ?? active.y
    setDragState({ ...active, moved, x: nextX, y: nextY })
    if (moved) {
      posRef.current[item.uid] = { x: nextX, y: nextY }
      event.currentTarget.style.left = `${(nextX / VIEW_W) * 100}%`
      event.currentTarget.style.top = `${(nextY / VIEW_H) * 100}%`
      onDropHover(isInBowlZone(nextX, nextY))
    }
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>, item: Drifter, cancelled = false) {
    const active = dragRef.current
    if (!active || active.uid !== item.uid) return
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    onDropHover(false)
    if (active.moved) {
      suppressClickUid.current = item.uid
      if (!cancelled && isInBowlZone(active.x, active.y)) {
        catchAndRespawn(item)
      } else {
        posRef.current[item.uid] = { x: item.initX, y: item.baseY }
        event.currentTarget.style.left = `${(item.initX / VIEW_W) * 100}%`
        event.currentTarget.style.top = `${(item.baseY / VIEW_H) * 100}%`
      }
    }
    setDragState(null)
  }

  return (
    <div data-testid="floating-fruits" className="pointer-events-none absolute inset-0 overflow-hidden rounded-paper">
      {drifters.map((item) => {
        const dragging = dragState?.uid === item.uid && dragState.moved
        return (
          <button
            key={item.uid}
            ref={(element) => {
              btnRefs.current[item.uid] = element
              if (element && !element.style.left) {
                element.style.left = `${(item.initX / VIEW_W) * 100}%`
                element.style.top = `${(item.baseY / VIEW_H) * 100}%`
              }
            }}
            type="button"
            aria-label={`Ném ${item.fruit.name} vào ly`}
            title={`Kéo hoặc chạm để thêm ${item.fruit.name}`}
            style={{ WebkitUserSelect: 'none' }}
            className={cn(
              'pointer-events-auto absolute grid size-11 -translate-x-1/2 -translate-y-1/2 touch-none place-items-center rounded-full border border-white/75 bg-card/85 shadow-sm transition-transform select-none',
              'hover:scale-110 focus-visible:scale-110 active:scale-95',
              dragging ? 'z-30 scale-125 cursor-grabbing shadow-md' : 'z-10 cursor-grab',
            )}
            onPointerDown={(event) => handlePointerDown(event, item)}
            onPointerMove={(event) => handlePointerMove(event, item)}
            onPointerUp={(event) => finishDrag(event, item, false)}
            onPointerCancel={(event) => finishDrag(event, item, true)}
            onClick={() => {
              if (suppressClickUid.current === item.uid) {
                suppressClickUid.current = null
                return
              }
              catchAndRespawn(item)
            }}
          >
            <FruitIcon fruit={item.fruit} className="pointer-events-none size-7" />
          </button>
        )
      })}
    </div>
  )
}

/**
 * Cảnh cối giấy trên cát biển:
 * - Chọn trái: cối cân giữa, chày sẵn sàng.
 * - Đang dầm: cối rung đàn hồi, sóng nước lắc, giọt bắn theo màu tổ hợp, hoa quả trôi nổi kéo ném vào được.
 * - Hoàn tất: cối nghiêng rót dòng sinh tố sang ly, mực nước trong cối hạ xuống, ly dâng đầy cùng đá và trang trí.
 */
export function BlendScene({
  fruits,
  pieces,
  hits,
  targetHits = MIN_MASH_HITS,
  splashCount = hits,
  level,
  done,
  running = false,
  onCatchFruit,
}: {
  fruits: readonly Fruit[]
  pieces?: readonly BowlPiece[]
  hits: number
  targetHits?: number
  splashCount?: number
  level: number
  done: boolean
  running?: boolean
  onCatchFruit?: (fruit: Fruit) => void
}) {
  const id = useId()
  const stageRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useMotionReduced()
  const [dropHover, setDropHover] = useState(false)

  const juice = `${id}-juice`
  const bowl = `${id}-bowl`
  const activePieces: readonly BowlPiece[] = pieces ?? fruits.map((fruit) => ({ key: fruit.id, fruit, addedAtHit: 0 }))
  const pieceFruits = activePieces.map((piece) => piece.fruit)
  const colorMix = mixSmoothieColors(pieceFruits)
  const pickedIds = new Set(fruits.map((fruit) => fruit.id))

  // Mặt nước cốt: 150 là đáy cối, 100 là gần miệng cối.
  const surface = 150 - (level / 90) * 50
  const wavePath = `M24 ${surface} Q46 ${surface - 4} 68 ${surface} T112 ${surface} T146 ${surface} V162 H24 Z`
  const beatOdd = hits % 2 === 1

  const bowlTransform = done
    ? 'translate(8px, 2px) scale(0.76)'
    : running
      ? 'translate(16px, 12px) scale(1.06)'
      : 'translate(74px, 12px) scale(1.06)'

  return (
    <div ref={stageRef} className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        aria-hidden
        data-testid="blend-scene"
        data-level={level}
        data-stage={done ? 'done' : running ? 'running' : 'choosing'}
        data-fruits={fruits.map((fruit) => fruit.id).join(',')}
        data-color={colorMix.base}
        className="pointer-events-none block w-full rounded-paper shadow-paper dark:brightness-[.85]"
      >
        <defs>
          <Mixture id={juice} stops={colorMix.stops} />
          <clipPath id={bowl}>
            <path d={BOWL} />
          </clipPath>
        </defs>
        <rect width={VIEW_W} height={VIEW_H} fill="#cfe7ea" />
        <path fill="#a8c9d1" d="M0 143q72-30 148 0t172-4v61H0Z" />
        <path fill="#f6eedb" d="M0 163q94-24 170 0t150-5v42H0Z" />
        <g
          fill="#f9f6e9"
          stroke="#9cc4cc"
          className={cn(
            '[transform-box:fill-box] [transform-origin:center]',
            (running || done) && 'animate-float motion-reduce:animate-none',
          )}
        >
          <circle cx="30" cy="61" r="5" />
          <circle cx="44" cy="40" r="3" />
          <circle cx="294" cy="64" r="7" />
          <circle cx="278" cy="42" r="4" />
        </g>
        <path
          d="M14 168q8-30-2-58m2 36q16-14 14-34"
          fill="none"
          stroke="#729e87"
          strokeWidth="6"
          strokeLinecap="round"
          className={cn(
            '[transform-box:fill-box] [transform-origin:14px_168px]',
            (running || done) && 'animate-sway motion-reduce:animate-none',
          )}
        />
        <path
          d="M305 170q-8-26 2-50m-2 30q-14-10-14-26"
          fill="none"
          stroke="#729e87"
          strokeWidth="6"
          strokeLinecap="round"
          style={{ animationDelay: '-1.5s' }}
          className={cn(
            '[transform-box:fill-box] [transform-origin:305px_170px]',
            (running || done) && 'animate-sway motion-reduce:animate-none',
          )}
        />

        <g
          style={{ transform: bowlTransform }}
          opacity={done ? 0.9 : 1}
          className="transition-[transform,opacity] duration-500 ease-out motion-reduce:transition-none"
        >
          <g
            className={cn(
              '[transform-box:fill-box] [transform-origin:95%_10%]',
              done && 'animate-bowl-pour-tilt motion-reduce:animate-none',
            )}
          >
            <g
              className={cn(
                '[transform-box:fill-box] [transform-origin:81px_152px]',
                !done && hits > 0 && (beatOdd ? 'animate-bowl-jiggle-a' : 'animate-bowl-jiggle-b'),
                'motion-reduce:animate-none',
              )}
            >
              <path d={BOWL} fill="#f8e9cc" stroke="#1f5e7b" strokeWidth="2.5" />
              {level > 0 ? (
                <g clipPath={`url(#${bowl})`}>
                  <g
                    className={cn(
                      '[transform-box:fill-box] [transform-origin:center_bottom]',
                      done && 'animate-bowl-drain motion-reduce:animate-none',
                    )}
                  >
                    <g
                      className={cn(
                        '[transform-box:fill-box] [transform-origin:center]',
                        !done && hits > 0 && (beatOdd ? 'animate-slosh-a' : 'animate-slosh-b'),
                        'motion-reduce:animate-none',
                      )}
                    >
                      <path
                        d={wavePath}
                        fill={`url(#${juice})`}
                        opacity=".84"
                        className="transition-[d] duration-200 motion-reduce:transition-none"
                      />
                    </g>
                  </g>
                </g>
              ) : null}
              {activePieces.map((piece, index) => {
                const slot = BOWL_SLOTS[index % BOWL_SLOTS.length]!
                const ringOffset = Math.floor(index / BOWL_SLOTS.length) * 3
                const pieceHits = Math.max(0, hits - piece.addedAtHit)
                const span = Math.max(4, targetHits - piece.addedAtHit)
                const mashRatio = Math.min(1, pieceHits / span)
                const squashY = Math.max(0.14, 1 - mashRatio * 0.86)
                const squashX = 0.9 + mashRatio * 0.26
                const fade = done ? 0.16 : Math.max(0.22, 1 - mashRatio * 0.78)
                return (
                  <g key={piece.key} transform={`translate(${slot.x + ringOffset} ${slot.y - ringOffset})`}>
                    <g className={cn(piece.addedAtHit > 0 && 'animate-plop-in motion-reduce:animate-none')}>
                      <g opacity={fade} transform={`scale(${squashX} ${squashY})`}>
                        <g
                          style={{ animationDelay: `${(index % 3) * 25}ms` }}
                          className={cn(
                            '[transform-box:fill-box] [transform-origin:center]',
                            !done && hits > 0 && (beatOdd ? 'animate-fruit-hop-a' : 'animate-fruit-hop-b'),
                            'motion-reduce:animate-none',
                          )}
                        >
                          {FRUIT_ART[piece.fruit.id]}
                        </g>
                      </g>
                    </g>
                  </g>
                )
              })}
              <ellipse
                cx="81"
                cy="91"
                rx="43"
                ry="10"
                fill="#fff4d9"
                fillOpacity=".55"
                stroke="#1f5e7b"
                strokeWidth="2"
              />
              {dropHover && running ? (
                <ellipse
                  cx="81"
                  cy="91"
                  rx="49"
                  ry="14"
                  fill="none"
                  stroke="#175854"
                  strokeWidth="2.5"
                  strokeDasharray="5 4"
                />
              ) : null}
            </g>
          </g>

          {!done && splashCount > 0 ? <SplashDroplets key={`splash-${splashCount}`} fruits={pieceFruits} /> : null}

          {done ? null : (
            // Đổi `key` mỗi lần dầm để hoạt ảnh chạy lại.
            <g
              key={hits}
              className={cn(
                '[transform-box:fill-box] [transform-origin:86px_106px]',
                hits > 0 && 'animate-mash motion-reduce:animate-none',
              )}
            >
              <path
                d="m83 104 34-59q4-7 10-4 6 4 2 10l-33 61q-4 8-12 4-6-4-1-12Z"
                fill="#edc385"
                stroke="#956b3b"
                strokeWidth="1.5"
              />
            </g>
          )}
        </g>

        {done ? (
          <>
            <g data-testid="blend-pour-stream" className="motion-reduce:hidden">
              <path
                d="M117 65 Q176 42 228 114"
                fill="none"
                stroke={`url(#${juice})`}
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeDasharray="140"
                className="animate-pour-stream"
              />
              <path
                d="M117 65 Q176 42 228 114"
                fill="none"
                stroke="#fff8e6"
                strokeOpacity=".45"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="140"
                className="animate-pour-stream"
              />
            </g>
            <g transform="translate(-46 -42) scale(1.32)">
              <g className="[transform-box:fill-box] [transform-origin:210px_170px] animate-glass-pop motion-reduce:animate-none">
                <path
                  d="M174 86h73l-9 78q-1 7-8 7h-38q-8 0-9-7Z"
                  fill="#f7fcfb"
                  fillOpacity=".85"
                  stroke="#1f5e7b"
                  strokeWidth="2.5"
                />
                <g className="[transform-box:fill-box] [transform-origin:center_bottom] animate-glass-fill motion-reduce:animate-none">
                  <path d="M179 116q16-6 32 0t30 0l-6 47q-1 5-6 5h-37q-5 0-6-5Z" fill={`url(#${juice})`} />
                </g>
                <g className="[transform-box:fill-box] [transform-origin:center] animate-garnish-pop motion-reduce:animate-none">
                  <g
                    fill="#fff"
                    fillOpacity=".72"
                    stroke="#a4c9d5"
                    className="[transform-box:fill-box] [transform-origin:center] animate-ice-bob motion-reduce:animate-none"
                  >
                    <rect x="191" y="123" width="15" height="15" rx="3" transform="rotate(-12 199 131)" />
                    <rect x="216" y="134" width="14" height="14" rx="3" transform="rotate(15 223 141)" />
                  </g>
                  <g className="[transform-box:fill-box] [transform-origin:230px_96px] animate-sway motion-reduce:animate-none">
                    <path d="M230 90a18 18 0 0 1 33 3l-33 12Z" fill="#ffce83" stroke="#dc9350" strokeWidth="2" />
                    <path d="M215 92q-14-18 2-23 8 8-2 23m1 0q15-17 23-7-4 10-23 7" fill="#79a88b" />
                  </g>
                </g>
                <g fill="#fff6dd">
                  <circle
                    cx="198"
                    cy="126"
                    r="2.6"
                    className="[transform-box:fill-box] animate-fizz motion-reduce:animate-none"
                  />
                  <circle
                    cx="213"
                    cy="122"
                    r="2.2"
                    style={{ animationDelay: '-0.8s' }}
                    className="[transform-box:fill-box] animate-fizz motion-reduce:animate-none"
                  />
                  <circle
                    cx="225"
                    cy="128"
                    r="2"
                    style={{ animationDelay: '-1.4s' }}
                    className="[transform-box:fill-box] animate-fizz motion-reduce:animate-none"
                  />
                  <path
                    d="M251 111l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"
                    className="[transform-box:fill-box] [transform-origin:center] animate-twinkle motion-reduce:animate-none"
                  />
                  <path
                    d="M170 98l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5Z"
                    style={{ animationDelay: '-0.9s' }}
                    className="[transform-box:fill-box] [transform-origin:center] animate-twinkle motion-reduce:animate-none"
                  />
                </g>
              </g>
            </g>
          </>
        ) : null}
      </svg>

      {running && !done && onCatchFruit ? (
        <FloatingFruitsLayer
          stageRef={stageRef}
          pickedIds={pickedIds}
          reducedMotion={reducedMotion}
          onDropHover={setDropHover}
          onCatch={onCatchFruit}
        />
      ) : null}
    </div>
  )
}
