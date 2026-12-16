/**
 * Trang trí album Dear Little Me (FR-GAME-01 bước 3): sticker giấy cắt và băng keo.
 * Vị trí sticker tính theo tỷ lệ 0..1 của album, nên dùng chung cho màn hình và bưu thiếp PNG.
 */

import type { SeaIconName } from '@/components/seaIcons'

export type Tape = 'sea' | 'rose' | 'sand' | 'none'

/** Hai màu sọc của băng keo giấy: [sọc đậm, nền nhạt]. */
export const TAPES: Record<Exclude<Tape, 'none'>, readonly [string, string]> = {
  sea: ['rgba(168, 211, 214, 0.85)', 'rgba(214, 236, 236, 0.85)'],
  rose: ['rgba(240, 164, 178, 0.85)', 'rgba(252, 224, 229, 0.85)'],
  sand: ['rgba(238, 196, 92, 0.85)', 'rgba(252, 238, 196, 0.85)'],
}

export const TAPE_CHOICES: { value: Tape; label: string }[] = [
  { value: 'sea', label: 'Xanh biển' },
  { value: 'rose', label: 'Hồng' },
  { value: 'sand', label: 'Vàng cát' },
  { value: 'none', label: 'Không dán' },
]

/** CSS cho băng keo trên màn hình, cùng màu với bản vẽ canvas. */
export function tapeBackground(tape: Exclude<Tape, 'none'>): string {
  const [stripe, base] = TAPES[tape]
  return `repeating-linear-gradient(115deg, ${stripe} 0 8px, ${base} 8px 14px)`
}

export type Sticker = { id: number; name: SeaIconName; x: number; y: number; angle: number }

export type Decor = { tape: Tape; stickers: Sticker[] }

/** Icon dùng làm sticker. Thư, cuộn giấy, vé để lại vì trông giống nút bấm hơn là đồ trang trí. */
export const STICKER_CHOICES: { name: SeaIconName; label: string }[] = [
  { name: 'seahorse', label: 'cá ngựa' },
  { name: 'star', label: 'sao biển' },
  { name: 'shell', label: 'vỏ sò' },
  { name: 'coral', label: 'san hô' },
  { name: 'fish', label: 'cá' },
  { name: 'bubble', label: 'bong bóng' },
  { name: 'kelp', label: 'rong biển' },
  { name: 'anchor', label: 'mỏ neo' },
  { name: 'boat', label: 'thuyền' },
]

export function stickerLabel(name: SeaIconName): string {
  return STICKER_CHOICES.find((choice) => choice.name === name)?.label ?? name
}

export const MAX_STICKERS = 12

/** Kích thước sticker so với bề rộng album/bưu thiếp. */
export const STICKER_SCALE = 0.09

/** Chỗ đặt sticker mới: ở góc, lề và khe giữa 2 khung ảnh, tránh che mặt trong ảnh. */
export const SLOTS: readonly [number, number][] = [
  [0.06, 0.06],
  [0.94, 0.06],
  [0.5, 0.07],
  [0.05, 0.42],
  [0.95, 0.42],
  [0.5, 0.36],
  [0.08, 0.92],
  [0.92, 0.92],
  [0.06, 0.64],
  [0.94, 0.64],
  [0.28, 0.6],
  [0.72, 0.6],
]

const ANGLES = [-12, 10, -6, 14, -9, 7, -14, 5, 12, -4, 9, -10]

const clamp = (value: number) => Math.min(0.97, Math.max(0.03, value))

/** Đưa vị trí về trong album, để sticker không bị cắt mất ở mép. */
export function within(x: number, y: number): { x: number; y: number } {
  return { x: clamp(x), y: clamp(y) }
}

const taken = (stickers: Sticker[], [x, y]: readonly [number, number]) =>
  stickers.some((sticker) => Math.hypot(sticker.x - x, sticker.y - y) < 0.05)

/** Chỗ trống đầu tiên trong `SLOTS`; hết chỗ thì xếp lệch dần từ chỗ đầu. */
export function nextSlot(stickers: Sticker[]): { x: number; y: number } {
  const free = SLOTS.find((slot) => !taken(stickers, slot))
  if (free) return { x: free[0], y: free[1] }
  const [x, y] = SLOTS[stickers.length % SLOTS.length] ?? [0.5, 0.5]
  return within(x + 0.04, y + 0.04)
}

/** Thêm một sticker vào chỗ trống kế tiếp. Không làm gì khi đã đủ `MAX_STICKERS`. */
export function addSticker(decor: Decor, name: SeaIconName): Decor {
  if (decor.stickers.length >= MAX_STICKERS) return decor
  const id = Math.max(0, ...decor.stickers.map((sticker) => sticker.id)) + 1
  const angle = ANGLES[id % ANGLES.length] ?? 0
  return { ...decor, stickers: [...decor.stickers, { id, name, angle, ...nextSlot(decor.stickers) }] }
}

/** Bộ trang trí mẫu: băng keo xanh biển, sao biển góc trái và vỏ sò góc phải. */
export function defaultDecor(): Decor {
  return {
    tape: 'sea',
    stickers: [
      { id: 1, name: 'star', x: 0.06, y: 0.06, angle: -12 },
      { id: 2, name: 'shell', x: 0.94, y: 0.06, angle: 12 },
    ],
  }
}

export const EMPTY_DECOR: Decor = { tape: 'none', stickers: [] }
