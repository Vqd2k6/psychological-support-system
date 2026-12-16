import { cn } from 'cn'
import { useId, useRef, useState } from 'react'

import type { Fortune, Worry } from './fortune'

export type ThayMeoStage = 'intro' | 'form' | 'shake' | 'revealing' | 'result'

export type ThayMeoProps = {
  stage?: ThayMeoStage
  shake?: number
  mood?: string | null
  worry?: Worry | null
  seal?: Fortune['seal']
  fortuneNumber?: string
  petTick?: number
  className?: string
  onShakeCup?: () => void
  onPetCat?: () => void
}

const SHAKE_WORDS = ['', 'Lạch cạch!', 'Xào xạc!', 'Cộp! Rớt rồi!'] as const

function Lantern({ x, delay }: { x: number; delay: string }) {
  return (
    <g transform={`translate(${x} 124)`}>
      <g className="origin-top [transform-box:fill-box] motion-safe:animate-sway" style={{ animationDelay: delay }}>
        <circle cx="0" cy="33" r="34" fill="#f7c88a" fillOpacity="0.22" className="motion-reduce:hidden" />
        <path d="M0 0v15m0 35v15" stroke="#85584e" strokeWidth="2" />
        <path fill="#d78372" d="M-9 15q-18 6-14 21 4 12 23 13 19-1 23-13 4-15-14-21Z" />
        <path d="M-6 16q-12 15 0 31m12-31q12 15 0 31" stroke="#f4b4a0" strokeWidth="2" fill="none" />
        <path d="M-9 16h18m-18 33h18" stroke="#a05b52" strokeWidth="3" />
      </g>
    </g>
  )
}

function AmbientScenery({ celebrating }: { celebrating: boolean }) {
  return (
    <>
      <path fill="#dcece8" d="M0 0h700v350H0z" />
      {/* Mây giấy trôi nhẹ phía sau dãy núi. */}
      <g fill="#f5faf8" fillOpacity="0.72" className="motion-safe:animate-float">
        <path d="M56 76q12-16 32-11 10-14 31-8 18 2 21 19Z" />
        <path d="M540 62q10-14 26-9 11-12 29-7 16 2 18 16Z" />
      </g>
      <path fill="#c5dede" d="M0 148q107-82 222-10t244-1q123-69 234 9v204H0Z" />
      <path fill="#8eb9b6" d="M0 212q94-54 197-5t254-11q127-42 249 11v143H0Z" />
      <path fill="#e9cf9e" d="M0 274q169-50 349-17t351 6v87H0Z" />
      <path fill="#f6eedb" d="M0 305q117-28 265-7t435-7v59H0Z" />

      {/* Mái chùa pastel & hai cột gỗ. */}
      <g>
        <path fill="#b77567" d="M109 107h19v148h-19zm463 0h19v148h-19z" />
        <path fill="#d2917d" d="M118 126h461v10H118z" />
        <path fill="#1f5e7b" d="M87 72q25 16 74 6l189-39 189 39q49 10 74-6-12 30-64 37H151Q99 102 87 72Z" />
        <path fill="#6299a4" d="M104 84q25 8 58 2l188-39 188 39q33 6 58-2-18 14-48 16H152q-30-2-48-16Z" />
        <path fill="#fff0cf" d="M329 85q21-11 42 0v27h-42Z" />
        <path d="M339 101q11-13 22 0" stroke="#c0836f" fill="none" strokeWidth="2" />
      </g>

      <Lantern x={154} delay="0s" />
      <Lantern x={546} delay="-1.8s" />

      {/* Đốm sáng / đom đóm biển bay lững lờ hai bên sân chùa. */}
      <g fill="#fff6d9">
        <circle cx="64" cy="176" r="6.5" className="motion-safe:animate-float" />
        <circle cx="84" cy="154" r="3.8" className="motion-safe:animate-float" style={{ animationDelay: '1.1s' }} />
        <circle cx="624" cy="208" r="6" className="motion-safe:animate-float" style={{ animationDelay: '0.6s' }} />
        <circle cx="642" cy="178" r="3.8" className="motion-safe:animate-float" style={{ animationDelay: '2.1s' }} />
        <circle cx="230" cy="168" r="3" className="motion-safe:animate-twinkle" />
        <circle cx="476" cy="158" r="3.2" className="motion-safe:animate-twinkle" style={{ animationDelay: '0.8s' }} />
      </g>

      {celebrating ? (
        <g key="festival-sparkles" className="motion-reduce:hidden">
          {[
            [210, 128, '#e89d58', '0s'],
            [495, 118, '#a23b5b', '0.1s'],
            [180, 198, '#f5cb66', '0.15s'],
            [522, 192, '#6299a4', '0.2s'],
          ].map(([cx, cy, fill, delay]) => (
            <path
              key={`${cx}-${cy}`}
              d={`M${cx} ${Number(cy) - 8}l3 6 6 3-6 3-3 6-3-6-6-3 6-3Z`}
              fill={String(fill)}
              className="origin-center [transform-box:fill-box] animate-sparkle-pop"
              style={{ animationDelay: String(delay) }}
            />
          ))}
        </g>
      ) : null}
    </>
  )
}

