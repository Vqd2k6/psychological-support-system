import { Eraser, WandSparkles, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'

import { SeaIcon } from '@/components/SeaIcon'
import { SEA_ICONS, type SeaIconName } from '@/components/seaIcons'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { motionReduced } from '@/lib/motion'
import { cn } from 'cn'

import {
  EMPTY_DECOR,
  MAX_STICKERS,
  STICKER_CHOICES,
  STICKER_SCALE,
  TAPE_CHOICES,
  addSticker,
  addStickerAt,
  defaultDecor,
  stickerLabel,
  tapeBackground,
  within,
  type Decor,
  type Sticker,
  type Tape,
} from './decor'

const HELP_ID = 'dlm-sticker-help'
const STEP = 0.02
/** Kéo quá chừng này (px) mới tính là kéo sticker từ khay, ít hơn là bấm. */
const DRAG_START = 6

const KEY_MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
}

type Point = { x: number; y: number }

/** Giữ con trỏ cho nút đang kéo. Con trỏ vừa nhả hoặc môi trường không hỗ trợ thì bỏ qua. */
function capture(event: PointerEvent<HTMLElement>) {
  try {
    event.currentTarget.setPointerCapture(event.pointerId)
  } catch {
    // Không giữ được thì vẫn kéo được trong phạm vi nút.
  }
}

/** Vị trí con trỏ theo tỷ lệ 0..1 của khung; `null` khi nằm ngoài khung. */
function relative(target: HTMLElement | null, clientX: number, clientY: number, clampInside = false): Point | null {
  const box = target?.getBoundingClientRect()
  if (!box || box.width === 0 || box.height === 0) return null
  const x = (clientX - box.left) / box.width
  const y = (clientY - box.top) / box.height
  if (!clampInside && (x < 0 || x > 1 || y < 0 || y > 1)) return null
  return within(x, y)
}

/** Nảy nhẹ khi sticker vừa dán lên thiệp. */
function usePop(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current
    if (!element || motionReduced() || typeof element.animate !== 'function') return
    const animation = element.animate(
      [
        { transform: 'scale(0.3)', opacity: 0 },
        { transform: 'scale(1.15)', opacity: 1, offset: 0.6 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 420, easing: 'ease-out' },
    )
    return () => animation.cancel()
  }, [ref])
}

const place = (sticker: Sticker) => ({
  left: `${sticker.x * 100}%`,
  top: `${sticker.y * 100}%`,
  width: `${STICKER_SCALE * 100}%`,
  transform: `translate(-50%, -50%) rotate(${sticker.angle}deg)`,
})

function PlacedSticker({
  sticker,
  stage,
  onMove,
  onRemove,
}: {
  sticker: Sticker
  stage: RefObject<HTMLElement | null>
  onMove: (position: Point) => void
  onRemove: () => void
}) {
  const art = useRef<HTMLSpanElement>(null)
  usePop(art)
  const label = stickerLabel(sticker.name)

  function drag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.currentTarget.hasPointerCapture?.(event.pointerId)) return
    const position = relative(stage.current, event.clientX, event.clientY, true)
    if (position) onMove(position)
  }

  function keys(event: KeyboardEvent<HTMLButtonElement>) {
    const move = KEY_MOVES[event.key]
    if (move) {
      event.preventDefault()
      onMove(within(sticker.x + move[0], sticker.y + move[1]))
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      onRemove()
    }
  }

  return (
    <div className="group pointer-events-auto absolute aspect-square" style={place(sticker)}>
      <button
        type="button"
        aria-label={`Sticker ${label}`}
        aria-describedby={HELP_ID}
        className="size-full cursor-grab touch-none rounded-full outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/60 active:cursor-grabbing"
        onPointerDown={(event) => {
          if (event.button !== 0) return
          capture(event)
        }}
        onPointerMove={drag}
        onKeyDown={keys}
      >
        <span ref={art} className="block size-full">
          <SeaIcon name={sticker.name} className="size-full drop-shadow-[1px_2px_0_rgb(120_95_60/0.35)]" />
        </span>
      </button>
      <button
        type="button"
        aria-label={`Gỡ sticker ${label}`}
        className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border border-[#6d8a86] bg-[#fffaf0] text-[#23434f] opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
        onClick={onRemove}
      >
        <X aria-hidden className="size-3.5" />
      </button>
    </div>
  )
}

/**
 * Sticker trên bưu thiếp trong cửa sổ trang trí: kéo thả bằng chuột/cảm ứng, hoặc phím mũi tên.
 * `stage` là khung bưu thiếp mà lớp này phủ lên, dùng để đổi vị trí con trỏ ra tỷ lệ.
 */
export function StickerLayer({
  decor,
  stage,
  onChange,
}: {
  decor: Decor
  stage: RefObject<HTMLElement | null>
  onChange: (decor: Decor) => void
}) {
  const update = (id: number, change: (sticker: Sticker) => Sticker | null) =>
    onChange({
      ...decor,
      stickers: decor.stickers.flatMap((sticker) => {
        if (sticker.id !== id) return [sticker]
        const next = change(sticker)
        return next ? [next] : []
      }),
    })

  return (
    <div className="pointer-events-none absolute inset-0">
      {decor.stickers.map((sticker) => (
        <PlacedSticker
          key={sticker.id}
          sticker={sticker}
          stage={stage}
          onMove={(position) => update(sticker.id, (old) => ({ ...old, ...position }))}
          onRemove={() => update(sticker.id, () => null)}
        />
      ))}
    </div>
  )
}

