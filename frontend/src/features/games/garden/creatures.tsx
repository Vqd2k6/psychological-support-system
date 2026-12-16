import type { CSSProperties } from 'react'

import { cn } from 'cn'

/**
 * Sinh vật sống trong rạn của Khu vườn bí mật và trong hũ của Khu vườn nhỏ. Chỉ để trang trí:
 * luôn `aria-hidden`. Cá, tôm và cua quay mặt sang phải; lật bằng `-scale-x-100`.
 */
type Props = { className?: string; style?: CSSProperties }

const FISH_TONES = {
  gold: { body: '#f5cb66', tail: '#ef9a62', stripe: '#fff1c9', fin: '#ef9a62' },
  coral: { body: '#f3a08f', tail: '#df777a', stripe: '#fde4d7', fin: '#df777a' },
  blue: { body: '#8fc3d6', tail: '#5d93ad', stripe: '#e2f4f8', fin: '#5d93ad' },
} as const

export function Fish({ tone = 'gold', className, style }: Props & { tone?: keyof typeof FISH_TONES }) {
  const color = FISH_TONES[tone]
  return (
    <svg viewBox="0 0 44 26" aria-hidden className={cn('overflow-visible', className)} style={style}>
      <path d="M10 13 0 4v18Z" fill={color.tail} />
      <path d="M22 5q6-6 13 1" fill={color.fin} />
      <path d="M8 13C14 2 32 1 42 13 32 25 14 24 8 13Z" fill={color.body} />
      <path d="M20 6q4 7 0 14" fill="none" stroke={color.stripe} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="35" cy="11" r="2" fill="#253d44" />
      <circle cx="35.6" cy="10.4" r=".6" fill="#fff" />
    </svg>
  )
}

export function Crab({ className, style }: Props) {
  return (
    <svg viewBox="0 0 56 36" aria-hidden className={cn('overflow-visible', className)} style={style}>
      <path
        d="M16 25 7 30m10-2-6 7m28-10 9 5m-10-2 6 7"
        fill="none"
        stroke="#c8553f"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M13 17Q3 15 4 7q3 4 7 3-2-5 2-7 3 8 0 14ZM43 17q10-2 9-10-3 4-7 3 2-5-2-7-3 8 0 14Z" fill="#e66f55" />
      <path d="M23 14V8m10 6V8" stroke="#c8553f" strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="28" cy="23" rx="15" ry="10" fill="#ef7f60" />
      <g fill="#fff">
        <circle cx="23" cy="7" r="2.8" />
        <circle cx="33" cy="7" r="2.8" />
      </g>
      <g fill="#253d44">
        <circle cx="23.5" cy="7" r="1.4" />
        <circle cx="33.5" cy="7" r="1.4" />
      </g>
      <path d="M24 25q4 3 8 0" fill="none" stroke="#b9472f" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export function Shrimp({ className, style }: Props) {
  return (
    <svg viewBox="0 0 48 30" aria-hidden className={cn('overflow-visible', className)} style={style}>
      <path d="M9 21 2 18l3 7 4-1 1 5 3-7Z" fill="#f4b5a7" />
      <path d="M20 20l-1 6m5-6v6m5-7 1 6" fill="none" stroke="#e57a6a" strokeWidth="1.4" strokeLinecap="round" />
      <path
        d="M9 20q2-14 18-16 14 0 17 10-8-4-14-2"
        fill="none"
        stroke="#f29a8a"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d="M16 10l3 6m5-9 1 7m6-6-1 7" fill="none" stroke="#e57a6a" strokeWidth="1.6" />
      <path d="M42 11q6-7 5-11m-6 12q7-3 7-8" fill="none" stroke="#e57a6a" strokeWidth="1" />
      <circle cx="40" cy="10" r="1.6" fill="#253d44" />
    </svg>
  )
}

export function Jellyfish({ className, style }: Props) {
  return (
    <svg viewBox="0 0 40 52" aria-hidden className={cn('overflow-visible', className)} style={style}>
      <path
        d="M9 24q-3 8 1 14t0 12m6-25q3 9-1 16m9-16q-3 9 1 16m6-17q3 8-1 14t0 12"
        fill="none"
        stroke="#c3a9e2"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M4 22C4 10 12 3 20 3s16 7 16 19c-5 3-27 3-32 0Z"
        fill="#dcc8f0"
        fillOpacity=".9"
        stroke="#b49ad4"
        strokeWidth="1.5"
      />
      <path d="M11 13q4-6 10-6" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2" strokeLinecap="round" />
      <g fill="#f3b6c4">
        <circle cx="13" cy="18" r="1.8" />
        <circle cx="27" cy="18" r="1.8" />
      </g>
    </svg>
  )
}

export function Seahorse({ className, style }: Props) {
  return (
    <svg viewBox="0 0 34 56" aria-hidden className={cn('overflow-visible', className)} style={style}>
      <path d="M26 22q7 2 6 10-4-3-7-4Z" fill="#f6d27e" />
      <path
        d="M21 14c7 6 7 14 1 21-5 5-4 12 2 14 5 1 6-5 2-6"
        fill="none"
        stroke="#f2b84b"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d="M15 9 3 11v3l12 0Z" fill="#f2b84b" />
      <ellipse cx="20" cy="10" rx="7" ry="6" fill="#f2b84b" />
      <path d="M17 4l1-3 2 3 2-2 1 4" fill="none" stroke="#e3a338" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M17 20h8m-9 5h8m-8 5h7" fill="none" stroke="#d99a32" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="20" cy="9" r="1.8" fill="#253d44" />
      <circle cx="20.6" cy="8.4" r=".6" fill="#fff" />
    </svg>
  )
}

export function Snail({ className, style }: Props) {
  return (
    <svg viewBox="0 0 40 28" aria-hidden className={cn('overflow-visible', className)} style={style}>
      <path d="M34 20q2-9 5-10m-6 10q0-9 2-11" fill="none" stroke="#b28ec4" strokeWidth="1.4" />
      <g fill="#b28ec4">
        <circle cx="39" cy="10" r="1.2" />
        <circle cx="35" cy="9" r="1.2" />
      </g>
      <path d="M3 25c4-4 24-5 32-4q4 0 4-3t-4-3l-6 8Z" fill="#cfb2dc" />
      <circle cx="19" cy="15" r="10" fill="#f0c27a" stroke="#c98b45" strokeWidth="2" />
      <path
        d="M19 15a5 5 0 1 1 5 5 3.5 3.5 0 1 1-3.5-3.5 1.6 1.6 0 1 1 1.6 1.6"
        fill="none"
        stroke="#c98b45"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function Bubble({ className, style }: Props) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={cn('overflow-visible', className)} style={style}>
      <circle cx="10" cy="10" r="8.5" fill="#ebf9f3" fillOpacity=".6" stroke="#79adba" strokeWidth="1.5" />
      <path d="M6 8q1-3 4-3" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
