import { CANVAS_FONT, drawWrapped, savePng, wrapLines } from '@/lib/canvas'
import { formatDate } from '@/lib/format'

import { LUCKY_COLOR_HEX, type Fortune } from './fortune'

const WIDTH = 800
const HEIGHT = 1100

export type CardData = Fortune & { date: string; name: string; signs: string }

export function stars(count: number): string {
  return '★'.repeat(count) + '☆'.repeat(5 - count)
}

function drawMiniCat(context: CanvasRenderingContext2D, cx: number, cy: number) {
  context.save()
  context.translate(cx, cy)

  // Đầu & tai Thầy Mèo nhỏ trên thẻ.
  context.fillStyle = '#f3c183'
  context.beginPath()
  context.moveTo(-24, -4)
  context.lineTo(-27, -25)
  context.lineTo(-10, -14)
  context.lineTo(10, -14)
  context.lineTo(27, -25)
  context.lineTo(24, -4)
  context.quadraticCurveTo(28, 16, 0, 18)
  context.quadraticCurveTo(-28, 16, -24, -4)
  context.fill()

  // Mũ thầy chùa xanh biển.
  context.fillStyle = '#3c7889'
  context.beginPath()
  context.arc(0, -14, 13, Math.PI, 0)
  context.fill()
  context.fillStyle = '#f6d185'
  context.beginPath()
  context.arc(0, -24, 3, 0, Math.PI * 2)
  context.fill()

  // Mắt cười và má hồng.
  context.strokeStyle = '#604c43'
  context.lineWidth = 2.2
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(-14, 0)
  context.quadraticCurveTo(-10, 4, -6, 0)
  context.moveTo(6, 0)
  context.quadraticCurveTo(10, 4, 14, 0)
  context.stroke()

  context.fillStyle = '#ed9e8c'
  context.beginPath()
  context.ellipse(-16, 7, 4, 2.2, 0, 0, Math.PI * 2)
  context.ellipse(16, 7, 4, 2.2, 0, 0, Math.PI * 2)
  context.fill()

  context.restore()
}

function drawStamp(context: CanvasRenderingContext2D, text: string, cx: number, cy: number) {
  context.save()
  context.translate(cx, cy)
  context.rotate(-0.07)

  const boxWidth = 270
  const boxHeight = 76
  context.strokeStyle = '#a23b5b'
  context.lineWidth = 4
  context.strokeRect(-boxWidth / 2, -boxHeight / 2, boxWidth, boxHeight)
  context.lineWidth = 1.6
  context.strokeRect(-boxWidth / 2 + 6, -boxHeight / 2 + 6, boxWidth - 12, boxHeight - 12)

  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = '#a23b5b'
  context.font = `800 44px ${CANVAS_FONT}`
  context.fillText(text, 0, 2)
  context.restore()
}

/**
 * Thẻ quẻ giấy treo dây trên nền biển nhạt, lưu thành `que-thay-meo.png`.
 * Chỉ hiển thị lời nhắn của Thầy Mèo và chỉ số quẻ, không đưa tâm trạng riêng tư vào ảnh.
 */
export function downloadFortune(card: CardData): Promise<void> {
  return savePng('que-thay-meo.png', WIDTH, HEIGHT, (context) => {
    context.fillStyle = '#dcece8'
    context.fillRect(0, 0, WIDTH, HEIGHT)

    // Dây treo đỏ & nút thắt may mắn.
    context.strokeStyle = '#a23b5b'
    context.lineWidth = 4
    context.beginPath()
    context.moveTo(250, 90)
    context.lineTo(WIDTH / 2, 22)
    context.lineTo(550, 90)
    context.stroke()
    context.fillStyle = '#a23b5b'
    context.beginPath()
    context.arc(WIDTH / 2, 22, 8, 0, Math.PI * 2)
    context.fill()

    // Khung thẻ gỗ vàng nắng hai lớp viền.
    context.fillStyle = '#fff6e2'
    context.fillRect(50, 90, WIDTH - 100, HEIGHT - 140)
    context.strokeStyle = '#c99859'
    context.lineWidth = 6
    context.strokeRect(50, 90, WIDTH - 100, HEIGHT - 140)
    context.strokeStyle = '#e4c38e'
    context.lineWidth = 2
    context.strokeRect(68, 108, WIDTH - 136, HEIGHT - 176)

    drawMiniCat(context, WIDTH / 2, 146)
    drawStamp(context, card.seal, WIDTH / 2, 220)

    context.textAlign = 'center'
    context.textBaseline = 'alphabetic'
    context.fillStyle = '#253d44'
    context.font = `700 28px ${CANVAS_FONT}`
    context.fillText(`Quẻ số ${card.number} · ${formatDate(card.date)}`, WIDTH / 2, 300)

    context.font = `400 25px ${CANVAS_FONT}`
    let y = 344
    for (const line of [card.name, card.signs].filter(Boolean)) {
      context.fillText(line, WIDTH / 2, y)
      y += 38
    }

    // Đường kẻ mảnh phân cách phần lời nhắn Thầy Mèo.
    context.strokeStyle = '#e4c38e'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(140, 410)
    context.lineTo(WIDTH - 140, 410)
    context.stroke()

    context.fillStyle = '#253d44'
    context.font = `700 34px ${CANVAS_FONT}`
    const lines = wrapLines((text) => context.measureText(text).width, card.quote, WIDTH - 190)
    // Câu dài tới 300 ký tự vẫn nằm cân đối giữa phần thân thẻ.
    const top = 610 - (lines.length * 46) / 2
    drawWrapped(context, card.quote, WIDTH / 2, top, WIDTH - 190, 46)

    context.strokeStyle = '#e4c38e'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(140, 825)
    context.lineTo(WIDTH - 140, 825)
    context.stroke()

    context.font = `600 27px ${CANVAS_FONT}`
    context.fillStyle = '#253d44'
    context.fillText(`Độ may mắn: ${card.luck}%`, WIDTH / 2, 875)
    context.fillText(`Khả năng gặp crush: ${stars(card.crush)}`, WIDTH / 2, 922)

    const swatch = LUCKY_COLOR_HEX[card.color]
    if (swatch) {
      const textWidth = context.measureText(`Màu may mắn: ${card.color}`).width
      context.fillStyle = swatch
      context.beginPath()
      context.arc(WIDTH / 2 - textWidth / 2 - 20, 960, 10, 0, Math.PI * 2)
      context.fill()
      context.strokeStyle = '#8b6844'
      context.lineWidth = 1.5
      context.stroke()
    }
    context.fillStyle = '#253d44'
    context.fillText(`Màu may mắn: ${card.color}`, WIDTH / 2 + (swatch ? 10 : 0), 969)
    context.fillText(`Con số may mắn: ${card.luckyNumber}`, WIDTH / 2, 1016)
  })
}
