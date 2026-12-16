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

export const MOOD_TIPS = {
  'Ổn áp / Vui vẻ': 'Năng lượng hôm nay sáng lắm! Giữ nhịp vui này lan qua cả ngày nha con.',
  'Bình yên': 'Tâm tĩnh như mặt hồ sáng sớm, làm việc gì cũng sẽ mượt thôi.',
  'Hơi mệt': 'Thầy dặn: nhấp một ngụm nước ấm, thả vai xuống 10 giây rồi hẵng chạy tiếp nha.',
  'Rối như tơ / Bận tâm': 'Gỡ từng nút nhỏ một thôi, hôm nay xong trọn một việc là giỏi lắm rồi.',
  'Lười vô đối': 'Nghỉ ngơi một nhịp cũng là sạc pin cho tim, đừng tự trách mình nha!',
} as const

export const DEFAULT_CAT_TIP = 'Gửi con một que an lành: cứ đi từng bước nhỏ, điều hay đang tới gần rồi.'

export const WORRY_REACTIONS: Record<Worry, string> = {
  DEADLINE: 'Deadline rượt sát lưng hả con? Để Thầy đeo kính soi xem đường thoát nè!',
  CRUSH: 'Chuyện tim đập thình thịch phải hỏi nhẹ vũ trụ xem duyên tới đâu rồi nha!',
  WALLET: 'Ví hơi mỏng cuối tháng hả? Thầy giữ đồng xu chiêu tài cầu lộc cho con đây!',
  FOOD: 'Hôm nay ăn gì cũng ngon nếu lòng nhẹ tênh — để Thầy gieo quẻ gợi ý nha!',
}

export const PET_CAT_LINES = [
  'Meo~ Chúc con một ngày nhẹ đầu và nhiều tin vui nha!',
  'Gãi cằm Thầy là công lực may mắn tăng thêm 10 điểm đó!',
  'Chạm đúng râu Thầy rồi! Hít sâu một hơi cho mát lòng nào~',
  'Thầy giữ sẵn que xịn trong ống rồi, chỉ chờ con lắc thôi!',
] as const

const LUCKY_COLORS = ['Hồng đào', 'Vàng nắng', 'Xanh matcha', 'Tím oải hương', 'Cam san hô', 'Xanh da trời']

export const LUCKY_COLOR_HEX: Record<string, string> = {
  'Hồng đào': '#f4b5a7',
  'Vàng nắng': '#f5cb66',
  'Xanh matcha': '#9ac69b',
  'Tím oải hương': '#b9abd9',
  'Cam san hô': '#ef9a75',
  'Xanh da trời': '#8ec7de',
}

export function moodTipFor(mood: string | null): string {
  if (!mood) return DEFAULT_CAT_TIP
  return (MOOD_TIPS as Record<string, string>)[mood] ?? DEFAULT_CAT_TIP
}

export type Fortune = {
  seal: 'ĐẠI CÁT' | 'TRUNG CÁT' | 'CÁT'
  luck: number
  number: string
  quote: string
  crush: number
  color: string
  luckyNumber: number
}

export const SEAL_TITLES: Record<Fortune['seal'], string> = {
  'ĐẠI CÁT': 'Đại Cát',
  'TRUNG CÁT': 'Trung Cát',
  CÁT: 'Cát',
}

export type WorryMeta = {
  icon: string
  label: string
  woodTag: string | null
  paper: '#F8E6B9' | '#F7D9CB'
}

const DEFAULT_WORRY_META: WorryMeta = {
  icon: '✨',
  label: 'Lộc Thầy Mèo',
  woodTag: null,
  paper: '#F8E6B9',
}

const WORRY_META: Record<Worry, WorryMeta> = {
  DEADLINE: { icon: '⏰', label: 'Deadline', woodTag: 'DEADLINE', paper: '#F8E6B9' },
  CRUSH: { icon: '💛', label: 'Crush chưa rep', woodTag: 'TÌNH DUYÊN', paper: '#F7D9CB' },
  WALLET: { icon: '💰', label: 'Ví tiền', woodTag: 'VÍ TIỀN', paper: '#F8E6B9' },
  FOOD: { icon: '🎲', label: 'Ăn gì / Vui chơi', woodTag: 'VUI CHƠI', paper: '#F7D9CB' },
}

export function worryMetaFor(worry: Worry | null | undefined): WorryMeta {
  return worry ? WORRY_META[worry] : DEFAULT_WORRY_META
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
