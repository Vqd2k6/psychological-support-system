import { useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { useTrayDrag } from '@/components/useTrayDrag'
import { cn } from 'cn'

import { Bubble, Crab, Fish, Seahorse, Snail } from '../garden/creatures'
import { ReefFlower } from '../garden/ReefArt'
import { growing, type Jar as JarState } from './state'

import '../garden/garden.css'
import './miniGarden.css'

/**
 * Hũ thủy tinh của Khu vườn nhỏ: phần nền SVG giữ `aria-hidden`, riêng Hộp đồ ăn (bước `feed`) và
 * Bóng đèn (bước `light`) là nút tương tác trực tiếp bằng chạm, kéo thả hoặc bàn phím.
 */

/** Hiệu ứng nhất thời: mỗi bộ đếm tăng thì hiệu ứng chạy lại một lần. */
export type Effects = {
  /** Bong bóng đang thổi, 0..1. */
  blowing: number
  floated: number
  popped: number
  fed: number
  lit: number
}

/** Cỡ bông theo giai đoạn; giai đoạn 0 là mầm hai lá. */
const SCALE = [0, 0.45, 0.72, 1] as const

const BODY = 'M52 52h96v10q24 8 24 34v104q0 22-22 22H50q-22 0-22-22V96q0-26 24-34Z'

const at = (x: number, y: number): CSSProperties => ({ left: `${x / 2}%`, top: `${y / 2.4}%` })

const FLAKES = [
  [74, 0, '#f2b66d'],
  [88, 0.25, '#e9d18f'],
  [100, 0.1, '#f2b66d'],
  [112, 0.4, '#f6c9a0'],
  [124, 0.15, '#e9d18f'],
  [82, 0.55, '#f6c9a0'],
  [118, 0.65, '#f2b66d'],
] as const

/** Ba bọt khí kích thước khác nhau bay lên sau mỗi lần thổi đầy. */
const FLOWN_BUBBLES = [
  { id: 'small', width: 'w-[7.5%]', left: 'left-[28%]', bottom: 'bottom-[19%]', delay: '0.16s', duration: '1.45s' },
  { id: 'medium', width: 'w-[11.5%]', left: 'left-[42%]', bottom: 'bottom-[15%]', delay: '0.07s', duration: '1.65s' },
  { id: 'large', width: 'w-[15.5%]', left: 'left-[33%]', bottom: 'bottom-[17%]', delay: '0s', duration: '1.85s' },
] as const

const AMBIENT = [
  [62, '4.6s', '0s'],
  [128, '6s', '1.8s'],
  [142, '5.2s', '3.1s'],
] as const

const SPARKLES = [
  [64, 96, '0s'],
  [138, 104, '0.6s'],
  [78, 140, '1.2s'],
  [128, 150, '1.8s'],
] as const

function Sprout() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden className="size-full overflow-visible">
      <ellipse cx="20" cy="39" rx="7" ry="2.5" fill="#b98b5a" />
      <path d="M20 39V22" stroke="#6f9f6a" strokeWidth="3" strokeLinecap="round" />
      <path d="M20 27q-11-1-13-12 11 0 13 12Z" fill="#8cc084" />
      <path d="M20 22q9-4 11-14-11 2-11 14Z" fill="#a5d394" />
    </svg>
  )
}

function FoodBoxArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 56" aria-hidden className={className}>
      {/* Tia lấp lánh "Tada!" quanh hộp đồ ăn. */}
      <path d="M8 12l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z" fill="#f5cb66" />
      <circle cx="48" cy="14" r="2.6" fill="#f29b76" />
      {/* Nắp và thân hộp dinh dưỡng. */}
      <rect x="11" y="16" width="34" height="30" rx="7" fill="#f7e2b5" stroke="#99693b" strokeWidth="2.2" />
      <rect x="9" y="11" width="38" height="9" rx="4" fill="#d98766" stroke="#8c4e38" strokeWidth="2" />
      <path d="M15 26h26v13H15Z" rx="3" fill="#fff7e6" />
      <circle cx="28" cy="32.5" r="4" fill="#e59a54" />
      <circle cx="21" cy="34" r="2" fill="#9ac69b" />
      <circle cx="35" cy="34" r="2" fill="#f29b76" />
    </svg>
  )
}

/** Bạn dọn vào hũ: hiện ra nhẹ nhàng rồi sống ở đó. */
function Friend({ style, className, children }: { style: CSSProperties; className: string; children: ReactNode }) {
  return (
    <span aria-hidden className={cn('absolute animate-[garden-sprout_0.8s_ease-out_both]', className)} style={style}>
      {children}
    </span>
  )
}

