/**
 * Bưu thiếp Dear Little Me: 2 khung Polaroid và lá thư viết tay trên giấy cát, viền sóng biển,
 * PNG 1000 × 1100 (FR-GAME-01 bước 4).
 */

import { savePng, wrapLines } from '@/lib/canvas'

import * as images from '@/lib/image'

export const POSTCARD = { width: 1000, height: 1100, fileName: 'dear-little-me.png' } as const

export const PAPER = '#F8E8C8'
const INK = '#23434f'
const WAVES = ['#afcedb', '#8eb9b6', '#729eb8']
const HAND = '"Patrick Hand", "Segoe Print", cursive'

type Frame = { image: HTMLImageElement | null; caption: string; x: number; angle: number }

export type PostcardInput = {
  child: HTMLImageElement | null
  now: HTMLImageElement | null
  message: string
  stickers: boolean
}

/** Số giả ngẫu nhiên có hạt giống: nhiễu hạt giống hệt nhau mỗi lần tải. */
function random(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

function grain(context: CanvasRenderingContext2D): void {
  const next = random(20261215)
  for (let index = 0; index < 4000; index += 1) {
    context.fillStyle = next() < 0.5 ? 'rgba(90, 70, 50, 0.06)' : 'rgba(255, 255, 255, 0.12)'
    context.fillRect(next() * POSTCARD.width, next() * POSTCARD.height, 2, 2)
  }
}

/** Vẽ ảnh lấp đầy ô vuông, cắt phần thừa ở giữa (như `object-fit: cover`). */
function cover(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, side: number) {
  const { naturalWidth: width, naturalHeight: height } = image
  const crop = Math.min(width, height)
  context.drawImage(image, (width - crop) / 2, (height - crop) / 2, crop, crop, x, y, side, side)
}

const FRAME_W = 400
const FRAME_H = 470
const PHOTO = 350
const TOP = 150

function polaroid(context: CanvasRenderingContext2D, frame: Frame, stickers: boolean): void {
  context.save()
  context.translate(frame.x, TOP + FRAME_H / 2)
  context.rotate((frame.angle * Math.PI) / 180)
  context.translate(-FRAME_W / 2, -FRAME_H / 2)
  // Hai lớp giấy lệch phía sau như ảnh dán chồng trong album.
  context.fillStyle = '#dcc8a5'
  context.fillRect(10, 12, FRAME_W, FRAME_H)
  context.fillStyle = '#bfae8d'
  context.fillRect(5, 6, FRAME_W, FRAME_H)
  context.fillStyle = '#fffdf8'
  context.fillRect(0, 0, FRAME_W, FRAME_H)
  const inset = (FRAME_W - PHOTO) / 2
  if (frame.image) {
    cover(context, frame.image, inset, inset, PHOTO)
  } else {
    context.fillStyle = '#dfeddd'
    context.fillRect(inset, inset, PHOTO, PHOTO)
  }
  context.fillStyle = INK
  context.font = `34px ${HAND}`
  context.textAlign = 'center'
  context.fillText(frame.caption, FRAME_W / 2, inset + PHOTO + 62)
  if (stickers) {
    // Băng keo giấy sọc xanh biển.
    context.translate(FRAME_W / 2, -6)
    context.rotate((-frame.angle * 2 * Math.PI) / 180)
    context.fillStyle = 'rgba(214, 236, 236, 0.85)'
    context.fillRect(-75, -18, 150, 40)
    context.fillStyle = 'rgba(168, 211, 214, 0.85)'
    for (let x = -75; x < 75; x += 14) context.fillRect(x, -18, 8, 40)
  }
  context.restore()
}

/** Chữ lá thư: thu nhỏ dần tới khi vừa khung, để 600 ký tự vẫn nằm trọn trong bưu thiếp. */
function letter(context: CanvasRenderingContext2D, message: string): void {
  const left = 90
  const width = POSTCARD.width - left * 2
  const top = 720
  const bottom = POSTCARD.height - 100
  const text = message.trim() || 'Gửi em của ngày bé…'
  // Chữ nhỏ dần cho tới khi vừa khung; dòng kẻ đi theo khoảng cách dòng của cỡ chữ đã chọn.
  let fontSize = 36
  let lines: string[] = []
  for (; fontSize >= 18; fontSize -= 2) {
    context.font = `${fontSize}px ${HAND}`
    lines = wrapLines((value) => context.measureText(value).width, text, width)
    if (lines.length * Math.round(fontSize * 1.3) <= bottom - top) break
  }
  fontSize = Math.max(fontSize, 18)
  const lineHeight = Math.round(fontSize * 1.3)
  context.strokeStyle = 'rgba(90, 70, 50, 0.18)'
  context.lineWidth = 2
  for (let y = top + Math.round(fontSize * 0.3); y < bottom + lineHeight / 2; y += lineHeight) {
    context.beginPath()
    context.moveTo(left, y)
    context.lineTo(left + width, y)
    context.stroke()
  }
  context.fillStyle = INK
  context.textAlign = 'left'
  lines.forEach((line, index) => context.fillText(line, left, top + index * lineHeight))
}

/** Ba lớp sóng chạy ngang ở mép trên (lật ngược) hoặc mép dưới. */
function waves(context: CanvasRenderingContext2D, edge: 'top' | 'bottom'): void {
  const { width, height } = POSTCARD
  context.save()
  if (edge === 'top') {
    // Lật ngược và thấp hơn để không chạm dòng tiêu đề.
    context.scale(1, -0.65)
    context.translate(0, -70)
  } else {
    context.translate(0, height - 70)
  }
  WAVES.forEach((color, layer) => {
    const top = 10 + layer * 18
    context.fillStyle = color
    context.beginPath()
    context.moveTo(0, top)
    for (let x = 0; x < width; x += 125) {
      context.quadraticCurveTo(x + 62, top - 16 + layer * 4, x + 125, top)
    }
    context.lineTo(width, 70)
    context.lineTo(0, 70)
    context.closePath()
    context.fill()
  })
  context.restore()
}

function starfish(context: CanvasRenderingContext2D, x: number, y: number, size: number, angle: number): void {
  context.save()
  context.translate(x, y)
  context.rotate((angle * Math.PI) / 180)
  context.beginPath()
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? size : size * 0.42
    const turn = -Math.PI / 2 + (index * Math.PI) / 5
    context.lineTo(radius * Math.cos(turn), radius * Math.sin(turn))
  }
  context.closePath()
  context.fillStyle = '#ef9a62'
  context.strokeStyle = '#ef9a62'
  context.lineWidth = size * 0.28
  context.lineJoin = 'round'
  context.fill()
  context.stroke()
  context.fillStyle = '#fff1d6'
  for (let index = 0; index < 5; index += 1) {
    const turn = -Math.PI / 2 + (index * 2 * Math.PI) / 5
    context.beginPath()
    context.arc(size * 0.5 * Math.cos(turn), size * 0.5 * Math.sin(turn), size * 0.07, 0, 2 * Math.PI)
    context.fill()
  }
  context.restore()
}

