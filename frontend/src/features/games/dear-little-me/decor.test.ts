import { describe, expect, it } from 'vitest'

import { MAX_STICKERS, SLOTS, addSticker, addStickerAt, defaultDecor, nextSlot, within, type Decor } from './decor'

describe('trang trí Dear Little Me', () => {
  it('sticker mới vào chỗ trống, không chồng lên sticker đã dán', () => {
    let decor: Decor = defaultDecor()
    // Bộ mẫu đã chiếm 2 chỗ đầu.
    expect(nextSlot(decor.stickers)).toEqual({ x: SLOTS[2]?.[0], y: SLOTS[2]?.[1] })
    decor = addSticker(decor, 'fish')
    decor = addSticker(decor, 'coral')
    const places = decor.stickers.map((sticker) => `${sticker.x},${sticker.y}`)
    expect(new Set(places).size).toBe(places.length)
    expect(new Set(decor.stickers.map((sticker) => sticker.id)).size).toBe(4)
  })

  it('không vượt quá giới hạn sticker và không ra ngoài album', () => {
    let decor: Decor = { tape: 'none', stickers: [] }
    for (let index = 0; index < MAX_STICKERS + 3; index += 1) decor = addSticker(decor, 'star')
    expect(decor.stickers).toHaveLength(MAX_STICKERS)
    expect(within(-1, 2)).toEqual({ x: 0.03, y: 0.97 })
  })

  it('thả sticker vào đúng chỗ, kéo về trong thiệp nếu sát mép', () => {
    const decor = addStickerAt({ tape: 'sea', stickers: [] }, 'kelp', { x: 1.2, y: 0.4 })
    expect(decor.stickers).toEqual([expect.objectContaining({ name: 'kelp', x: 0.97, y: 0.4 })])
  })
})
