import { CANVAS_FONT, drawWrapped, savePng, wrapLines } from '@/lib/canvas'
import { formatDate } from '@/lib/format'

import { DEFAULT_CAT_TIP, LUCKY_COLOR_HEX, SEAL_TITLES, worryMetaFor, type Fortune, type Worry } from './fortune'

const WIDTH = 1080
const HEIGHT = 1920
const LOGICAL_SCALE = 1.5
const DISPLAY_FONT = `"Baloo 2", ${CANVAS_FONT}`
const EMOJI_FONT = `"Baloo 2", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", ${CANVAS_FONT}`

export type CardData = Fortune & { date: string; name: string; signs: string; worry?: Worry | null }

export function stars(count: number): string {
  return '★'.repeat(count) + '☆'.repeat(5 - count)
}

function roundRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath()
  if (typeof context.roundRect === 'function') {
    context.roundRect(x, y, width, height, radius)
    return
  }
  context.moveTo(x + radius, y)
  context.arcTo(x + width, y, x + width, y + height, radius)
  context.arcTo(x + width, y + height, x, y + height, radius)
  context.arcTo(x, y + height, x, y, radius)
  context.arcTo(x, y, x + width, y, radius)
  context.closePath()
}

function fillRoundRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string,
) {
  context.fillStyle = fill
  roundRectPath(context, x, y, width, height, radius)
  context.fill()
}

function strokeRoundRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  stroke: string,
  lineWidth = 1,
) {
  context.strokeStyle = stroke
  context.lineWidth = lineWidth
  roundRectPath(context, x, y, width, height, radius)
  context.stroke()
}

function drawSparkleStar(context: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  const inner = radius * 0.27
  context.beginPath()
  context.moveTo(cx, cy - radius)
  context.lineTo(cx + inner, cy - inner)
  context.lineTo(cx + radius, cy)
  context.lineTo(cx + inner, cy + inner)
  context.lineTo(cx, cy + radius)
  context.lineTo(cx - inner, cy + inner)
  context.lineTo(cx - radius, cy)
  context.lineTo(cx - inner, cy - inner)
  context.closePath()
  context.fill()
}

function drawCloudWave(context: CanvasRenderingContext2D, x: number, y: number, flip = false) {
  context.save()
  if (flip) {
    context.translate(x + 160, y + 44)
    context.rotate(Math.PI)
  } else {
    context.translate(x, y)
  }
  context.globalAlpha = 0.52
  context.strokeStyle = '#b48666'
  context.lineWidth = 3
  context.lineCap = 'round'

  context.beginPath()
  context.moveTo(4, 34)
  context.quadraticCurveTo(28, 12, 48, 25)
  context.quadraticCurveTo(68, 38, 94, 23)
  context.quadraticCurveTo(120, 8, 148, 20)
  context.stroke()

  context.beginPath()
  context.moveTo(10, 41)
  context.quadraticCurveTo(37, 28, 60, 35)
  context.quadraticCurveTo(83, 42, 121, 28)
  context.stroke()
  context.restore()
}

