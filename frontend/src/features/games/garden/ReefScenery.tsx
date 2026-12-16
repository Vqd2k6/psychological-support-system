import type { CSSProperties, ReactNode } from 'react'

import { Bubble, Crab, Fish, Jellyfish, Seahorse, Shrimp, Snail } from './creatures'
import { ZONES } from './reef'
import { starPath, wavePath } from './shapes'

/** Màu nước và dáng sóng riêng của từng khu; mép các dải sóng khớp nhau nên ghép liền. */
const WATER = ['#c8e9eb', '#bde2e2', '#d0ecea', '#b4d8e0'] as const
const LIFTS = [
  [34, 26, 18, 22, 14],
  [-28, 20, -16, 18, -12],
  [22, -18, 24, -20, 16],
  [-32, -24, 16, -14, 10],
] as const
const BANDS = [
  ['#8fbecb', 170],
  ['#649aa9', 212],
  ['#c9ceaa', 248],
  ['#e8c893', 276],
  ['#f6e2b2', 300],
] as const

/** Một sợi rong từ đáy lên, cong theo `bend`. */
function kelp(x: number, height: number, bend: number): string {
  return `M${x} 304c${bend} ${-height * 0.3} ${-bend} ${-height * 0.65} ${bend / 2} ${-height}`
}

const DECOR: ReactNode[] = [
  // Rạn san hô: rong hai bên, san hô hồng, vài viên cát.
  <g key="coral">
    <g fill="none" strokeLinecap="round">
      <path
        d="M47 270q18-50 3-102m3 61q28-28 24-62m-24 82q-26-40-23-65M793 269q-14-46 5-94m-8 66q-23-28-21-53m24 53q25-32 26-59"
        stroke="#729e87"
        strokeWidth="10"
      />
      <path
        d="M120 287q-9-23-1-48m0 24q-20-6-26-22m25 32q18-8 24-24M702 287q8-26 3-48m-2 29q-19-9-24-21m25 11q18-8 19-22"
        stroke="#df968a"
        strokeWidth="7"
      />
      <path d="M430 292q-6-20 2-40m-1 18q-16-6-20-18m21 26q14-6 18-20" stroke="#e7a3a0" strokeWidth="6" />
    </g>
    <g fill="#f4d8a4">
      <ellipse cx="185" cy="292" rx="9" ry="5" />
      <ellipse cx="757" cy="293" rx="14" ry="6" />
      <ellipse cx="569" cy="306" rx="10" ry="4" />
    </g>
  </g>,
  // Rừng rong biển: nhiều sợi rong cao, đậm nhạt xen nhau.
  <g key="kelp" fill="none" strokeLinecap="round">
    {(
      [
        [60, 160, 26, '#5f9a76', 12],
        [150, 210, -30, '#729e87', 14],
        [250, 140, 22, '#4f8a68', 10],
        [370, 220, -26, '#6fa883', 14],
        [500, 170, 30, '#5f9a76', 12],
        [620, 200, -22, '#729e87', 13],
        [740, 150, 24, '#4f8a68', 11],
        [810, 190, -18, '#6fa883', 12],
      ] as const
    ).map(([x, height, bend, color, width]) => (
      <path key={x} d={kelp(x, height, bend)} stroke={color} strokeWidth={width} />
    ))}
  </g>,
  // Bãi cát vàng: vỏ sò, sao biển, cầu gai và vằn cát.
  <g key="sand">
    <g fill="none" stroke="#d9b679" strokeWidth="3" strokeLinecap="round">
      <path d="M60 312q40-8 80 0m160 4q50-9 100 0m180-6q40-8 80 0" />
    </g>
    <path d={starPath(120, 292, 16, 7)} fill="#ef9a62" stroke="#ef9a62" strokeWidth="5" strokeLinejoin="round" />
    <path d={starPath(690, 300, 12, 5)} fill="#f3a08f" stroke="#f3a08f" strokeWidth="4" strokeLinejoin="round" />
    <g fill="#f8e3c3" stroke="#d6a77a" strokeWidth="2">
      <path d="M300 296q14-22 28 0Z" />
      <path d="M520 304q11-18 22 0Z" />
    </g>
    <g stroke="#6f5a8a" strokeWidth="2" strokeLinecap="round">
      <path d="M420 284V270M428 286l7-10M432 293l11-4M412 286l-7-10M408 293l-11-4" />
    </g>
    <circle cx="420" cy="292" r="8" fill="#8c74a8" />
  </g>,
  // Hang đá ngầm: vòm đá, sỏi và hải quỳ nhỏ trong nước sẫm hơn.
  <g key="rocks">
    <path d="M0 0h840v330H0Z" fill="#3e6d80" opacity=".12" />
    <path d="M520 304q0-160 130-170t140 170h-56q0-108-82-112t-76 112Z" fill="#7f9aa6" />
    <path d="M560 304q4-90 72-104-40 30-46 104Z" fill="#6b8894" />
    <g fill="#91aab3">
      <ellipse cx="140" cy="300" rx="44" ry="18" />
      <ellipse cx="300" cy="306" rx="26" ry="11" />
      <ellipse cx="420" cy="298" rx="34" ry="14" />
    </g>
    <g fill="none" stroke="#ae89c9" strokeWidth="6" strokeLinecap="round">
      <path d="M130 286q-10-16-4-28m6 28q2-18 10-26m-2 26q12-12 22-14" />
      <path d="M412 286q-8-14-2-24m6 24q4-14 12-20" />
    </g>
  </g>,
]

