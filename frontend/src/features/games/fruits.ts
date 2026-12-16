/** Trái cây của Sinh tố cảm xúc: tên và màu nước cốt. Hình giấy cắt nằm ở BlendArt.tsx. */
export const FRUITS = [
  { id: 'strawberry', name: 'Dâu', color: '#f07998' },
  { id: 'banana', name: 'Chuối', color: '#f6db79' },
  { id: 'mango', name: 'Xoài', color: '#f7b555' },
  { id: 'pineapple', name: 'Dứa', color: '#f0cf77' },
  { id: 'blueberry', name: 'Việt quất', color: '#9994ce' },
  { id: 'orange', name: 'Cam', color: '#f5a062' },
] as const

export type Fruit = (typeof FRUITS)[number]

export type BowlPiece = {
  key: string
  fruit: Fruit
  addedAtHit: number
}

export const MIN_MASH_HITS = 10
export const HITS_PER_EXTRA_FRUIT = 4

export function targetMashHits(pieceCount: number): number {
  return MIN_MASH_HITS + Math.max(0, pieceCount - 1) * HITS_PER_EXTRA_FRUIT
}

export type BlendRecipe = {
  title: string
  intensity: string
  message: string
  refreshingWish: string
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)]
}

function formatHex(r: number, g: number, b: number): string {
  const channel = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0')
  return `#${channel(r)}${channel(g)}${channel(b)}`
}

function lerpHex(from: string, to: string, ratio: number): string {
  const [r1, g1, b1] = parseHex(from)
  const [r2, g2, b2] = parseHex(to)
  return formatHex(r1 + (r2 - r1) * ratio, g1 + (g2 - g1) * ratio, b1 + (b2 - b1) * ratio)
}

/**
 * Pha màu nước cốt theo đúng tỉ lệ số miếng trái cây trong cối:
 * ví dụ 1 Cam + 5 Việt quất sẽ kéo màu tổng thể chuyển hẳn sang sắc tím.
 */
export function mixSmoothieColors(fruits: readonly Fruit[]): { base: string; stops: [string, string, string] } {
  const first = fruits[0]
  if (!first) return { base: '#e6c89b', stops: ['#e6c89b', '#e6c89b', '#e6c89b'] }

  let rSum = 0
  let gSum = 0
  let bSum = 0
  const counts = new Map<Fruit['id'], { fruit: Fruit; count: number }>()
  for (const fruit of fruits) {
    const [r, g, b] = parseHex(fruit.color)
    rSum += r
    gSum += g
    bSum += b
    const entry = counts.get(fruit.id)
    if (entry) entry.count += 1
    else counts.set(fruit.id, { fruit, count: 1 })
  }

  const total = fruits.length
  const base = formatHex(rSum / total, gSum / total, bSum / total)
  if (counts.size === 1) return { base, stops: [first.color, first.color, first.color] }

  let dominant = first
  let dominantCount = 0
  for (const { fruit, count } of counts.values()) {
    if (count >= dominantCount) {
      dominant = fruit
      dominantCount = count
    }
  }

  const firstCount = counts.get(first.id)?.count ?? 1
  const top = lerpHex(base, first.color, (firstCount / total) * 0.7)
  const bottom = lerpHex(base, dominant.color, (dominantCount / total) * 0.8)
  return { base, stops: [top, base, bottom] }
}

/** Ưu tiên chọn trái chưa có trong ly và chưa trôi trên màn hình để đổi màu sinh tố đa dạng. */
export function pickDriftingFruit(
  pickedIds: ReadonlySet<Fruit['id']>,
  driftingIds: ReadonlySet<Fruit['id']>,
  random: () => number = Math.random,
): Fruit {
  const fresh = FRUITS.filter((fruit) => !pickedIds.has(fruit.id) && !driftingIds.has(fruit.id))
  const distinct = fresh.length > 0 ? fresh : FRUITS.filter((fruit) => !driftingIds.has(fruit.id))
  const pool = distinct.length > 0 ? distinct : FRUITS
  const index = Math.min(pool.length - 1, Math.floor(random() * pool.length))
  return pool[index] ?? FRUITS[0]
}

const SINGLE_TITLES: Record<Fruit['id'], string> = {
  strawberry: 'Dâu Hồng Dịu Dàng',
  banana: 'Chuối Mật Êm Đềm',
  mango: 'Xoài Vàng Nắng Ấm',
  pineapple: 'Dứa Vàng Sảng Khoái',
  blueberry: 'Việt Quất Biển Đêm',
  orange: 'Cam Tươi Rạng Rỡ',
}