function drawWoodenStick(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  number: string,
  seal: Fortune['seal'],
) {
  context.save()
  context.translate(x, y)
  context.scale(width / 184, height / 350)

  context.fillStyle = '#b67a3c'
  drawSparkleStar(context, 23, 98, 11)
  drawSparkleStar(context, 159, 237, 11)
  context.beginPath()
  context.arc(165, 210, 3, 0, Math.PI * 2)
  context.fill()

  context.translate(92, 178)
  context.rotate((-7 * Math.PI) / 180)
  context.translate(-92, -178)

  context.save()
  context.globalAlpha = 0.28
  fillRoundRect(context, 48, 35, 103, 291, 15, '#93633a')
  context.restore()

  fillRoundRect(context, 41, 28, 103, 291, 15, '#e8b878')
  strokeRoundRect(context, 41, 28, 103, 291, 15, '#9d6941', 2)
  fillRoundRect(context, 48, 35, 89, 277, 10, '#f4c989')
  strokeRoundRect(context, 48, 35, 89, 277, 10, '#d7a467', 1)

  // Nắp đỏ trên thanh gỗ.
  context.fillStyle = '#a44e42'
  context.beginPath()
  context.moveTo(41, 68)
  context.lineTo(41, 43)
  context.quadraticCurveTo(41, 28, 56, 28)
  context.lineTo(129, 28)
  context.quadraticCurveTo(144, 28, 144, 43)
  context.lineTo(144, 68)
  context.closePath()
  context.fill()

  context.strokeStyle = '#efaa87'
  context.lineWidth = 1.5
  context.beginPath()
  context.moveTo(48, 58)
  context.lineTo(137, 58)
  context.moveTo(49, 66)
  context.lineTo(135, 66)
  context.stroke()

  context.save()
  context.globalAlpha = 0.48
  context.strokeStyle = '#b9794a'
  context.lineWidth = 1.3
  context.beginPath()
  context.moveTo(55, 79)
  context.quadraticCurveTo(64, 126, 59, 163)
  context.quadraticCurveTo(54, 200, 63, 297)
  context.moveTo(126, 79)
  context.quadraticCurveTo(119, 134, 124, 179)
  context.quadraticCurveTo(129, 224, 120, 295)
  context.moveTo(75, 295)
  context.quadraticCurveTo(90, 288, 108, 293)
  context.stroke()
  context.restore()

  // Lỗ treo & dây đỏ.
  context.fillStyle = '#603a2b'
  context.beginPath()
  context.arc(92, 44, 5, 0, Math.PI * 2)
  context.fill()

  context.strokeStyle = '#a54e44'
  context.lineWidth = 3
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(92, 46)
  context.quadraticCurveTo(80, 32, 85, 21)
  context.quadraticCurveTo(90, 9, 99, 10)
  context.quadraticCurveTo(110, 23, 93, 44)
  context.moveTo(92, 46)
  context.lineTo(104, 23)
  context.stroke()

  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  context.fillStyle = '#603b27'
  context.font = `700 12px ${DISPLAY_FONT}`
  context.fillText(`QUẺ SỐ ${number}`, 92, 103)

  context.strokeStyle = '#a9724b'
  context.lineWidth = 1.5
  context.beginPath()
  context.moveTo(62, 116)
  context.lineTo(122, 116)
  context.stroke()

  context.font = `700 ${seal.length > 8 ? 13 : 14.5}px ${DISPLAY_FONT}`
  context.fillText(seal, 92, 152)
  context.restore()
}

