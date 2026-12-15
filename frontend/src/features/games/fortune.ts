/** Luật bốc quẻ (FR-GAME-03). Toàn bộ chạy ở trình duyệt; không gì người chơi nhập được gửi đi. */

import type { components } from '@/lib/api/schema'

export type Quote = components['schemas']['FortuneQuote']

export const MOODS = ['Ổn áp / Vui vẻ', 'Bình yên', 'Hơi mệt', 'Rối như tơ / Bận tâm', 'Lười vô đối']

export const WORRIES = [
  { value: 'DEADLINE', label: 'Deadline' },
  { value: 'CRUSH', label: 'Crush chưa rep' },
  { value: 'WALLET', label: 'Ví tiền' },
  { value: 'FOOD', label: 'Hôm nay ăn gì / Chỉ muốn chơi' },
] as const
export type Worry = (typeof WORRIES)[number]['value']

const LUCKY_COLORS = ['Hồng đào', 'Vàng nắng', 'Xanh matcha', 'Tím oải hương', 'Cam san hô', 'Xanh da trời']

export type Fortune = {
  seal: 'ĐẠI CÁT' | 'TRUNG CÁT' | 'CÁT'
  luck: number
  number: string
  quote: string
  crush: number
  color: string
  luckyNumber: number
}

/** Nỗi lo quyết định nhóm câu; còn lại theo dấu mộc. */
export function quoteGroup(worry: Worry | null, luck: number): number {
  if (worry === 'CRUSH') return 3
  if (worry === 'DEADLINE' || worry === 'WALLET') return 4
  return luck >= 80 ? 1 : 2
}

export function drawFortune(quotes: Quote[], worry: Worry | null, random: () => number = Math.random): Fortune {
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  const luck = between(50, 99)
  const group = quotes.filter((quote) => quote.groupNumber === quoteGroup(worry, luck))
  const pool = group.length > 0 ? group : quotes
  return {
    seal: luck >= 80 ? 'ĐẠI CÁT' : luck >= 65 ? 'TRUNG CÁT' : 'CÁT',
    luck,
    number: String(between(1, 99)).padStart(2, '0'),
    quote: pool[between(0, pool.length - 1)]?.content ?? '',
    crush: between(1, 5),
    color: LUCKY_COLORS[between(0, LUCKY_COLORS.length - 1)]!,
    luckyNumber: between(0, 9),
  }
}