/** Sticker trên album ở trang, chỉ để nhìn: sửa trong cửa sổ trang trí. */
export function StickerDisplay({ stickers }: { stickers: Sticker[] }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
      {stickers.map((sticker) => (
        <div key={sticker.id} className="absolute aspect-square max-w-24 min-w-10" style={place(sticker)}>
          <SeaIcon name={sticker.name} className="size-full drop-shadow-[1px_2px_0_rgb(120_95_60/0.35)]" />
        </div>
      ))}
    </div>
  )
}

/** Một ô trong khay: bấm để thêm vào chỗ trống, hoặc kéo thả vào đúng chỗ trên thiệp. */
function TrayItem({
  name,
  label,
  disabled,
  dropTarget,
  onAdd,
  onDrop,
}: {
  name: SeaIconName
  label: string
  disabled: boolean
  dropTarget: RefObject<HTMLElement | null>
  onAdd: () => void
  onDrop: (position: Point) => void
}) {
  const start = useRef<Point | null>(null)
  const dragged = useRef(false)
  const [ghost, setGhost] = useState<{ x: number; y: number; size: number } | null>(null)

  const stop = () => {
    start.current = null
    setGhost(null)
  }

  return (
    <>
      <Button
        variant="outline"
        className="size-12 touch-none p-1.5"
        aria-label={`Thêm sticker ${label}`}
        title={label}
        disabled={disabled}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          start.current = { x: event.clientX, y: event.clientY }
          dragged.current = false
          capture(event)
        }}
        onPointerMove={(event) => {
          if (!start.current) return
          const distance = Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y)
          if (!dragged.current && distance < DRAG_START) return
          dragged.current = true
          const width = dropTarget.current?.getBoundingClientRect().width ?? 0
          setGhost({ x: event.clientX, y: event.clientY, size: Math.max(40, width * STICKER_SCALE) })
        }}
        onPointerUp={(event) => {
          if (start.current && dragged.current) {
            const position = relative(dropTarget.current, event.clientX, event.clientY)
            if (position) onDrop(position)
          }
          stop()
        }}
        onPointerCancel={() => {
          dragged.current = false
          stop()
        }}
        onClick={() => {
          // Vừa kéo xong thì không tính là bấm.
          if (dragged.current) {
            dragged.current = false
            return
          }
          onAdd()
        }}
      >
        <SeaIcon name={name} className="size-full" />
      </Button>
      {ghost
        ? createPortal(
            <img
              src={SEA_ICONS[name]}
              alt=""
              aria-hidden
              className="pointer-events-none fixed z-[100] object-contain opacity-90 drop-shadow-[2px_4px_0_rgb(120_95_60/0.35)]"
              style={{
                left: ghost.x,
                top: ghost.y,
                width: ghost.size,
                height: ghost.size,
                transform: 'translate(-50%, -50%) rotate(-8deg)',
              }}
            />,
            document.body,
          )
        : null}
    </>
  )
}

/** Bảng trang trí trong cửa sổ: khay sticker, màu băng keo, trang trí mẫu và bỏ hết. */
export function DecorPanel({
  decor,
  dropTarget,
  onChange,
  className,
}: {
  decor: Decor
  dropTarget: RefObject<HTMLElement | null>
  onChange: (decor: Decor) => void
  className?: string
}) {
  const full = decor.stickers.length >= MAX_STICKERS

  return (
    <div className={cn('grid content-start gap-5', className)}>
      <div className="grid gap-2">
        <h3 className="font-semibold">Thêm sticker</h3>
        <div className="flex flex-wrap gap-2">
          {STICKER_CHOICES.map((choice) => (
            <TrayItem
              key={choice.name}
              name={choice.name}
              label={choice.label}
              disabled={full}
              dropTarget={dropTarget}
              onAdd={() => onChange(addSticker(decor, choice.name))}
              onDrop={(position) => onChange(addStickerAt(decor, choice.name, position))}
            />
          ))}
        </div>
        <p id={HELP_ID} className="text-sm text-muted-foreground">
          {full ? `Đã đủ ${MAX_STICKERS} sticker. ` : `${decor.stickers.length}/${MAX_STICKERS} sticker. `}
          Kéo sticker vào thiệp hoặc bấm để thêm. Trên thiệp, kéo để đổi chỗ (hoặc chọn rồi dùng phím mũi tên), bấm dấu
          × hoặc phím Delete để gỡ.
        </p>
      </div>

      <div className="grid gap-2">
        <h3 id="dlm-tape" className="font-semibold">
          Băng keo
        </h3>
        <RadioGroup
          aria-labelledby="dlm-tape"
          value={decor.tape}
          onValueChange={(value) => onChange({ ...decor, tape: value as Tape })}
          className="grid grid-cols-2 gap-x-4 gap-y-1"
        >
          {TAPE_CHOICES.map((choice) => (
            <div key={choice.value} className="flex min-h-10 items-center gap-2">
              <RadioGroupItem id={`dlm-tape-${choice.value}`} value={choice.value} />
              <Label htmlFor={`dlm-tape-${choice.value}`} className="flex items-center gap-2 whitespace-nowrap">
                {choice.value === 'none' ? null : (
                  <span
                    aria-hidden
                    className="h-4 w-9 -rotate-3 rounded-[2px]"
                    style={{ background: tapeBackground(choice.value) }}
                  />
                )}
                {choice.label}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="min-h-11" onClick={() => onChange(defaultDecor())}>
          <WandSparkles aria-hidden />
          Trang trí mẫu
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={decor.tape === 'none' && decor.stickers.length === 0}
          onClick={() => onChange(EMPTY_DECOR)}
        >
          <Eraser aria-hidden />
          Bỏ hết trang trí
        </Button>
      </div>
    </div>
  )
}