const FRUIT_NOTES: Record<Fruit['id'], string> = {
  strawberry: 'Vị dâu chua ngọt nhẹ giúp lòng dịu xuống một nhịp.',
  banana: 'Vị chuối mềm mịn như một khoảng nghỉ êm cho vai và tâm trí.',
  mango: 'Hương xoài chín mang chút nắng ấm cho nửa ngày còn lại.',
  pineapple: 'Chút thanh mát của dứa giúp đầu óc thoáng hơn sau giờ căng thẳng.',
  blueberry: 'Sắc tím dịu của việt quất hợp với một hơi thở thật chậm.',
  orange: 'Vị cam tươi sáng tiếp thêm chút năng lượng nhẹ nhàng cho bạn.',
}

const FRUIT_WISHES: Record<Fruit['id'], string> = {
  strawberry: 'Chúc bạn một ngụm dâu mát rượi, lòng nhẹ như gió biển và nụ cười tươi suốt cả ngày.',
  banana: 'Chúc bạn chút ngọt thanh êm dịu, vai thả lỏng thật sâu và tâm trí an yên trở lại.',
  mango: 'Chúc bạn một ly xoài rực nắng mát lành, đủ tươi tỉnh để bước tiếp nhẹ nhàng.',
  pineapple: 'Chúc bạn làn gió dứa mát lạnh thổi tan căng thẳng, đầu óc sáng trong và sảng khoái.',
  blueberry: 'Chúc bạn chút mát xanh việt quất dịu êm, mọi vội vã chậm lại nhường chỗ cho bình yên.',
  orange: 'Chúc bạn vị cam mọng mát căng tràn sức sống, thêm một ngày thật rạng rỡ và tươi mới.',
}

export function blendIntensity(hits: number, targetHits: number = MIN_MASH_HITS): string {
  if (hits <= 0) return 'Chạm hoặc nhấn Space để dầm'
  const progress = hits / Math.max(1, targetHits)
  if (progress < 0.4) return 'Khuấy nhẹ bình yên'
  if (progress < 0.85) return 'Sánh mịn vừa vặn'
  return 'Đánh bật sảng khoái'
}

/** Tạo tên ly sinh tố, lời nhắn dịu dàng và lời chúc tươi mát từ tổ hợp trái cây và tiến độ dầm. */
export function blendRecipe(
  fruits: readonly Fruit[],
  hasMoodText: boolean,
  hits: number,
  pieces: readonly BowlPiece[] = [],
): BlendRecipe {
  const tally = new Map<Fruit['id'], { fruit: Fruit; count: number; order: number }>()
  const source = pieces.length > 0 ? pieces.map((piece) => piece.fruit) : fruits
  source.forEach((fruit, order) => {
    const entry = tally.get(fruit.id)
    if (entry) entry.count += 1
    else tally.set(fruit.id, { fruit, count: 1, order })
  })
  const ordered = [...tally.values()].sort((a, b) => b.count - a.count || a.order - b.order).map((entry) => entry.fruit)

  const primary = ordered[0]
  let title = 'Ly Biển Dịu Êm'
  if (ordered.length === 1 && primary) {
    title = SINGLE_TITLES[primary.id]
  } else if (ordered.length === 2 || ordered.length === 3) {
    title = `Hòa Ca ${ordered.map((fruit) => fruit.name).join(' · ')}`
  } else if (ordered.length >= 4) {
    title = ordered.length === FRUITS.length ? 'Biển Sáu Mùa Ngọt Lành' : 'Ly San Hô Đa Sắc'
  }

  const targetHits = targetMashHits(Math.max(source.length, 1))
  const intensity = blendIntensity(hits, targetHits)
  const note = primary ? FRUIT_NOTES[primary.id] : ''
  const opening = hasMoodText
    ? 'Những cảm xúc bạn vừa gọi tên đã được gom lại và xay mịn thành một ly riêng cho mình.'
    : 'Từng nhịp tự tay dầm ly sinh tố nhiều màu cũng là một khoảng nghỉ mát lành cho tâm trí.'

  let refreshingWish = 'Chúc bạn một ly sinh tố mát lành — uống vào thấy lòng nhẹ tênh và tươi tỉnh cả ngày!'
  if (ordered.length === FRUITS.length) {
    refreshingWish = 'Chúc bạn ly sinh tố sáu sắc mát lành — uống cạn mệt nhoài, đón trọn hứng khởi tươi mới!'
  } else if (ordered.length >= 3) {
    refreshingWish = 'Chúc bạn ly sinh tố hòa quyện mát lịm — thêm tươi tỉnh, thêm dịu dàng với chính mình hôm nay.'
  } else if (primary) {
    refreshingWish = FRUIT_WISHES[primary.id]
  }

  return {
    title,
    intensity,
    message: `${opening} ${note}`.trim(),
    refreshingWish,
  }
}