function CatCharacter({
  stage,
  worry,
  mood,
  shake,
  seal,
  petTick,
}: {
  stage: ThayMeoStage
  worry?: Worry | null
  mood?: string | null
  shake: number
  seal?: Fortune['seal']
  petTick: number
}) {
  const isShaking = stage === 'shake' || stage === 'revealing'
  const isBigCelebration = stage === 'revealing' || (stage === 'result' && seal === 'ĐẠI CÁT')
  const showTea = mood === 'Hơi mệt' || mood === 'Lười vô đối' || worry === 'FOOD'
  const blushRadius = worry === 'CRUSH' || petTick > 0 ? 9 : 7

  const shiftX = isShaking ? -92 : stage === 'form' || stage === 'result' ? -58 : 0

  return (
    <g
      transform={`translate(${shiftX} 0)`}
      className="transition-transform duration-500 ease-out motion-reduce:transition-none"
    >
      <g className="origin-bottom [transform-box:fill-box] motion-safe:animate-cat-breathe">
        {/* Đuôi vẫy nhẹ ở gốc. */}
        <path
          fill="#e7aa67"
          d="M408 238q52-9 49-35-2-11-13-8-7 1-7 9 0 11-27 15Z"
          className="origin-left [transform-box:fill-box] motion-safe:animate-tail-sway"
        />

        {/* Thân & bụng kem ấm. */}
        <path fill="#efba79" d="M310 212q-29 14-32 43 6 21 72 21t72-21q-3-29-32-43Z" />
        <path fill="#ffe5ac" d="M321 224q29-11 58 0l7 34q-36 14-72 0Z" />

        {/* Bàn tay vẫy chiêu tài ở màn chào & ăn mừng Đại Cát. */}
        {stage === 'intro' || isBigCelebration ? (
          <path
            d="M412 225q22-14 26-34 3-9-6-12-8-2-11 7-4 14-18 23Z"
            fill="#f3c183"
            stroke="#d49356"
            strokeWidth="2"
            className="origin-bottom-left [transform-box:fill-box] motion-safe:animate-paw-wave"
          />
        ) : null}

        {/* Đầu & tai Thầy Mèo. */}
        <path
          fill="#f3c183"
          d="M289 168l-8-41q-1-12 10-8l37 22q22-6 44 0l37-22q11-4 10 8l-8 41q13 13 11 29-3 36-72 36t-72-36q-2-16 11-29Z"
        />
        <path fill="#e7978d" d="m292 129 27 17-23 11Zm116 0-27 17 23 11Z" />

        {/* Mũ thầy chùa. */}
        <path fill="#3c7889" d="M319 147q-6-23 10-34 21-13 42 0 16 11 10 34Z" />
        <path fill="#6da4a7" d="M311 149q39-15 78 0l-4 9q-35-10-70 0Z" />
        <circle cx="350" cy="126" r="6" fill="#f6d185" />

        {/* Đệm má & má hồng. */}
        <g fill="#ffe6b8">
          <ellipse cx="335" cy="203" rx="18" ry="12" />
          <ellipse cx="365" cy="203" rx="18" ry="12" />
        </g>
        <ellipse cx="311" cy="197" rx={blushRadius} ry="4.5" fill="#ed9e8c" />
        <ellipse cx="389" cy="197" rx={blushRadius} ry="4.5" fill="#ed9e8c" />

        {/* Mắt biến đổi theo trạng thái. */}
        <g className="origin-center [transform-box:fill-box] motion-safe:animate-cat-blink">
          {isBigCelebration ? (
            <g fill="none" stroke="#604c43" strokeWidth="3.2" strokeLinecap="round">
              <path d="M314 185q9-10 18 0m36 0q9-10 18 0" />
            </g>
          ) : stage === 'shake' && shake > 0 ? (
            <g>
              <circle cx="323" cy="182" r="5" fill="#253d44" />
              <circle cx="377" cy="182" r="5" fill="#253d44" />
              <circle cx="321" cy="180" r="1.8" fill="#fff" />
              <circle cx="375" cy="180" r="1.8" fill="#fff" />
            </g>
          ) : (
            <g fill="none" stroke="#604c43" strokeWidth="3" strokeLinecap="round">
              <path d="M315 182q8 8 16 0m38 0q8 8 16 0" />
            </g>
          )}
        </g>

        {/* Kính tròn khi người chơi đang lo Deadline. */}
        {worry === 'DEADLINE' ? (
          <g fill="#ffffff" fillOpacity="0.28" stroke="#7d5133" strokeWidth="2.4">
            <circle cx="323" cy="182" r="13" />
            <circle cx="377" cy="182" r="13" />
            <path d="M336 182q14-4 28 0" fill="none" />
          </g>
        ) : null}

        {/* Miệng & râu. */}
        <g fill="none" stroke="#604c43" strokeWidth="3" strokeLinecap="round">
          <path d="M340 206q6 6 10 0 4 6 10 0m-64-12 13 3m-11 3 11 1m82-4 13-3m-13 7 11-1" />
        </g>
        <path d="m345 198 10 0-5 5Z" fill="#af695f" />

        {/* Hai tay phía trước khi đang lắc hoặc kết thúc. */}
        {isShaking ? (
          <path
            d={shake >= 3 ? 'M324 251q2-14 17-18m35 18q-2-14-17-18' : 'M327 250q5-5 18-11m28 11q-5-5-18-11'}
            fill="none"
            stroke="#c98c57"
            strokeWidth="9"
            strokeLinecap="round"
          />
        ) : null}
      </g>

      {/* Phụ kiện theo Tâm trạng / Nỗi lo. */}
      {worry === 'CRUSH' ? (
        <g className="motion-safe:animate-float">
          <path d="M350 96c-4-7-14-5-14 2 0 6 14 14 14 14s14-8 14-14c0-7-10-9-14-2Z" fill="#e88394" />
        </g>
      ) : null}

      {worry === 'WALLET' ? (
        <g transform="translate(274 252)" className="motion-safe:animate-float">
          <circle r="14" fill="#f5cb66" stroke="#b57d2b" strokeWidth="2.5" />
          <rect x="-4.5" y="-4.5" width="9" height="9" rx="1" fill="#fff0cf" stroke="#b57d2b" strokeWidth="1.5" />
        </g>
      ) : null}

      {showTea ? (
        <g transform="translate(268 258)">
          <ellipse cx="0" cy="11" rx="18" ry="5" fill="#d9c6a3" />
          <path d="M-12 0h24l-3 10q-9 4-18 0Z" fill="#7aa68b" stroke="#4d735d" strokeWidth="2" />
          <ellipse cx="0" cy="0" rx="12" ry="3.5" fill="#d9ecd8" />
          <g fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2" strokeLinecap="round">
            <path d="M-4 -6q-3-6 1-11" className="motion-safe:animate-steam-rise" />
            <path d="M4 -6q3-6 -1-11" className="motion-safe:animate-steam-rise" style={{ animationDelay: '0.9s' }} />
          </g>
        </g>
      ) : null}

      {/* Tim bay khi người chơi chạm cưng Thầy Mèo. */}
      {petTick > 0 ? (
        <g key={`pet-${petTick}`} className="motion-reduce:hidden">
          <path
            d="M396 142c-3-5-10-4-10 2 0 5 10 10 10 10s10-5 10-10c0-6-7-7-10-2Z"
            fill="#e88394"
            className="animate-comic-pop"
          />
          <path
            d="M312 134c-2-4-8-3-8 1.5 0 4 8 8 8 8s8-4 8-8c0-4.5-6-5.5-8-1.5Z"
            fill="#f4b5a7"
            className="animate-comic-pop"
            style={{ animationDelay: '0.12s' }}
          />
        </g>
      ) : null}
    </g>
  )
}

