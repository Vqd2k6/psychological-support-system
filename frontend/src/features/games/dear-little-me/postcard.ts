/** Bưu thiếp Dear Little Me: 2 khung Polaroid và lá thư viết tay, PNG 1000 × 1100 (FR-GAME-01 bước 4). */

import { savePng, wrapLines } from '@/lib/canvas'

import * as images from '@/lib/image'

export const POSTCARD = { width: 1000, height: 1100, fileName: 'dear-little-me.png' } as const

export const PAPER = '#F4E9D1'
const INK = '#3d2f24'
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
  context.shadowColor = 'rgba(60, 40, 20, 0.18)'
  context.shadowBlur = 14
  context.shadowOffsetY = 6
  context.fillStyle = '#fffdf8'
  context.fillRect(0, 0, FRAME_W, FRAME_H)
  context.shadowColor = 'transparent'
  const inset = (FRAME_W - PHOTO) / 2
  if (frame.image) {
    cover(context, frame.image, inset, inset, PHOTO)
  } else {
    context.fillStyle = '#e8dfcc'
    context.fillRect(inset, inset, PHOTO, PHOTO)
  }
  context.fillStyle = INK
  context.font = `34px ${HAND}`
  context.textAlign = 'center'
  context.fillText(frame.caption, FRAME_W / 2, inset + PHOTO + 62)
  if (stickers) {
    context.fillStyle = 'rgba(226, 190, 120, 0.7)'
    context.translate(FRAME_W / 2, -6)
    context.rotate((-frame.angle * 2 * Math.PI) / 180)
    context.fillRect(-75, -18, 150, 40)
  }
  context.restore()
}

/** Chữ lá thư: thu nhỏ dần tới khi vừa khung, để 600 ký tự vẫn nằm trọn trong bưu thiếp. */
function letter(context: CanvasRenderingContext2D, message: string): void {
  const left = 90
  const width = POSTCARD.width - left * 2
  const top = 720
  const bottom = POSTCARD.height - 50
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

function decorations(context: CanvasRenderingContext2D): void {
  const marks: [string, string, number, number, number][] = [
    ['★', '#e3a33b', 80, 120, 52],
    ['♥', '#e07085', 930, 140, 48],
    ['★', '#e3a33b', 940, 650, 40],
    ['♥', '#e07085', 60, 680, 40],
    ['★', '#d98b5f', 500, 668, 34],
  ]
  for (const [glyph, color, x, y, fontSize] of marks) {
    context.fillStyle = color
    context.font = `${fontSize}px ${HAND}`
    context.textAlign = 'center'
    context.fillText(glyph, x, y)
  }
}

export function drawPostcard(context: CanvasRenderingContext2D, input: PostcardInput): void {
  context.fillStyle = PAPER
  context.fillRect(0, 0, POSTCARD.width, POSTCARD.height)
  grain(context)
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
