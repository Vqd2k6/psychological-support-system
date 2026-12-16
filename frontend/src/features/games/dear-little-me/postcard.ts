/**
 * Bưu thiếp Dear Little Me: 2 khung Polaroid và lá thư viết tay trên giấy cát, viền sóng biển,
 * PNG 1000 × 1100 (FR-GAME-01 bước 4).
 */

import { SEA_ICONS, type SeaIconName } from '@/components/seaIcons'
import { renderPng, wrapLines } from '@/lib/canvas'
import { saveBlob } from '@/lib/download'

import * as images from '@/lib/image'

import { STICKER_SCALE, TAPES, type Decor, type Tape } from './decor'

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
  decor: Decor
  /** Ảnh icon đã nạp của các sticker đang dùng. */
  icons: Partial<Record<SeaIconName, HTMLImageElement>>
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

function polaroid(context: CanvasRenderingContext2D, frame: Frame, tape: Tape): void {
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
  if (tape !== 'none') {
    // Băng keo giấy sọc, màu theo lựa chọn.
    const [stripe, base] = TAPES[tape]
    context.translate(FRAME_W / 2, -6)
    context.rotate((-frame.angle * 2 * Math.PI) / 180)
    context.fillStyle = base
    context.fillRect(-75, -18, 150, 40)
    context.fillStyle = stripe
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

/** Sticker giấy cắt, đặt theo tỷ lệ vị trí trên album, xoay nhẹ như dán tay. */
function stickers(context: CanvasRenderingContext2D, input: PostcardInput): void {
  const size = POSTCARD.width * STICKER_SCALE
  for (const sticker of input.decor.stickers) {
    const image = input.icons[sticker.name]
    if (!image) continue
    context.save()
    context.translate(sticker.x * POSTCARD.width, sticker.y * POSTCARD.height)
    context.rotate((sticker.angle * Math.PI) / 180)
    context.drawImage(image, -size / 2, -size / 2, size, size)
    context.restore()
  }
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
  polaroid(context, { image: input.child, caption: 'Ảnh lúc nhỏ', x: 270, angle: -3 }, input.decor.tape)
  polaroid(context, { image: input.now, caption: 'Ảnh hiện tại', x: 730, angle: 3 }, input.decor.tape)
  letter(context, input.message)
  // Bong bóng nhỏ ở lề, như dải sóng trên album.
  bubbles(context, [
    [500, 668, 9],
    [516, 646, 5],
    [966, 420, 7],
    [34, 440, 6],
  ])
  stickers(context, input)
}

export type PostcardPhotos = { child: string | null; now: string | null }

/** Nạp 2 ảnh từ `blob:` URL và icon của các sticker đang dùng, rồi vẽ bưu thiếp PNG. */
export async function renderPostcard(photos: PostcardPhotos, message: string, decor: Decor): Promise<Blob> {
  // Phông viết tay chỉ tải khi trang dùng tới; canvas vẽ trước khi tải xong sẽ ra phông mặc định.
  await document.fonts?.load?.(`36px ${HAND}`).catch(() => [])
  const [child, now] = await Promise.all(
    [photos.child, photos.now].map((url) => (url ? images.loadImage(url) : Promise.resolve(null))),
  )
  const names = [...new Set(decor.stickers.map((sticker) => sticker.name))]
  const loaded = await Promise.all(names.map((name) => images.loadImage(SEA_ICONS[name])))
  const icons = Object.fromEntries(names.map((name, index) => [name, loaded[index]]))
  return renderPng(POSTCARD.width, POSTCARD.height, (context) =>
    drawPostcard(context, { child: child ?? null, now: now ?? null, message, decor, icons }),
  )
}

/** Lưu bưu thiếp xuống máy. Có sẵn ảnh đã vẽ (từ bản xem trước) thì dùng lại, không vẽ lần nữa. */
export async function savePostcard(photos: PostcardPhotos, message: string, decor: Decor, blob?: Blob) {
  saveBlob(blob ?? (await renderPostcard(photos, message, decor)), POSTCARD.fileName)
}