function shell(context: CanvasRenderingContext2D, x: number, y: number, size: number, angle: number): void {
  context.save()
  context.translate(x, y)
  context.rotate((angle * Math.PI) / 180)
  context.fillStyle = '#f4cbbb'
  context.beginPath()
  context.moveTo(0, size * 0.55)
  context.arc(0, size * 0.55, size, Math.PI * 1.15, Math.PI * 1.85)
  context.closePath()
  context.fill()
  context.strokeStyle = '#d98b7a'
  context.lineWidth = size * 0.06
  for (let ray = -2; ray <= 2; ray += 1) {
    const turn = -Math.PI / 2 + ray * 0.24
    context.beginPath()
    context.moveTo(0, size * 0.55)
    context.lineTo(size * 0.9 * Math.cos(turn), size * 0.55 + size * 0.9 * Math.sin(turn))
    context.stroke()
  }
  context.restore()
}

function bubbles(context: CanvasRenderingContext2D, points: [number, number, number][]): void {
  context.fillStyle = 'rgba(249, 246, 233, 0.85)'
  context.strokeStyle = '#79adba'
  context.lineWidth = 2
  for (const [x, y, radius] of points) {
    context.beginPath()
    context.arc(x, y, radius, 0, 2 * Math.PI)
    context.fill()
    context.stroke()
  }
}

function decorations(context: CanvasRenderingContext2D): void {
  // Đặt ở lề, ngoài khung ảnh và khung chữ.
  starfish(context, 50, 112, 28, -12)
  shell(context, 952, 104, 32, 14)
  starfish(context, 954, 1000, 24, 18)
  shell(context, 46, 1010, 26, -10)
  bubbles(context, [
    [500, 668, 9],
    [516, 646, 5],
    [966, 420, 7],
    [34, 440, 6],
  ])
}

export function drawPostcard(context: CanvasRenderingContext2D, input: PostcardInput): void {
  context.fillStyle = PAPER
  context.fillRect(0, 0, POSTCARD.width, POSTCARD.height)
  grain(context)
  waves(context, 'top')
  waves(context, 'bottom')
  context.fillStyle = INK
  context.font = `56px ${HAND}`
  context.textAlign = 'center'
  context.fillText('Dear Little Me', POSTCARD.width / 2, 92)
  polaroid(context, { image: input.child, caption: 'Ảnh lúc nhỏ', x: 270, angle: -3 }, input.stickers)
  polaroid(context, { image: input.now, caption: 'Ảnh hiện tại', x: 730, angle: 3 }, input.stickers)
  letter(context, input.message)
  if (input.stickers) decorations(context)
}

/** Nạp 2 ảnh từ `blob:` URL rồi lưu bưu thiếp PNG xuống máy. */
export async function savePostcard(
  urls: { child: string | null; now: string | null },
  message: string,
  stickers: boolean,
) {
  // Phông viết tay chỉ tải khi trang dùng tới; canvas vẽ trước khi tải xong sẽ ra phông mặc định.
  await document.fonts?.load?.(`36px ${HAND}`).catch(() => [])
  const [child, now] = await Promise.all(
    [urls.child, urls.now].map((url) => (url ? images.loadImage(url) : Promise.resolve(null))),
  )
  await savePng(POSTCARD.fileName, POSTCARD.width, POSTCARD.height, (context) =>
    drawPostcard(context, { child: child ?? null, now: now ?? null, message, stickers }),
  )
}