export function Jar({
  jar,
  effects,
  lighting = false,
  lampHint,
  onFeed,
  onLight,
}: {
  jar: JarState
  effects: Effects
  lighting?: boolean
  lampHint?: string | null
  onFeed?: () => void
  onLight?: () => void
}) {
  const { species, stage } = jar
  const bloomed = species !== null && stage === 3
  const isGrowing = growing(jar)
  const jarDropRef = useRef<HTMLDivElement>(null)
  const [dropHover, setDropHover] = useState(false)

  function isInsideJar(clientX: number, clientY: number): boolean {
    const rect = jarDropRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return false
    return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom
  }

  const foodDrag = useTrayDrag({
    size: () => 56,
    onMove(clientX, clientY) {
      setDropHover(isInsideJar(clientX, clientY))
    },
    onDrop(clientX, clientY) {
      const hit = isInsideJar(clientX, clientY)
      setDropHover(false)
      if (hit) onFeed?.()
    },
    onClick() {
      onFeed?.()
    },
  })

  return (
    <div className="@container relative mx-auto aspect-[5/6] w-full max-w-xs select-none sm:max-w-sm">
      {/* Vùng đích kéo thả đồ ăn phủ lên miệng và thân hũ. */}
      <div
        ref={jarDropRef}
        data-testid="jar-drop-zone"
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-[16%_14%_8%] rounded-[2rem] border-2 border-dashed transition-opacity duration-200',
          foodDrag.dragging
            ? dropHover
              ? 'border-primary bg-primary/10 opacity-100'
              : 'border-primary/50 bg-primary/5 opacity-80'
            : 'border-transparent opacity-0',
        )}
      />

      {/* Lớp sau: kệ, kính mờ, nước, cát. */}
      <svg aria-hidden viewBox="0 0 200 240" className="pointer-events-none absolute inset-0 size-full">
        <defs>
          <linearGradient id="mini-garden-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d3f0f1" />
            <stop offset="1" stopColor="#8fc6d0" />
          </linearGradient>
        </defs>
        <ellipse cx="100" cy="224" rx="80" ry="6" fill="#2f5d63" opacity=".18" />
        <rect x="8" y="222" width="184" height="12" rx="4" fill="#c99859" stroke="#885e39" strokeWidth="2" />
        <path d="M14 227h172" stroke="#ecc182" strokeWidth="2" strokeLinecap="round" />
        <path d={BODY} fill="#eef8f7" fillOpacity=".6" />
        <path d="M32 100q0-22 22-28h92q22 6 22 28v100q0 18-18 18H50q-18 0-18-18Z" fill="url(#mini-garden-water)" />
        <path
          d="M36 86q11-5 22 0t22 0 22 0 22 0 22 0 18 0"
          fill="none"
          stroke="#fff"
          strokeOpacity=".55"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <g fill="#fff" className="animate-[garden-shimmer_6s_ease-in-out_infinite] opacity-50">
          <path d="M72 80 56 196h14l16-116Z" fillOpacity=".35" />
          <path d="M122 80l-8 116h11l10-116Z" fillOpacity=".3" />
        </g>
        {stage >= 2 && species ? (
          <path d="M46 204q-7-30 4-58" fill="none" stroke="#729e87" strokeWidth="5" strokeLinecap="round" />
        ) : null}
        {bloomed ? (
          <path d="M156 204q8-24 0-46" fill="none" stroke="#729e87" strokeWidth="5" strokeLinecap="round" />
        ) : null}
        <path d="M32 192q34-12 68-4t68-4v16q0 18-18 18H50q-18 0-18-18Z" fill="#e8c893" />
        <g fill="#f4d8a4">
          <ellipse cx="58" cy="208" rx="6" ry="2.6" />
          <ellipse cx="142" cy="209" rx="8" ry="3.2" />
        </g>
        <g fill="#9aa9a0">
          <ellipse cx="84" cy="211" rx="4" ry="2.4" />
          <ellipse cx="124" cy="213" rx="3" ry="2" />
        </g>
      </svg>

      {/* Bong bóng nhỏ luôn nổi lên từ cát. */}
      {species
        ? AMBIENT.map(([x, duration, delay]) => (
            <span
              key={x}
              aria-hidden
              className="pointer-events-none absolute w-[4%] opacity-0 [--garden-rise:52cqw] animate-[garden-rise_5s_ease-in_infinite]"
              style={{ ...at(x, 196), animationDuration: duration, animationDelay: delay }}
            >
              <Bubble className="w-full" />
            </span>
          ))
        : null}

      {/* Bông hoa của hũ. */}
      {species && stage === 0 ? (
        <span
          key={species}
          aria-hidden
          className="pointer-events-none absolute bottom-[13%] left-1/2 aspect-square h-[14%] -translate-x-1/2 animate-[garden-sprout_0.9s_ease-out_0.9s_both]"
        >
          <Sprout />
        </span>
      ) : null}
      {species && stage > 0 ? (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-[13%] left-1/2 aspect-[96/92] h-[46%] origin-bottom -translate-x-1/2 transition-[scale] duration-700 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
          style={{ scale: String(SCALE[stage]) }}
        >
          <ReefFlower
            type={species}
            className="h-full w-auto origin-[50%_86%] animate-sway motion-reduce:animate-none"
          />
        </span>
      ) : null}

      {/* Hạt giống rơi xuống cát khi vừa gieo. */}
      {species && stage === 0 ? (
        <span
          key={`seed-${species}`}
          aria-hidden
          className="pointer-events-none absolute size-[3.5%] -translate-x-1/2 rounded-full bg-[#9b6b3f] opacity-0 [--garden-fall:68cqw] animate-[garden-fall_0.9s_ease-in_both]"
          style={at(100, 54)}
        />
      ) : null}

      {/* Những người bạn dọn tới theo giai đoạn. */}
      {species && stage >= 1 ? (
        <Friend style={at(36, 196)} className="pointer-events-none w-[13%]">
          <Snail className="w-full [--garden-range:8cqw] animate-[garden-scuttle_9s_ease-in-out_infinite]" />
        </Friend>
      ) : null}
      {species && stage >= 2 ? (
        <Friend style={at(118, 196)} className="pointer-events-none w-[17%]">
          <Crab className="w-full [--garden-range:-14cqw] animate-[garden-scuttle_5s_ease-in-out_infinite]" />
        </Friend>
      ) : null}
      {bloomed ? (
        <>
          <Friend style={at(146, 104)} className="pointer-events-none w-[10%]">
            <Seahorse className="w-full animate-[garden-bob_3.4s_ease-in-out_infinite]" />
          </Friend>
          <Friend style={at(42, 96)} className="pointer-events-none w-[14%]">
            <span className="block [--garden-range:30cqw] animate-[garden-pace_10s_ease-in-out_infinite]">
              <Fish tone="gold" className="w-full animate-[garden-bob_2.8s_ease-in-out_infinite]" />
            </span>
          </Friend>
          {SPARKLES.map(([x, y, delay]) => (
            <svg
              key={x}
              aria-hidden
              viewBox="0 0 10 10"
              className="pointer-events-none absolute w-[5%] overflow-visible opacity-0 drop-shadow-[0_0_3px_#fff6d8] animate-[garden-sparkle_2.4s_ease-in-out_infinite]"
              style={{ ...at(x, y), animationDelay: delay }}
            >
              <path d="M5 0 6.2 3.8 10 5 6.2 6.2 5 10 3.8 6.2 0 5 3.8 3.8Z" fill="#fff6d8" />
            </svg>
          ))}
        </>
      ) : null}

      {/* Bong bóng đang thổi, bay lên 3 bọt khí khác cỡ khi đầy, vỡ khi thả sớm. */}
      {effects.blowing > 0 ? (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-[17%] left-[34%] w-[15%] origin-bottom"
          style={{ scale: String(0.2 + 0.8 * effects.blowing) }}
        >
          <Bubble className="w-full" />
        </span>
      ) : null}
      {effects.floated > 0
        ? FLOWN_BUBBLES.map((bubble) => (
            <span
              key={`float-${effects.floated}-${bubble.id}`}
              data-testid="floated-bubble"
              aria-hidden
              className={cn(
                'pointer-events-none absolute opacity-0 [--garden-rise:56cqw] animate-[garden-rise_1.6s_ease-in_both]',
                bubble.bottom,
                bubble.left,
                bubble.width,
              )}
              style={{ animationDelay: bubble.delay, animationDuration: bubble.duration }}
            >
              <Bubble className="w-full" />
            </span>
          ))
        : null}
      {effects.popped > 0 ? (
        <span
          key={`pop-${effects.popped}`}
          aria-hidden
          className="pointer-events-none absolute bottom-[17%] left-[34%] w-[10%] opacity-0 animate-[garden-pop_0.4s_ease-out_both]"
        >
          <Bubble className="w-full" />
        </span>
      ) : null}

      {/* Vụn dinh dưỡng rơi xuống. */}
      {effects.fed > 0
        ? FLAKES.map(([x, delay, color]) => (
            <span
              key={`flake-${effects.fed}-${x}`}
              data-testid="fed-flake"
              aria-hidden
              className="pointer-events-none absolute size-[2.5%] rounded-[1px] opacity-0 [--garden-fall:62cqw] animate-[garden-fall_1.6s_ease-in_both]"
              style={{ ...at(x, 60), backgroundColor: color, animationDelay: `${delay}s` }}
            />
          ))
        : null}

      {/* Lớp trước: viền kính, vệt sáng, miệng hũ, bóng đèn. */}
      <svg aria-hidden viewBox="0 0 200 240" className="pointer-events-none absolute inset-0 size-full">
        <path d={BODY} fill="none" stroke="#7caaa5" strokeWidth="3" />
        <path d="M40 112v74" stroke="#fff" strokeOpacity=".7" strokeWidth="4" strokeLinecap="round" />
        <path d="M45 96q3-7 9-10" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" />
        <rect x="44" y="44" width="112" height="12" rx="6" fill="#dcefee" stroke="#7caaa5" strokeWidth="2.5" />
        <path d="M54 50h92" stroke="#fff" strokeOpacity=".8" strokeWidth="2" strokeLinecap="round" />
        <path d="M164 0v14" stroke="#7a6a55" strokeWidth="1.5" />
        <path d="M152 26q12-17 24 0Z" fill="#2f5d63" />
        <circle cx="164" cy="27" r="4.5" fill={lighting ? '#ffd977' : '#efe6cf'} />
        {lighting ? (
          <>
            <circle cx="164" cy="30" r="15" fill="#ffd977" fillOpacity=".45" />
            <circle cx="164" cy="30" r="24" fill="#ffe89c" fillOpacity=".2" />
          </>
        ) : null}
      </svg>

      {/* Ánh sáng ấm bao phủ hũ khi đang bật đèn, rồi tự tắt khi xong bước đèn. */}
      <span
        aria-hidden
        data-testid="jar-warm-glow"
        data-lit={lighting ? 'true' : 'false'}
        className={cn(
          'pointer-events-none absolute inset-[2%_0_8%] bg-[radial-gradient(closest-side,rgb(255_214_120/0.62),rgb(255_214_120/0.24)_55%,transparent)] transition-opacity duration-300',
          lighting ? 'opacity-100' : 'opacity-0',
        )}
      />

      {/* Hộp đồ ăn Tada! ở góc trên trái khi tới bước cho ăn: click tự rắc hoặc kéo thả vào hũ. */}
      {isGrowing && jar.step === 'feed' && onFeed ? (
        <div className="absolute top-[2%] left-[2%] z-10 flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Hộp đồ ăn dinh dưỡng: chạm hoặc kéo vào hũ để rắc"
            className={cn(
              'mini-food-tada touch-none cursor-grab rounded-2xl border border-[#c99859] bg-[#fff8e7] p-1 shadow-paper transition-transform outline-none hover:scale-105 active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-ring',
              foodDrag.dragging && 'opacity-40',
            )}
            {...foodDrag.handlers}
          >
            <FoodBoxArt className="size-12 sm:size-13" />
          </button>
          <span className="mini-hint-bob pointer-events-none rounded-xl border border-[#c99859]/60 bg-[#fff8e7] px-2.5 py-1 text-xs font-semibold text-[#5a3a20] shadow-sm">
            {dropHover ? 'Thả để rắc vào hũ!' : 'Cho mầm ăn nhé! Kéo hoặc chạm'}
          </span>
        </div>
      ) : null}

      {/* Bóng đèn tương tác trực tiếp + lời nhắc định kỳ ở góc trên phải khi tới bước bật đèn. */}
      {isGrowing && jar.step === 'light' && !lighting ? (
        <>
          {lampHint ? (
            <div
              role="note"
              style={{ right: '25%', top: '4%' }}
              className="mini-hint-bob pointer-events-none absolute z-10 max-w-[11rem] rounded-xl border border-[#d6b262] bg-[#fff8e7] px-2.5 py-1.5 text-left text-xs font-semibold leading-snug text-[#5a3a20] shadow-sm"
            >
              {lampHint}
            </div>
          ) : null}
          {onLight ? (
            <button
              type="button"
              onClick={onLight}
              aria-label="Bật đèn trên hũ cho cây mau lớn"
              title="Bật đèn ấm"
              style={{ left: '82%', top: '11%', transform: 'translate(-50%, -50%)' }}
              className="absolute z-10 size-12 cursor-pointer rounded-full border-2 border-dashed border-[#eab308]/80 bg-[#fde047]/15 transition-colors hover:bg-[#fde047]/35 focus-visible:outline-2 focus-visible:outline-primary"
            />
          ) : null}
        </>
      ) : null}

      {foodDrag.ghost(<FoodBoxArt className="size-14 drop-shadow-md" />)}
    </div>
  )
}
