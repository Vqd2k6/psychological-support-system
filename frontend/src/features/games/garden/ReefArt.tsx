import type { CSSProperties, ReactNode } from 'react'

import { cn } from 'cn'

import type { FlowerType } from './flowers'
import { starPath } from './shapes'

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
  // Rong biển xanh
  KELP: (
    <>
      <g fill="none" strokeLinecap="round">
        <path d="M38 78C30 64 44 54 36 40S40 18 32 9" stroke="#4f8d68" strokeWidth="8" />
        <path d="M50 78c6-14-4-24 4-38s0-22 8-32" stroke="#6fae7c" strokeWidth="8" />
        <path d="M44 78c-2-10 4-16 0-26" stroke="#3f7a5a" strokeWidth="6" />
      </g>
      <g fill="#a6d6a4">
        <ellipse cx="37" cy="48" rx="3" ry="6" transform="rotate(-20 37 48)" />
        <ellipse cx="57" cy="34" rx="3" ry="6" transform="rotate(20 57 34)" />
        <ellipse cx="34" cy="24" rx="2.5" ry="5" transform="rotate(-25 34 24)" />
        <ellipse cx="59" cy="58" rx="2.5" ry="5" transform="rotate(15 59 58)" />
      </g>
    </>
  ),
  // Quạt biển cam
  SEA_FAN: (
    <>
      <path d="M47 77V58" stroke="#c9694b" strokeWidth="5" strokeLinecap="round" />
      <path
        d="M47 60C22 58 12 38 20 22 30 8 64 8 74 22c8 16-2 36-27 38Z"
        fill="#f4a77c"
        stroke="#dc7a52"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <g fill="none" stroke="#dc7a52" strokeWidth="2" strokeLinecap="round">
        <path d="M47 60 24 26m23 34-8-44m8 44 8-44m-8 44 23-34" />
        <path d="M25 44q22-9 44 0M29 30q18-8 36 0M36 19q11-4 22 0" />
      </g>
      <g fill="#ffe1c9">
        <circle cx="31" cy="36" r="1.6" />
        <circle cx="62" cy="36" r="1.6" />
        <circle cx="47" cy="22" r="1.6" />
      </g>
    </>
  ),
  // San hô nấm
  MUSHROOM: (
    <>
      <path d="M40 77q3-13 7-20 4 7 7 20Z" fill="#f3cdb6" stroke="#d99f86" strokeWidth="2" />
      <path
        d="M17 56c0-22 13-34 30-34s30 12 30 34c-20 8-40 8-60 0Z"
        fill="#f3a39c"
        stroke="#d6766f"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M27 56q4-16 12-24M47 58V30m20 26q-4-16-12-24"
        fill="none"
        stroke="#e48a83"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <g fill="#fde4d7">
        <circle cx="34" cy="38" r="3" />
        <circle cx="58" cy="35" r="2.5" />
        <circle cx="47" cy="27" r="2" />
      </g>
    </>
  ),
  // Huệ biển: cánh như lông vũ, vẽ nét nhạt rồi nét đứt đậm lên trên.
  SEA_LILY: (
    <>
      <path d="M47 77q-3-12 0-26" stroke="#c48d3a" strokeWidth="5" fill="none" strokeLinecap="round" />
      {['#f7d98a', '#e0a43a'].map((color, layer) => (
        <path
          key={color}
          d="M47 50Q22 46 18 26q-2-8 6-8M47 50Q34 34 39 15q2-6 8-4M47 50Q60 34 55 15q-2-6-8-4M47 50Q72 46 76 26q2-8-6-8"
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={layer ? '1.5 3.5' : undefined}
        />
      ))}
      <circle cx="47" cy="50" r="6" fill="#e9b04c" />
    </>
  ),
  // Sò ngọc trai
  PEARL: (
    <>
      <path
        d="M17 64q30 16 60 0-6-10-30-10t-30 10Z"
        fill="#c9b5d9"
        stroke="#9b82b3"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M19 58c-4-24 10-36 28-38 18 2 32 14 28 38-18-8-38-8-56 0Z"
        fill="#e0d0ea"
        stroke="#9b82b3"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M47 22v30M35 25l4 27M59 25l-4 27M25 36l9 18M69 36l-9 18"
        fill="none"
        stroke="#b9a2cf"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="47" cy="60" r="8" fill="#fffaf0" stroke="#d8cbe2" strokeWidth="1.5" />
      <circle cx="44" cy="57" r="2.4" fill="#fff" />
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
