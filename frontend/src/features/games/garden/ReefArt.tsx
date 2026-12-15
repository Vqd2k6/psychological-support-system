import type { CSSProperties, ReactNode } from 'react'

import { cn } from 'cn'

import type { FlowerType } from './flowers'

/** Sao biển năm cánh, bo tròn đầu cánh bằng nét viền cùng màu. */
function starPath(cx: number, cy: number, outer: number, inner: number): string {
  const points = Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 === 0 ? outer : inner
    const angle = -Math.PI / 2 + (index * Math.PI) / 5
    return `${(cx + radius * Math.cos(angle)).toFixed(1)} ${(cy + radius * Math.sin(angle)).toFixed(1)}`
  })
  return `M${points.join('L')}Z`
}

/**
 * Hình từng loài trong khu vườn dưới biển, khung 96×92 (vẽ theo prototype Seahorses).
 * Mã loài trong API giữ nguyên; chỉ hình và tên hiển thị đổi theo chủ đề biển.
 */
const ART: Record<FlowerType, ReactNode> = {
  // Hoa cát vàng
  DAISY: (
    <>
      <path
        d="M47 77V48m0 19q-10-11-22-4 9 12 22 7m1-6q12-13 22-9-6 13-22 13"
        fill="#81a385"
        stroke="#678a6d"
        strokeWidth="3"
      />
      <path
        d="M47 20q10-13 16 3 18-4 15 13 15 10-2 18 0 16-17 12-11 12-22-1-17 3-16-14-15-9 0-18 0-15 17-11 4-12 9-2Z"
        fill="#f5cb66"
      />
      <circle cx="48" cy="43" r="13" fill="#df994e" />
      <circle cx="44" cy="39" r="3" fill="#fff2b9" />
    </>
  ),
  // San hô hồng
  TULIP: (
    <>
      <path
        d="M45 76C41 58 59 44 53 28m-4 28C30 51 23 43 25 33m24 31c17-4 25-13 25-23m-23-1c15-3 19-12 18-22m-20 32C37 42 35 29 37 21M44 67C28 65 17 58 17 48"
        fill="none"
        stroke="#df777a"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d="M47 77q-1-12 5-22m-23-6-4-7m40 10 5-7" stroke="#fac1ac" strokeWidth="2" fill="none" />
    </>
  ),
  // Sao biển
  SUNFLOWER: (
    <>
      <path d={starPath(48, 50, 29, 12)} fill="#ef9a62" stroke="#ef9a62" strokeWidth="9" strokeLinejoin="round" />
      <path d={starPath(48, 50, 21, 8)} fill="#f6b97f" />
      <g fill="#fff1d6">
        <circle cx="48" cy="31" r="2" />
        <circle cx="66" cy="45" r="2" />
        <circle cx="59" cy="66" r="2" />
        <circle cx="37" cy="66" r="2" />
        <circle cx="30" cy="45" r="2" />
        <circle cx="48" cy="50" r="3" />
      </g>
    </>
  ),
  // Hải quỳ tím
  LAVENDER: (
    <>
      <path d="M31 73q6-15 2-27h30q-6 12 0 27Z" fill="#9071ad" />
      <path
        d="M39 51Q12 41 17 29m28 18Q27 26 33 17m15 28Q45 20 52 13m2 34Q64 29 69 23m-7 28Q84 42 81 33"
        fill="none"
        stroke="#ae89c9"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <ellipse cx="48" cy="49" rx="17" ry="8" fill="#d4b4de" />
      <circle cx="43" cy="48" r="2" fill="#fff2df" />
      <circle cx="53" cy="50" r="2" fill="#fff2df" />
    </>
  ),
  // Hoa bong bóng
  CHERRY: (
    <>
      <path
        d="M45 77q12-26 1-45m1 29q-16-3-19-19m23 13q17-8 19-20"
        fill="none"
        stroke="#639f9e"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <g stroke="#70a9bb" strokeWidth="2">
        <circle cx="45" cy="27" r="17" fill="#b0e1e7" />
        <circle cx="27" cy="42" r="10" fill="#c1eaf0" />
        <circle cx="69" cy="34" r="12" fill="#addbe8" />
      </g>
      <path d="M34 24q2-6 7-7m21 16q1-4 5-5" fill="none" stroke="#fffaf0" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
}

/** Một loài hoa biển trên ụ cát nhỏ. Chỉ để trang trí. */
export function ReefFlower({
  type,
  className,
  style,
}: {
  type: FlowerType
  className?: string
  style?: CSSProperties
}) {
  return (
    <svg
      viewBox="0 0 96 92"
      aria-hidden
      style={style}
      className={cn('drop-shadow-[1px_3px_2px_rgb(33_79_102/0.35)] dark:brightness-90', className)}
    >
      <ellipse cx="47" cy="78" rx="27" ry="7" fill="#d6b885" />
      {ART[type]}
    </svg>
  )
}

/** Vị trí (phần trăm) của hoa trên rạn. */
const PLOTS: { type: FlowerType; x: number; y: number }[] = [
  { type: 'TULIP', x: 12, y: 66 },
  { type: 'CHERRY', x: 31, y: 50 },
  { type: 'DAISY', x: 50, y: 72 },
  { type: 'LAVENDER', x: 68, y: 56 },
  { type: 'SUNFLOWER', x: 87, y: 68 },
]

/** Cảnh rạn san hô dưới nước của Khu vườn bí mật (vẽ theo prototype Seahorses). */
export function ReefScene({ children }: { children?: ReactNode }) {
  return (
    <div className="relative isolate h-52 overflow-hidden rounded-paper border border-[#81aab4] bg-[#c8e9eb] shadow-paper sm:h-72">
      <svg
        viewBox="0 0 840 330"
        preserveAspectRatio="none"
        aria-hidden
        className="absolute inset-0 size-full dark:brightness-[.62] dark:saturate-[.8]"
      >
        <path fill="#bee3e8" d="M0 0h840v330H0Z" />
        <path
          fill="#d9f0ed"
          d="m100 0 56 0 124 201-66 13Zm200 0h68l135 187-59 28Zm250 0h43l105 158-43 21Z"
          opacity=".53"
        />
        <path fill="#8fbecb" d="M0 186q86-70 185-34t232 6 219 8 204-14v178H0Z" />
        <path fill="#649aa9" d="M0 221q112-60 229-33t243 5 200 4 168-16v149H0Z" />
        <path fill="#c9ceaa" d="M0 249q116-35 232-15t258-9 350 14v91H0Z" />
        <path fill="#e8c893" d="M0 276q173-50 325-10t340-10q74-17 175 2v72H0Z" />
        <path fill="#f6e2b2" d="M0 299q142-32 333-9t326-6q95-21 181 3v43H0Z" />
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
        </g>
        <g fill="#f4d8a4">
          <ellipse cx="185" cy="287" rx="9" ry="5" />
          <ellipse cx="757" cy="288" rx="14" ry="6" />
          <ellipse cx="569" cy="303" rx="10" ry="4" />
        </g>
        <g fill="#ebf9f3" fillOpacity=".78" stroke="#79adba">
          <circle cx="90" cy="104" r="8" />
          <circle cx="107" cy="77" r="5" />
          <circle cx="431" cy="72" r="8" />
          <circle cx="444" cy="49" r="4" />
          <circle cx="722" cy="83" r="7" />
          <circle cx="740" cy="59" r="4" />
        </g>
      </svg>
      {PLOTS.map((plot, index) => (
        <ReefFlower
          key={plot.type}
          type={plot.type}
          className="absolute w-[clamp(3.25rem,11%,5.5rem)] -translate-x-1/2 -translate-y-1/2 origin-[50%_86%] animate-sway motion-reduce:animate-none"
          // Độ trễ âm để các bông không đung đưa cùng nhịp ngay khi mở trang.
          style={{ left: `${plot.x}%`, top: `${plot.y}%`, animationDelay: `-${index * 0.6}s` }}
        />
      ))}
      {children}
    </div>
  )
}