function drawCatBust(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
  context.save()
  context.translate(x, y)
  context.scale(width / 180, height / 158)

  // Bóng nền dưới thân mèo.
  context.save()
  context.globalAlpha = 0.25
  context.fillStyle = '#7f9da0'
  context.beginPath()
  context.ellipse(90, 140, 56, 11, 0, 0, Math.PI * 2)
  context.fill()
  context.restore()

  // Thân mèo.
  context.fillStyle = '#eab376'
  context.beginPath()
  context.ellipse(95, 129, 50, 18, 0, 0, Math.PI * 2)
  context.fill()

  // Viền đầu & tai ngoài.
  context.fillStyle = '#dd9b63'
  context.beginPath()
  context.moveTo(45, 52)
  context.lineTo(35, 20)
  context.quadraticCurveTo(33, 12, 42, 15)
  context.lineTo(83, 35)
  context.lineTo(111, 35)
  context.lineTo(145, 17)
  context.quadraticCurveTo(155, 13, 153, 23)
  context.lineTo(146, 56)
  context.quadraticCurveTo(158, 71, 156, 93)
  context.quadraticCurveTo(153, 130, 93, 131)
  context.quadraticCurveTo(34, 131, 31, 94)
  context.quadraticCurveTo(29, 74, 45, 52)
  context.closePath()
  context.fill()

  // Mặt mèo ấm.
  context.fillStyle = '#f9c88b'
  context.beginPath()
  context.moveTo(46, 48)
  context.lineTo(39, 21)
  context.lineTo(78, 40)
  context.lineTo(114, 40)
  context.lineTo(149, 22)
  context.lineTo(142, 54)
  context.quadraticCurveTo(154, 68, 151, 89)
  context.quadraticCurveTo(147, 122, 93, 123)
  context.quadraticCurveTo(39, 122, 36, 89)
  context.quadraticCurveTo(34, 68, 46, 48)
  context.closePath()
  context.fill()

  // Tai trong hồng.
  context.fillStyle = '#e7988e'
  context.beginPath()
  context.moveTo(46, 27)
  context.lineTo(70, 41)
  context.lineTo(52, 50)
  context.closePath()
  context.moveTo(143, 28)
  context.lineTo(120, 42)
  context.lineTo(138, 50)
  context.closePath()
  context.fill()

  // Mũ thầy chùa xanh biển & hạt vàng.
  context.fillStyle = '#26677f'
  context.beginPath()
  context.moveTo(65, 47)
  context.quadraticCurveTo(61, 20, 92, 18)
  context.quadraticCurveTo(123, 18, 122, 47)
  context.closePath()
  context.fill()

  context.fillStyle = '#4d95a2'
  context.beginPath()
  context.moveTo(58, 51)
  context.quadraticCurveTo(94, 38, 128, 51)
  context.lineTo(124, 60)
  context.quadraticCurveTo(93, 52, 62, 60)
  context.closePath()
  context.fill()

  context.fillStyle = '#ffdc83'
  context.beginPath()
  context.arc(93, 33, 5, 0, Math.PI * 2)
  context.fill()

  // Đệm má & má hồng.
  context.fillStyle = '#ffe8b7'
  context.beginPath()
  context.ellipse(80, 96, 17, 12, 0, 0, Math.PI * 2)
  context.ellipse(105, 96, 17, 12, 0, 0, Math.PI * 2)
  context.fill()

  context.fillStyle = '#e9998b'
  context.beginPath()
  context.ellipse(62, 93, 9, 5, 0, 0, Math.PI * 2)
  context.ellipse(124, 93, 9, 5, 0, 0, Math.PI * 2)
  context.fill()

  // Mắt nháy, mắt phải & miệng cười.
  context.strokeStyle = '#69483d'
  context.lineWidth = 3
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(66, 77)
  context.quadraticCurveTo(73, 85, 80, 77)
  context.moveTo(87, 104)
  context.quadraticCurveTo(92, 109, 94, 103)
  context.quadraticCurveTo(99, 108, 104, 102)
  context.stroke()

  context.fillStyle = '#69483d'
  context.beginPath()
  context.ellipse(112, 76, 4, 6, 0, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = '#ffffff'
  context.beginPath()
  context.arc(111, 74, 1.4, 0, Math.PI * 2)
  context.fill()

  context.fillStyle = '#bd746a'
  context.beginPath()
  context.moveTo(89, 94)
  context.lineTo(99, 93)
  context.lineTo(94, 99)
  context.closePath()
  context.fill()

  // Bàn tay vẫy.
  context.fillStyle = '#f8ce97'
  context.strokeStyle = '#cf925c'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(106, 139)
  context.quadraticCurveTo(97, 129, 101, 117)
  context.quadraticCurveTo(102, 108, 113, 105)
  context.quadraticCurveTo(122, 103, 123, 110)
  context.quadraticCurveTo(123, 118, 115, 122)
  context.lineTo(121, 136)
  context.closePath()
  context.fill()
  context.stroke()

  context.fillStyle = '#bd8346'
  drawSparkleStar(context, 20, 74, 10)
  drawSparkleStar(context, 164, 50, 11)
  context.beginPath()
  context.arc(156, 67, 3, 0, Math.PI * 2)
  context.arc(28, 51, 3, 0, Math.PI * 2)
  context.fill()

  context.restore()
}

function drawRoundSeal(context: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  context.save()
  context.translate(cx, cy)
  context.scale(size / 150, size / 150)
  context.rotate((-11 * Math.PI) / 180)

  const color = '#9a413a'
  context.strokeStyle = color
  context.fillStyle = color

  context.save()
  context.lineWidth = 3
  context.setLineDash([29, 2, 13, 1])
  context.beginPath()
  context.arc(0, 0, 62, 0, Math.PI * 2)
  context.stroke()
  context.restore()

  context.lineWidth = 1
  context.beginPath()
  context.arc(0, 0, 56, 0, Math.PI * 2)
  context.stroke()

  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  context.font = `700 8px ${CANVAS_FONT}`
  context.fillText('THẦY MÈO ĐÃ PHÁN', 0, -23)
  context.font = `700 9.5px ${CANVAS_FONT}`
  context.fillText('• CẤM CÃI •', 0, 31)

  // Đầu mèo giữa con dấu.
  context.beginPath()
  context.moveTo(-17, -5)
  context.lineTo(-17, -16)
  context.lineTo(-4, -8)
  context.lineTo(4, -8)
  context.lineTo(17, -16)
  context.lineTo(17, -5)
  context.quadraticCurveTo(23, 0, 20, 6)
  context.quadraticCurveTo(16, 15, 0, 15)
  context.quadraticCurveTo(-16, 15, -20, 6)
  context.quadraticCurveTo(-23, 0, -17, -5)
  context.closePath()
  context.fill()

  context.fillStyle = '#fff3dc'
  context.beginPath()
  context.arc(-7, 2, 2, 0, Math.PI * 2)
  context.arc(7, 2, 2, 0, Math.PI * 2)
  context.fill()

  context.restore()
}

/**
 * Thẻ quẻ giấy kiểu Seahorses (`1080 × 1920`), lưu thành `que-thay-meo.png`.
 * Chỉ hiển thị lời nhắn của Thầy Mèo và chỉ số quẻ, không đưa tâm trạng hay nỗi lo riêng tư vào ảnh.
 */
export function downloadFortune(card: CardData): Promise<void> {
  return savePng('que-thay-meo.png', WIDTH, HEIGHT, (context) => {
    context.fillStyle = '#f6eedb'
    context.fillRect(0, 0, WIDTH, HEIGHT)
    context.scale(LOGICAL_SCALE, LOGICAL_SCALE)

    const meta = worryMetaFor(card.worry)
    const ink = '#1f5e7b'

    // Thẻ giấy chính + bóng & khung mảnh bên trong.
    fillRoundRect(context, 23, 29, 674, 1228, 26, '#d7aa82')
    fillRoundRect(context, 23, 22, 674, 1228, 26, meta.paper)
    strokeRoundRect(context, 23, 22, 674, 1228, 26, '#bc8f65', 1.2)
    strokeRoundRect(context, 31, 30, 658, 1212, 20, 'rgb(168 120 80 / 0.35)', 1)

    drawCloudWave(context, 34, 34, false)
    drawCloudWave(context, 526, 1190, true)

    drawWoodenStick(context, 34, 76, 176, 330, card.number, card.seal)
    drawCatBust(context, 495, 62, 156, 137)

    // Tag pill & tiêu đề ở phần đầu thẻ.
    context.textAlign = 'left'
    context.textBaseline = 'alphabetic'
    context.font = `700 17px ${DISPLAY_FONT}`
    const pills: { text: string; bg: string }[] = [
      { text: `Quẻ số ${card.number} · ${formatDate(card.date)}`, bg: '#fff7dd' },
    ]
    if (card.name) pills.push({ text: card.name, bg: '#dcece7' })
    if (card.signs) pills.push({ text: card.signs, bg: '#ffe0d5' })

    let y = 74
    for (const pill of pills) {
      const width = Math.min(266, Math.max(110, context.measureText(pill.text).width + 24))
      fillRoundRect(context, 220, y, width, 29, 14, pill.bg)
      context.fillStyle = ink
      context.fillText(pill.text, 232, y + 20, 242)
      y += 37
    }

    y = Math.max(y + 22, 234)
    context.fillStyle = ink
    context.font = `800 38px ${EMOJI_FONT}`
    y = drawWrapped(context, `✨ Quẻ ${SEAL_TITLES[card.seal]}`, 220, y, 444, 46)

    context.font = `italic 21px ${DISPLAY_FONT}`
    context.fillStyle = '#366579'
    y = drawWrapped(context, 'Lời nhắn may mắn từ Thầy Mèo cho hôm nay', 220, y + 4, 444, 30)

    // Bong bóng lời phán.
    y = Math.max(y + 26, 418)
    context.font = `600 25px ${DISPLAY_FONT}`
    const quoteLines = wrapLines((text) => context.measureText(text).width, card.quote, 534)
    const quoteBoxHeight = Math.max(118, quoteLines.length * 36 + 44)

    fillRoundRect(context, 52, y, 616, quoteBoxHeight, 17, '#fffaf0')
    context.fillStyle = '#fffaf0'
    context.beginPath()
    context.moveTo(622, y + quoteBoxHeight)
    context.lineTo(640, y + quoteBoxHeight)
    context.lineTo(640, y + quoteBoxHeight + 14)
    context.closePath()
    context.fill()

    context.fillStyle = '#ba826d'
    context.font = '52px Georgia, serif'
    context.fillText('“', 64, y + 46)

    context.fillStyle = '#214656'
    context.font = `600 25px ${DISPLAY_FONT}`
    drawWrapped(context, card.quote, 100, y + 40, 534, 36)

    // Lưới 2x2 các chỉ số SRS trong thẻ pastel.
    y += quoteBoxHeight + 28
    const tileWidth = 300
    const tileHeight = 96
    const tileGapX = 16
    const tileGapY = 14
    const tiles = [
      { label: 'Độ may mắn', value: `${card.luck}%`, bg: '#e3ede6', kind: 'luck' as const },
      { label: 'Khả năng gặp crush', value: stars(card.crush), bg: '#fae3d7', kind: 'crush' as const },
      { label: 'Màu may mắn', value: card.color, bg: '#fae3d7', kind: 'color' as const },
      { label: 'Con số may mắn', value: String(card.luckyNumber), bg: '#e3ede6', kind: 'number' as const },
    ]

    tiles.forEach((tile, index) => {
      const col = index % 2
      const row = Math.floor(index / 2)
      const tx = 52 + col * (tileWidth + tileGapX)
      const ty = y + row * (tileHeight + tileGapY)
      fillRoundRect(context, tx, ty, tileWidth, tileHeight, 15, tile.bg)

      context.fillStyle = ink
      context.font = `700 17px ${DISPLAY_FONT}`
      context.fillText(tile.label, tx + 16, ty + 30, tileWidth - 32)

      if (tile.kind === 'luck') {
        context.font = `700 24px ${DISPLAY_FONT}`
        context.fillText(tile.value, tx + 16, ty + 62)
        const barX = tx + 104
        const barY = ty + 50
        const barWidth = tileWidth - 122
        fillRoundRect(context, barX, barY, barWidth, 10, 5, '#c6dbd0')
        fillRoundRect(context, barX, barY, (barWidth * Math.max(0, Math.min(100, card.luck))) / 100, 10, 5, ink)
      } else if (tile.kind === 'crush') {
        context.fillStyle = '#a23b5b'
        context.font = `700 24px ${EMOJI_FONT}`
        context.fillText(tile.value, tx + 16, ty + 64, tileWidth - 32)
      } else if (tile.kind === 'color') {
        const swatch = LUCKY_COLOR_HEX[card.color]
        if (swatch) {
          context.fillStyle = swatch
          context.beginPath()
          context.arc(tx + 25, ty + 56, 9, 0, Math.PI * 2)
          context.fill()
          context.strokeStyle = '#8b6844'
          context.lineWidth = 1.5
          context.stroke()
        }
        context.fillStyle = ink
        context.font = `700 22px ${DISPLAY_FONT}`
        context.fillText(tile.value, tx + (swatch ? 42 : 16), ty + 63, tileWidth - (swatch ? 58 : 32))
      } else {
        context.fillStyle = ink
        context.font = `700 24px ${DISPLAY_FONT}`
        context.fillText(tile.value, tx + 16, ty + 64, tileWidth - 32)
      }
    })

    // Hàng đáy: ô vàng lời nhắn (không đưa tâm trạng riêng tư) + dấu mộc tròn.
    y += tileHeight * 2 + tileGapY + 20
    context.font = `400 21px ${DISPLAY_FONT}`
    const tipLines = wrapLines((text) => context.measureText(text).width, DEFAULT_CAT_TIP, 408)
    const tipHeight = Math.max(134, tipLines.length * 30 + 68)
    fillRoundRect(context, 52, y, 446, tipHeight, 16, '#f9e2a2')

    context.fillStyle = ink
    context.font = `700 22px ${EMOJI_FONT}`
    context.fillText('💡 Lời nhắn từ Thầy Mèo', 70, y + 36, 410)
    context.font = `400 21px ${DISPLAY_FONT}`
    drawWrapped(context, DEFAULT_CAT_TIP, 70, y + 70, 408, 30)

    drawRoundSeal(context, 590, y + tipHeight / 2, 146)
  })
}