function FortuneCupAndSticks({
  stage,
  shake,
  cupHovered,
  glowId,
  fortuneNumber,
}: {
  stage: ThayMeoStage
  shake: number
  cupHovered: boolean
  glowId: string
  fortuneNumber?: string
}) {
  const isShakingStage = stage === 'shake' || stage === 'revealing'
  const isFormOrResult = stage === 'form' || stage === 'result'
  const transform = isShakingStage
    ? 'translate(-81 -112) scale(1.5)'
    : isFormOrResult
      ? 'translate(84 -16) scale(1.06)'
      : undefined
  const rattleClass = shake >= 2 ? 'animate-rattle-strong' : shake === 1 ? 'animate-rattle' : undefined

  return (
    <g transform={transform} className="transition-transform duration-500 ease-out motion-reduce:transition-none">
      {/* Vòng hào quang khi hover vào ống xăm ở bước Lắc. */}
      {stage === 'shake' && cupHovered ? (
        <ellipse
          cx="350.5"
          cy="246"
          rx="48"
          ry="44"
          fill="#f5cb66"
          fillOpacity="0.22"
          stroke="#e2a455"
          strokeWidth="2"
          strokeDasharray="6 4"
        />
      ) : null}

      {/* Vòng sóng rung tỏa ra mỗi nhịp lắc. */}
      {shake > 0 && stage === 'shake' ? (
        <ellipse
          key={`ring-${shake}`}
          cx="350.5"
          cy="238"
          rx="42"
          ry="28"
          fill="none"
          stroke="#e2a455"
          strokeWidth="3"
          className="origin-center [transform-box:fill-box] animate-ring-pulse motion-reduce:hidden"
        />
      ) : null}

      {/* Que xăm vàng bật vọt lên phát sáng ở pha Cao trào (revealing) hoặc vừa xong. */}
      {stage === 'revealing' ? (
        <g key="emerged-stick">
          <circle cx="352" cy="164" r="36" fill={`url(#${glowId})`} className="motion-reduce:hidden" />
          <g className="origin-bottom [transform-box:fill-box] motion-safe:animate-stick-emerge">
            <rect x="344" y="128" width="14" height="86" rx="6" fill="#f7d983" stroke="#a66f47" strokeWidth="2.5" />
            <path d="M347 140h8m-8 7h8" stroke="#a23b5b" strokeWidth="2.4" />
            {fortuneNumber ? (
              <text x="351" y="174" textAnchor="middle" fontSize="10" fontWeight="800" fill="#6e3532">
                {fortuneNumber}
              </text>
            ) : null}
          </g>
        </g>
      ) : null}

      {/* Đổi `key` mỗi lần lắc để ống xăm & từng que xăm bên trong nhảy lóc cóc lệch pha. */}
      <g
        key={shake}
        className={cn(
          'origin-bottom [transform-box:fill-box]',
          rattleClass && `${rattleClass} motion-reduce:animate-none`,
        )}
      >
        <path
          d="m331 235-7-31"
          stroke="#b9834e"
          strokeWidth="6"
          strokeLinecap="round"
          className={cn('origin-bottom [transform-box:fill-box]', shake > 0 && 'motion-safe:animate-stick-hop-a')}
        />
        <path
          d="m346 234-2-37"
          stroke="#c9955d"
          strokeWidth="6"
          strokeLinecap="round"
          className={cn('origin-bottom [transform-box:fill-box]', shake > 0 && 'motion-safe:animate-stick-hop-b')}
        />
        <path
          d="m357 233 6-33"
          stroke="#b9834e"
          strokeWidth="6"
          strokeLinecap="round"
          className={cn('origin-bottom [transform-box:fill-box]', shake > 0 && 'motion-safe:animate-stick-hop-a')}
          style={{ animationDelay: '45ms' }}
        />
        <path
          d="m366 238 11-29"
          stroke="#cca068"
          strokeWidth="6"
          strokeLinecap="round"
          className={cn('origin-bottom [transform-box:fill-box]', shake > 0 && 'motion-safe:animate-stick-hop-b')}
          style={{ animationDelay: '75ms' }}
        />

        {/* Thân ống xăm tre. */}
        <path d="M319 230h63l-8 48q-24 10-47 0Z" fill="#c99859" stroke="#885e39" strokeWidth="2" />
        <ellipse cx="350.5" cy="230" rx="31.5" ry="7" fill="#93623c" />
        <path d="m334 237 5 42m23-43-4 43" stroke="#ecc182" strokeWidth="2" />
        <path d="M323 245q28 10 55 0m-53 20q24 9 51 0" stroke="#f6d28d" fill="none" strokeWidth="4" />
      </g>
    </g>
  )
}