/** Nền của một khu: nước, tia nắng lung linh, các dải đáy và đồ trang trí riêng. */
export function ZoneScene({ index }: { index: number }) {
  const lifts = LIFTS[index]!
  return (
    <svg
      viewBox="0 0 840 330"
      preserveAspectRatio="none"
      aria-hidden
      className="absolute inset-y-0 h-full dark:brightness-[.62] dark:saturate-[.8]"
      style={{ left: `${(index * 100) / ZONES.length}%`, width: `${100 / ZONES.length}%` }}
    >
      <path fill={WATER[index]} d="M0 0h840v330H0Z" />
      <path
        fill="#e2f5f1"
        d="m100 0 56 0 124 201-66 13Zm200 0h68l135 187-59 28Zm250 0h43l105 158-43 21Z"
        className="animate-[garden-shimmer_7s_ease-in-out_infinite] opacity-50"
        style={{ animationDelay: `-${index * 1.7}s` }}
      />
      {BANDS.map(([color, y], band) => (
        <path key={color} fill={color} d={wavePath(y, lifts[band]!)} />
      ))}
      {DECOR[index]}
    </svg>
  )
}

const vars = (style: Record<string, string>) => style as CSSProperties

/** Bong bóng nổi từ đáy cát: vị trí trên dải rạn (%), độ trễ và thời gian (giây). */
const BUBBLES = [
  [5, 90, 0, 6],
  [14, 86, 2.4, 7],
  [27, 92, 1.1, 5.5],
  [38, 88, 3.6, 6.5],
  [49, 91, 0.7, 7.5],
  [61, 87, 2.9, 6],
  [72, 92, 1.8, 5.8],
  [83, 88, 4.2, 6.8],
  [94, 90, 0.4, 7.2],
] as const

/**
 * Sinh vật của rạn: cá bơi ngang qua mọi khu, cua bò, tôm nhảy, sứa trôi, cá ngựa nhấp nhô, bong
 * bóng nổi lên. Kiểu gốc là tư thế đứng yên để vẫn đẹp khi giảm chuyển động.
 */
export function CreatureLayer() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      <div
        className="absolute animate-[garden-swim_48s_linear_infinite]"
        style={{ left: '30%', top: '14%', animationDelay: '-12s' }}
      >
        <Fish tone="gold" className="w-10 animate-[garden-bob_3s_ease-in-out_infinite]" />
      </div>
      <div
        className="absolute animate-[garden-swim-back_62s_linear_infinite]"
        style={{ left: '58%', top: '26%', animationDelay: '-30s' }}
      >
        <div className="flex -scale-x-100 gap-1 animate-[garden-bob_3.6s_ease-in-out_infinite]">
          <Fish tone="blue" className="w-7" />
          <Fish tone="blue" className="mt-3 w-6" />
          <Fish tone="blue" className="w-7" />
        </div>
      </div>
      <div
        className="absolute animate-[garden-swim_56s_linear_infinite]"
        style={{ left: '82%', top: '36%', animationDelay: '-44s' }}
      >
        <Fish tone="coral" className="w-9 animate-[garden-bob_2.6s_ease-in-out_infinite]" />
      </div>

      <Seahorse
        className="absolute w-8 animate-[garden-bob_4s_ease-in-out_infinite]"
        style={{ left: '19%', top: '30%' }}
      />
      <Seahorse
        className="absolute w-7 -scale-x-100 animate-[garden-bob_4.6s_ease-in-out_infinite]"
        style={{ left: '64%', top: '24%', animationDelay: '-2s' }}
      />
      <Jellyfish
        className="absolute w-9 animate-[garden-drift_6s_ease-in-out_infinite]"
        style={{ left: '33%', top: '12%' }}
      />
      <Jellyfish
        className="absolute w-7 animate-[garden-drift_7s_ease-in-out_infinite]"
        style={{ left: '91%', top: '18%', animationDelay: '-3s' }}
      />

      {(
        [
          [7, 86, '64px', 7],
          [56, 88, '-56px', 9],
          [79, 87, '48px', 8],
        ] as const
      ).map(([left, top, range, seconds]) => (
        <div
          key={left}
          className="absolute"
          style={vars({ left: `${left}%`, top: `${top}%`, '--garden-range': range })}
        >
          <Crab className="w-11" style={{ animation: `garden-scuttle ${seconds}s ease-in-out infinite` }} />
        </div>
      ))}
      <Shrimp
        className="absolute w-10 animate-[garden-hop_3.4s_ease-in-out_infinite]"
        style={{ left: '41%', top: '80%' }}
      />
      <Shrimp
        className="absolute w-8 -scale-x-100 animate-[garden-hop_4s_ease-in-out_infinite]"
        style={{ left: '71%', top: '84%', animationDelay: '-1.5s' }}
      />
      <div className="absolute" style={vars({ left: '45%', top: '90%', '--garden-range': '28px' })}>
        <Snail className="w-8 animate-[garden-scuttle_22s_ease-in-out_infinite]" />
      </div>

      {BUBBLES.map(([left, top, delay, seconds]) => (
        <Bubble
          key={left}
          className="absolute w-3 opacity-70 sm:w-4"
          style={vars({
            left: `${left}%`,
            top: `${top}%`,
            '--garden-rise': '170px',
            animation: `garden-rise ${seconds}s ease-out ${delay}s infinite`,
          })}
        />
      ))}
    </div>
  )
}
