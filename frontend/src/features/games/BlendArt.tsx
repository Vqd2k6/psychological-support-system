import { useId, type ReactNode } from 'react'

import { cn } from 'cn'

import type { Fruit } from './fruits'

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

/** Biểu tượng nhỏ của một trái cây, dùng trong danh sách. */
export function FruitIcon({ fruit, className }: { fruit: Fruit; className?: string }) {
  return (
    <svg viewBox="-13 -15 26 28" aria-hidden className={cn('size-7 shrink-0', className)}>
      {FRUIT_ART[fruit.id]}
    </svg>
  )
}

/** Dải màu nước cốt trộn từ các trái đã chọn. */
function Mixture({ id, fruits }: { id: string; fruits: readonly Fruit[] }) {
  const colors = fruits.length ? fruits.map((fruit) => fruit.color) : ['#e6c89b']
  return (
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      {colors.map((color, index) => (
        <stop key={index} offset={colors.length === 1 ? 0 : index / (colors.length - 1)} stopColor={color} />
      ))}
    </linearGradient>
  )
}

const BOWL = 'M38 90h82l14-7-9 18-10 41q-3 10-13 10H60q-12 0-15-12Z'

/**
 * Cảnh cối giấy trên cát biển. `level` là phần trăm nước cốt (0–90); `hits` đổi mỗi lần dầm để
 * chày nảy lại. Xong (`done`) thì nước cốt rót sang ly.
 */
export function BlendScene({
  fruits,
  hits,
  level,
  done,
}: {
  fruits: readonly Fruit[]
  hits: number
  level: number
  done: boolean
}) {
  const id = useId()
  const juice = `${id}-juice`
  const bowl = `${id}-bowl`
  // Miếng trái cây dẹt và mờ dần như bị nghiền nhỏ.
  const squash = Math.max(0.35, 1 - hits / 40)
  const fade = Math.max(0.1, 1 - hits / 45)
  // Mặt nước cốt: 150 là đáy cối, 100 là gần miệng cối.
  const surface = 150 - (level / 90) * 50

  return (
    <svg
      viewBox="0 0 290 190"
      aria-hidden
      data-testid="blend-scene"
      data-level={level}
      className="w-full max-w-sm rounded-paper shadow-paper dark:brightness-[.85]"
    >
      <defs>
        <Mixture id={juice} fruits={fruits} />
        <clipPath id={bowl}>
          <path d={BOWL} />
        </clipPath>
      </defs>
      <rect width="290" height="190" fill="#cfe7ea" />
      <path fill="#a8c9d1" d="M0 137q65-30 134 0t156-3v56H0Z" />
      <path fill="#f6eedb" d="M0 156q86-23 155 0t135-4v38H0Z" />
      <g fill="#f9f6e9" stroke="#9cc4cc">
        <circle cx="30" cy="61" r="5" />
        <circle cx="44" cy="40" r="3" />
        <circle cx="264" cy="67" r="7" />
        <circle cx="250" cy="44" r="4" />
      </g>
      <path
        d="M14 160q8-30-2-58m2 36q16-14 14-34M276 162q-8-26 2-50m-2 30q-14-10-14-26"
        fill="none"
        stroke="#729e87"
        strokeWidth="6"
        strokeLinecap="round"
      />

      <path d={BOWL} fill="#f8e9cc" stroke="#1f5e7b" strokeWidth="2.5" />
      {level > 0 ? (
        <rect
          x="30"
          y={surface}
          width="110"
          height={160 - surface}
          fill={`url(#${juice})`}
          opacity=".82"
          clipPath={`url(#${bowl})`}
          className="transition-[y,height] duration-200 motion-reduce:transition-none"
        />
      ) : null}
      {fruits.map((fruit, index) => (
        <g
          key={fruit.id}
          opacity={fade}
          transform={`translate(${57 + (index % 3) * 21} ${129 - Math.floor(index / 3) * 19}) scale(.88 ${squash})`}
        >
          {FRUIT_ART[fruit.id]}
        </g>
      ))}
      <ellipse cx="81" cy="91" rx="43" ry="10" fill="#fff4d9" fillOpacity=".55" stroke="#1f5e7b" strokeWidth="2" />

      {done ? (
        <>
          <path
            d="M174 86h73l-9 78q-1 7-8 7h-38q-8 0-9-7Z"
            fill="#f7fcfb"
            fillOpacity=".85"
            stroke="#1f5e7b"
            strokeWidth="2.5"
          />
          <path d="M179 116q16-6 32 0t30 0l-6 47q-1 5-6 5h-37q-5 0-6-5Z" fill={`url(#${juice})`} />
          <g fill="#fff" fillOpacity=".72" stroke="#a4c9d5">
            <rect x="191" y="123" width="15" height="15" rx="3" transform="rotate(-12 199 131)" />
            <rect x="216" y="134" width="14" height="14" rx="3" transform="rotate(15 223 141)" />
          </g>
          <path d="M230 90a18 18 0 0 1 33 3l-33 12Z" fill="#ffce83" stroke="#dc9350" strokeWidth="2" />
          <path d="M215 92q-14-18 2-23 8 8-2 23m1 0q15-17 23-7-4 10-23 7" fill="#79a88b" />
          <g fill="#fff6dd">
            <circle cx="201" cy="115" r="3" />
            <circle cx="219" cy="107" r="2" />
            <path d="M251 111l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
          </g>
        </>
      ) : (
        // Đổi `key` mỗi lần dầm để hoạt ảnh chạy lại.
        <g key={hits} className={cn('[transform-box:fill-box]', hits > 0 && 'animate-mash motion-reduce:animate-none')}>
          <path
            d="m83 104 34-59q4-7 10-4 6 4 2 10l-33 61q-4 8-12 4-6-4-1-12Z"
            fill="#edc385"
            stroke="#956b3b"
            strokeWidth="1.5"
          />
        </g>
      )}
    </svg>
  )
}
