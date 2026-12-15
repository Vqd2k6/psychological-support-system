import { CANVAS_FONT, savePng, wrapLines } from '@/lib/canvas'

import { drawAvatar, type Avatar } from './avatars'

export const MAX_BUBBLES = 12
export const LABEL_MAX = 24
export const NAME_MAX = 30

export const COLORS = [
  { name: 'Hồng', value: '#f5cfdf' },
  { name: 'Vàng nắng', value: '#ffe6a5' },
  { name: 'Xanh matcha', value: '#d0e8ba' },
  { name: 'Xanh việt quất', value: '#cedcfa' },
  { name: 'Tím oải hương', value: '#e1d1f6' },
  { name: 'Cam san hô', value: '#f9d5ba' },
]

export const PROMPTS: { question: string; ideas: string[] }[] = [
  {
    question: 'Một món ăn hoặc đồ uống khiến bạn thấy vui ngay lập tức?',
    ideas: ['Trà sữa', 'Cà phê', 'Phở nóng', 'Trái cây mát'],
  },
  {
    question: 'Điều gì giúp bạn có thêm năng lượng sau giờ làm?',
    ideas: ['Đi bộ', 'Đọc sách', 'Nghe nhạc', 'Ngủ sớm'],
  },
  {
    question: 'Bạn trân trọng điều gì ở những người quanh mình?',
    ideas: ['Được lắng nghe', 'Một lời động viên', 'Cùng ăn trưa'],
  },
  {
    question: 'Khoảnh khắc nhỏ nào khiến bạn thấy vui?',
    ideas: ['Ly cà phê', 'Nắng sớm', 'Một bài hát', 'Tin nhắn hỏi thăm'],
  },
]

export type Bubble = { id: number; label: string; color: number }

/**
 * Vị trí theo phần trăm của bản đồ: sáu bong bóng đầu ở vòng ngoài, sáu cái sau ở vòng trong lệch
 * 30 độ, nên không cái nào đè lên nhau hay đè lên nhân vật.
 */
export function bubbleLayout(index: number): { x: number; y: number; size: number } {
  const outer = index < 6
  const angle = ((index % 6) * Math.PI) / 3 - Math.PI / 2 + (outer ? 0 : Math.PI / 6)
  const radius = outer ? 39 : 22
  return { x: 50 + Math.cos(angle) * radius, y: 50 + Math.sin(angle) * radius, size: outer ? 18 : 15 }
}

const WIDTH = 960
const HEIGHT = 1010
/** Bản đồ tròn đường kính 770 trong ảnh, góc trên trái ở (95, 115). */
const MAP = { left: 95, top: 115, size: 770 }

export function downloadMap(avatar: Avatar, name: string, bubbles: Bubble[]): Promise<void> {
  return savePng('ban-do-nang-luong.png', WIDTH, HEIGHT, (context) => {
    const unit = MAP.size / 100
    const centerX = WIDTH / 2
    const centerY = MAP.top + MAP.size / 2
    context.fillStyle = '#edf2ea'
    context.fillRect(0, 0, WIDTH, HEIGHT)
    // Vòng nước từ biển sâu vào bãi cát, như bản đồ trên màn hình. CSS tính phần trăm theo góc xa
    // nhất (0,707 cạnh) nên 25%, 47%, 67% thành 0,177, 0,332, 0,474 cạnh.
    for (const [radius, color] of [
      [MAP.size / 2 + 3, '#709cac'],
      [MAP.size / 2, '#729eb8'],
      [MAP.size * 0.474, '#afcedb'],
      [MAP.size * 0.332, '#d5e7cf'],
      [MAP.size * 0.177, '#f7e3b7'],
    ] as const) {
      context.fillStyle = color
      context.beginPath()
      context.arc(centerX, centerY, radius, 0, 2 * Math.PI)
      context.fill()
    }

    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillStyle = '#023b55'
    context.font = `700 42px ${CANVAS_FONT}`
    context.fillText('Bản đồ năng lượng', WIDTH / 2, 62)

    const avatarSize = 24 * unit
    drawAvatar(context, avatar, centerX - avatarSize / 2, centerY - avatarSize / 2, avatarSize)

    bubbles.forEach((bubble, index) => {
      const { x, y, size } = bubbleLayout(index)
      const bubbleX = MAP.left + x * unit
      const bubbleY = MAP.top + y * unit
      const radius = (size * unit) / 2
      context.fillStyle = 'rgb(80 121 142 / 0.45)'
      context.beginPath()
      context.arc(bubbleX + 3, bubbleY + 4, radius, 0, 2 * Math.PI)
      context.fill()
      context.fillStyle = COLORS[bubble.color]!.value
      context.beginPath()
      context.arc(bubbleX, bubbleY, radius, 0, 2 * Math.PI)
      context.fill()
      context.fillStyle = 'rgb(255 255 255 / 0.65)'
      context.beginPath()
      context.arc(bubbleX - radius * 0.38, bubbleY - radius * 0.5, radius * 0.2, 0, 2 * Math.PI)
      context.fill()
      context.fillStyle = '#253d44'
      const fontSize = index < 6 ? 21 : 18
      context.font = `700 ${fontSize}px ${CANVAS_FONT}`
      const lines = wrapLines((text) => context.measureText(text).width, bubble.label, radius * 1.7)
      lines.forEach((line, row) => {
        context.fillText(line, bubbleX, bubbleY + (row - (lines.length - 1) / 2) * fontSize * 1.15)
      })
    })

    context.fillStyle = '#023b55'
    context.font = `700 30px ${CANVAS_FONT}`
    context.fillText(name, WIDTH / 2, 945)
  })
}
