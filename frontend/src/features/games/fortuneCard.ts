import { CANVAS_FONT, drawWrapped, savePng, wrapLines } from '@/lib/canvas'
import { formatDate } from '@/lib/format'

import type { Fortune } from './fortune'

const WIDTH = 800
const HEIGHT = 1100

export type CardData = Fortune & { date: string; name: string; signs: string }

export function stars(count: number): string {
  return '★'.repeat(count) + '☆'.repeat(5 - count)
}

/** Thẻ quẻ giấy treo dây trên nền biển nhạt, lưu thành `que-thay-meo.png`. */
export function downloadFortune(card: CardData): Promise<void> {
  return savePng('que-thay-meo.png', WIDTH, HEIGHT, (context) => {
    context.fillStyle = '#dcece8'
    context.fillRect(0, 0, WIDTH, HEIGHT)
    context.strokeStyle = '#1f5e7b'
    context.lineWidth = 4
    context.beginPath()
    context.moveTo(250, 90)
    context.lineTo(WIDTH / 2, 20)
    context.lineTo(550, 90)
    context.stroke()
    context.fillStyle = '#fff6e2'
    context.fillRect(50, 90, WIDTH - 100, HEIGHT - 140)
    context.strokeStyle = '#c99859'
    context.lineWidth = 6
    context.strokeRect(50, 90, WIDTH - 100, HEIGHT - 140)

    context.textAlign = 'center'
    context.fillStyle = '#a23b5b'
    context.font = `800 56px ${CANVAS_FONT}`
    context.fillText(card.seal, WIDTH / 2, 190)
    context.fillStyle = '#253d44'
    context.font = `700 30px ${CANVAS_FONT}`
    context.fillText(`Quẻ số ${card.number} · ${formatDate(card.date)}`, WIDTH / 2, 250)

    context.font = `400 26px ${CANVAS_FONT}`
    let y = 310
    for (const line of [card.name, card.signs].filter(Boolean)) {
      context.fillText(line, WIDTH / 2, y)
      y += 40
    }

    context.font = `700 34px ${CANVAS_FONT}`
    const lines = wrapLines((text) => context.measureText(text).width, card.quote, WIDTH - 200)
    // Câu dài tới 300 ký tự vẫn nằm giữa phần thân thẻ.
    const top = 600 - (lines.length * 46) / 2
    drawWrapped(context, card.quote, WIDTH / 2, top, WIDTH - 200, 46)

    context.font = `400 28px ${CANVAS_FONT}`
    context.fillText(`Độ may mắn ${card.luck}%`, WIDTH / 2, 880)
    context.fillText(`Khả năng gặp crush ${stars(card.crush)}`, WIDTH / 2, 925)
    context.fillText(`Màu may mắn: ${card.color}`, WIDTH / 2, 970)
    context.fillText(`Con số may mắn: ${card.luckyNumber}`, WIDTH / 2, 1015)
  })
}
