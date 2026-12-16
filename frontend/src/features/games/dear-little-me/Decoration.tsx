import { Eraser, WandSparkles, X } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'

import { SeaIcon } from '@/components/SeaIcon'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { motionReduced } from '@/lib/motion'

import {
  EMPTY_DECOR,
  MAX_STICKERS,
  STICKER_CHOICES,
  STICKER_SCALE,
  TAPE_CHOICES,
  addSticker,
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

const KEY_MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
}

/** Nảy nhẹ khi sticker vừa dán lên album. */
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

function PlacedSticker({
  sticker,
  layer,
  onMove,
  onRemove,
}: {
  sticker: Sticker
  layer: RefObject<HTMLDivElement | null>
  onMove: (position: { x: number; y: number }) => void
  onRemove: () => void
}) {
  const art = useRef<HTMLSpanElement>(null)
  usePop(art)
  const label = stickerLabel(sticker.name)

  function drag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const box = layer.current?.getBoundingClientRect()
    if (!box || box.width === 0 || box.height === 0) return
    onMove(within((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height))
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
    <div
      className="group pointer-events-auto absolute aspect-square max-w-24 min-w-11"
      style={{
        left: `${sticker.x * 100}%`,
        top: `${sticker.y * 100}%`,
        width: `${STICKER_SCALE * 100}%`,
        transform: `translate(-50%, -50%) rotate(${sticker.angle}deg)`,
      }}
    >
      <button
        type="button"
        aria-label={`Sticker ${label}`}
        aria-describedby={HELP_ID}
        className="size-full cursor-grab touch-none rounded-full outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/60 active:cursor-grabbing"
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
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

/** Lớp sticker phủ lên album: kéo thả bằng chuột/cảm ứng, hoặc phím mũi tên. */
export function StickerLayer({ decor, onChange }: { decor: Decor; onChange: (decor: Decor) => void }) {
  const layer = useRef<HTMLDivElement>(null)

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
    <div ref={layer} className="pointer-events-none absolute inset-0 z-20">
      {decor.stickers.map((sticker) => (
        <PlacedSticker
          key={sticker.id}
          sticker={sticker}
          layer={layer}
          onMove={(position) => update(sticker.id, (old) => ({ ...old, ...position }))}
          onRemove={() => update(sticker.id, () => null)}
        />
      ))}
    </div>
  )
}

/** Mục "Trang trí" trong phần Hoàn thiện: khay sticker, màu băng keo, trang trí mẫu và bỏ hết. */
export function DecorPanel({ decor, onChange }: { decor: Decor; onChange: (decor: Decor) => void }) {
  const full = decor.stickers.length >= MAX_STICKERS

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <h3 className="font-semibold">Thêm sticker</h3>
        <div className="flex flex-wrap gap-2">
          {STICKER_CHOICES.map((choice) => (
            <Button
              key={choice.name}
              variant="outline"
              className="size-14 p-1.5"
              aria-label={`Thêm sticker ${choice.label}`}
              title={choice.label}
              disabled={full}
              onClick={() => onChange(addSticker(decor, choice.name))}
            >
              <SeaIcon name={choice.name} className="size-full" />
            </Button>
          ))}
        </div>
        <p id={HELP_ID} className="text-sm text-muted-foreground">
          {full ? `Đã đủ ${MAX_STICKERS} sticker. ` : `${decor.stickers.length}/${MAX_STICKERS} sticker. `}
          Kéo sticker trên album để đổi chỗ, hoặc chọn sticker rồi dùng phím mũi tên. Bấm dấu × hoặc phím Delete để gỡ.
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
          className="flex flex-wrap gap-x-5 gap-y-2"
        >
          {TAPE_CHOICES.map((choice) => (
            <div key={choice.value} className="flex min-h-11 items-center gap-2">
              <RadioGroupItem id={`dlm-tape-${choice.value}`} value={choice.value} />
              <Label htmlFor={`dlm-tape-${choice.value}`} className="flex items-center gap-2">
                {choice.value === 'none' ? null : (
                  <span
                    aria-hidden
                    className="h-4 w-10 -rotate-3 rounded-[2px]"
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
