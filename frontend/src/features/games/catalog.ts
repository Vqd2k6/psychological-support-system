import { Baby, BatteryCharging, Cat, Citrus, Flower2, Sprout, type LucideIcon } from 'lucide-react'

import type { SeaIconName } from '@/components/SeaIcon'

import type { Game } from './usePlay'

export type GameCard = {
  code: Game
  title: string
  text: string
  icon: LucideIcon
  /** Icon giấy cắt trên thẻ ở trang Trò chơi (giao diện Seahorses). */
  art: SeaIconName
  tone: string
  /** Chưa có đường dẫn nghĩa là trò chơi chưa làm: thẻ hiện "Sắp có" và không bấm được. */
  to?: string
}

/** Sáu trò chơi theo thứ tự ở docs/05 mục 3. */
export const GAMES: GameCard[] = [
  {
    code: 'DEAR_LITTLE_ME',
    title: 'Dear Little Me',
    text: 'Gửi vài dòng cho em của ngày bé.',
    icon: Baby,
    art: 'shell',
    tone: 'bg-sunny text-sunny-foreground',
    to: '/employee/games/dear-little-me',
  },
  {
    code: 'BLEND_YOUR_MOOD',
    title: 'Sinh tố cảm xúc',
    text: 'Gọi tên cảm xúc rồi xay tan căng thẳng.',
    icon: Citrus,
    art: 'fish',
    tone: 'bg-peach text-peach-foreground',
    to: '/employee/games/blend-your-mood',
  },
  {
    code: 'FORTUNE',
    title: 'Gieo quẻ Thầy Mèo',
    text: 'Lắc một quẻ vui cho hôm nay.',
    icon: Cat,
    art: 'scroll',
    tone: 'bg-lavender text-lavender-foreground',
    to: '/employee/games/fortune',
  },
  {
    code: 'SECRET_GARDEN',
    title: 'Khu vườn bí mật',
    text: 'Trồng một bông hoa lời nhắn ẩn danh.',
    icon: Flower2,
    art: 'coral',
    tone: 'bg-sos-bg text-foreground',
    to: '/employee/games/secret-garden',
  },
  {
    code: 'ENERGY_MAP',
    title: 'Bản đồ năng lượng',
    text: 'Xem điều gì đang tiếp sức cho bạn.',
    icon: BatteryCharging,
    art: 'star',
    tone: 'bg-sky text-sky-foreground',
    to: '/employee/games/energy-map',
  },
  {
    code: 'MINI_GARDEN',
    title: 'Khu vườn nhỏ',
    text: 'Thả bong bóng dinh dưỡng và nhìn mầm san hô lớn lên.',
    icon: Sprout,
    art: 'kelp',
    tone: 'bg-secondary text-secondary-foreground',
    to: '/employee/games/mini-garden',
  },
]