/**
 * Sân khấu Thầy Mèo ngồi trước mái chùa màu biển (FR-GAME-03).
 * Hiện diện xuyên suốt từ chào mừng, chọn tâm trạng/nỗi lo, lắc ống xăm (kéo/chạm trực tiếp),
 * cao trào bật que phát sáng tới lúc mở thẻ kết quả.
 */
export function ThayMeo({
  stage,
  shake,
  mood,
  worry,
  seal,
  fortuneNumber,
  petTick = 0,
  className,
  onShakeCup,
  onPetCat,
}: ThayMeoProps) {
  const glowId = useId()
  const [cupHovered, setCupHovered] = useState(false)
  const dragRef = useRef<{ x: number; y: number; didDrag: boolean; lastShakeAt: number } | null>(null)

  const resolvedStage: ThayMeoStage = stage ?? (shake !== undefined ? 'shake' : 'intro')
  const count = shake ?? 0
  const celebrating = resolvedStage === 'revealing' || (resolvedStage === 'result' && seal === 'ĐẠI CÁT')
  const comicWord = resolvedStage === 'revealing' ? SHAKE_WORDS[3] : (SHAKE_WORDS[Math.min(count, 2)] ?? '')

  function handleCupPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    dragRef.current = { x: event.clientX, y: event.clientY, didDrag: false, lastShakeAt: 0 }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function handleCupPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const state = dragRef.current
    if (!state || !onShakeCup) return
    const distance = Math.hypot(event.clientX - state.x, event.clientY - state.y)
    const now = Date.now()
    if (distance >= 24 && now - state.lastShakeAt >= 260) {
      state.didDrag = true
      state.lastShakeAt = now
      state.x = event.clientX
      state.y = event.clientY
      onShakeCup()
    }
  }

  function handleCupClick() {
    if (!onShakeCup) return
    if (dragRef.current?.didDrag) {
      dragRef.current.didDrag = false
      return
    }
    onShakeCup()
  }

  return (
    <div
      data-testid="thay-meo-stage"
      data-stage={resolvedStage}
      data-worry={worry ?? ''}
      data-mood={mood ?? ''}
      className={cn('relative w-full', className)}
    >
      <svg viewBox="0 0 700 350" aria-hidden className="w-full rounded-paper shadow-paper dark:brightness-[.86]">
        <defs>
          <radialGradient id={glowId}>
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
          </radialGradient>
        </defs>

        <AmbientScenery celebrating={celebrating} />
        <ellipse cx="350" cy="283" rx="134" ry="22" fill="#d48d7b" />

        <CatCharacter stage={resolvedStage} worry={worry} mood={mood} shake={count} seal={seal} petTick={petTick} />

        <FortuneCupAndSticks
          stage={resolvedStage}
          shake={count}
          cupHovered={cupHovered}
          glowId={glowId}
          fortuneNumber={fortuneNumber}
        />

        {/* Bụi sao vàng & chữ tượng thanh bật ra khi lắc hoặc vừa bật que. */}
        {count > 0 && (resolvedStage === 'shake' || resolvedStage === 'revealing') ? (
          <g key={`burst-${count}-${resolvedStage}`}>
            <g fill="#e2a455" className="motion-safe:animate-comic-pop">
              <path d="M388 158l4 8 8 4-8 4-4 8-4-8-8-4 8-4Z" />
              <path d="M524 140l4 9 9 4-9 4-4 9-4-9-9-4 9-4Z" />
              <circle cx="514" cy="194" r="4" />
              <circle cx="406" cy="126" r="3" />
            </g>
            {comicWord ? (
              <text
                x="530"
                y="118"
                textAnchor="middle"
                fontSize="20"
                fontWeight="800"
                fill="#a23b5b"
                stroke="#fff8e7"
                strokeWidth="4"
                paintOrder="stroke"
                className="origin-center [transform-box:fill-box] motion-safe:animate-comic-pop motion-reduce:hidden"
              >
                {comicWord}
              </text>
            ) : null}
          </g>
        ) : null}
      </svg>

      {/* Vùng chạm / vuốt trực tiếp Thầy Mèo & Ống xăm (hỗ trợ bàn phím và screen reader). */}
      {onPetCat ? (
        <button
          type="button"
          onClick={onPetCat}
          aria-label="Vuốt đầu Thầy Mèo"
          title="Chạm cưng Thầy Mèo"
          className={cn(
            'absolute top-[28%] bottom-[21%] cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-primary',
            resolvedStage === 'shake' || resolvedStage === 'revealing'
              ? 'left-[26%] w-[22%]'
              : resolvedStage === 'form' || resolvedStage === 'result'
                ? 'left-[31%] w-[22%]'
                : 'left-[39%] w-[22%]',
          )}
        />
      ) : null}

      {resolvedStage === 'shake' && onShakeCup ? (
        <button
          type="button"
          onClick={handleCupClick}
          onPointerDown={handleCupPointerDown}
          onPointerMove={handleCupPointerMove}
          onPointerEnter={() => setCupHovered(true)}
          onPointerLeave={() => setCupHovered(false)}
          aria-label="Chạm hoặc kéo ống xăm để lắc"
          title="Chạm hoặc kéo qua lại để lắc ống xăm!"
          className="absolute top-[50%] left-[55%] h-[39%] w-[18%] touch-none cursor-grab rounded-3xl active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-primary"
        />
      ) : null}
    </div>
  )
}
