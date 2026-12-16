import { CANVAS_FONT, savePng, wrapLines } from '@/lib/canvas'

import { drawAvatar, type Avatar } from './avatars'

export const MIN_BUBBLE_SIZE = 6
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

const CX = 50
const CY = 50
const MAX_BUBBLE_SIZE = 18.6
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

type Placed = { x: number; y: number; r: number }

const layoutCache = new Map<number, { x: number; y: number; size: number }[]>()

function fract(value: number): number {
  return value - Math.floor(value)
}

/** Dao động tất định trong [-1, 1] dựa trên tỉ lệ vàng & hằng số dẻo để bố cục hữu cơ nhưng không ngẫu nhiên rời rạc. */
function quasirandom(index: number, seed: number): number {
  return fract((index + 1) * 0.6180339887498949 + seed * 0.7548776662466927) * 2 - 1
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function angleDiff(a: number, b: number): number {
  const diff = Math.abs((a - b) % (2 * Math.PI))
  return diff > Math.PI ? 2 * Math.PI - diff : diff
}

/** Giao điểm đặt hình tròn bán kính `r` tiếp xúc đồng thời 2 hình tròn tâm `(x, y)` cho trước. */
function tangentTwoCircles(
  ax: number,
  ay: number,
  ra: number,
  bx: number,
  by: number,
  rb: number,
  r: number,
  gap: number,
): { x: number; y: number }[] {
  const da = ra + r + gap
  const db = rb + r + gap
  const dx = bx - ax
  const dy = by - ay
  const dist = Math.hypot(dx, dy)
  if (dist < 1e-5 || dist > da + db || dist < Math.abs(da - db)) return []

  const along = (da * da - db * db + dist * dist) / (2 * dist)
  const heightSq = da * da - along * along
  if (heightSq < 0) return []
  const height = Math.sqrt(heightSq)
  const px = ax + (along * dx) / dist
  const py = ay + (along * dy) / dist
  const nx = -dy / dist
  const ny = dx / dist
  if (height < 1e-4) return [{ x: px, y: py }]
  return [
    { x: px + height * nx, y: py + height * ny },
    { x: px - height * nx, y: py - height * ny },
  ]
}

/** Giao điểm đặt hình tròn bán kính `r` chạm hình `a` và nằm trên vòng tròn bán kính `ringR` quanh tâm bản đồ. */
function tangentCircleRing(a: Placed, ringR: number, r: number, gap: number): { x: number; y: number }[] {
  const da = a.r + r + gap
  const dx = a.x - CX
  const dy = a.y - CY
  const dist = Math.hypot(dx, dy)
  if (dist < 1e-5 || dist > da + ringR || dist < Math.abs(ringR - da)) return []

  const along = (ringR * ringR - da * da + dist * dist) / (2 * dist)
  const heightSq = ringR * ringR - along * along
  if (heightSq < 0) return []
  const height = Math.sqrt(heightSq)
  const px = CX + (along * dx) / dist
  const py = CY + (along * dy) / dist
  const nx = -dy / dist
  const ny = dx / dist
  if (height < 1e-4) return [{ x: px, y: py }]
  return [
    { x: px + height * nx, y: py + height * ny },
    { x: px - height * nx, y: py - height * ny },
  ]
}

/** Tính đường kính từng bong bóng theo thứ tự ngoài to -> trong nhỏ, khớp ngân sách diện tích vành khuyên. */
function solveSizes(total: number, innerEdge: number, outerEdge: number): number[] {
  const annulusArea = Math.PI * (outerEdge * outerEdge - innerEdge * innerEdge)
  const coverage = Math.min(0.67, 0.46 + 0.21 * (total / (total + 28)))
  const targetArea = annulusArea * coverage
  // Mức thu nhỏ từ lớp ngoài vào lớp trong (~1.8x–2.0x ở mật độ vừa, dịu hơn khi chỉ có vài bong bóng).
  const innerTaper = total <= 1 ? 1 : 0.42 + 0.34 * Math.exp(-total / 7)
  const modulations = Array.from({ length: total }, (_, i) => 1 + 0.08 * quasirandom(i, 1))

  const build = (outerScale: number): number[] =>
    Array.from({ length: total }, (_, i) => {
      const rank = total <= 1 ? 0 : i / (total - 1)
      const base = outerScale * (1 - (1 - innerTaper) * Math.pow(rank, 0.84))
      return clamp(base * modulations[i]!, MIN_BUBBLE_SIZE, MAX_BUBBLE_SIZE)
    })

  let lo = MIN_BUBBLE_SIZE
  let hi = MAX_BUBBLE_SIZE
  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) / 2
    const candidate = build(mid)
    const area = candidate.reduce((sum, size) => sum + Math.PI * (size / 2) ** 2, 0)
    if (area <= targetArea) lo = mid
    else hi = mid
  }
  return build(lo)
}

function clampToAnnulus(item: Placed, innerEdge: number, outerEdge: number): void {
  const minR = innerEdge + item.r
  const maxR = Math.max(minR, outerEdge - item.r)
  const dx = item.x - CX
  const dy = item.y - CY
  const dist = Math.hypot(dx, dy)
  if (dist < 1e-5) {
    item.x = CX
    item.y = CY - (minR + maxR) / 2
    return
  }
  const clamped = clamp(dist, minR, maxR)
  if (clamped !== dist) {
    item.x = CX + (dx / dist) * clamped
    item.y = CY + (dy / dist) * clamped
  }
}

function relaxBubbles(
  items: Placed[],
  innerEdge: number,
  outerEdge: number,
  gap: number,
  passes: number,
  hardMinGap = 0,
): void {
  for (let pass = 0; pass < passes; pass++) {
    let maxOverlap = 0
    for (let i = 0; i < items.length; i++) {
      const a = items[i]!
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j]!
        const dx = b.x - a.x
        const dy = b.y - a.y
        const minDist = a.r + b.r + gap
        const dist = Math.hypot(dx, dy)
        if (dist < minDist) {
          const overlap = minDist - dist
          if (overlap > maxOverlap) maxOverlap = overlap
          const nx = dist > 1e-5 ? dx / dist : Math.cos(i + j)
          const ny = dist > 1e-5 ? dy / dist : Math.sin(i + j)
          // Bong bóng lớn phía ngoài dịch ít hơn để giữ khung ngoài ổn định.
          const totalR = a.r + b.r
          const moveA = (b.r / totalR) * overlap * 0.52
          const moveB = (a.r / totalR) * overlap * 0.52
          a.x -= nx * moveA
          a.y -= ny * moveA
          b.x += nx * moveB
          b.y += ny * moveB
        }
      }
      clampToAnnulus(a, innerEdge, outerEdge)
    }
    if (hardMinGap === 0 && gap === 0 && maxOverlap < 1e-6) break
  }
}

function packBubbles(total: number): { x: number; y: number; size: number }[] {
  const cached = layoutCache.get(total)
  if (cached) return cached

  const denseMode = total >= 115
  const innerEdge = denseMode ? 12.2 : 12.6
  const fullOuter = denseMode ? 49.65 : 49.3
  const outerEdge = total < 12 ? 35 + (fullOuter - 35) * (total / 12) : fullOuter
  const gap = clamp(1.0 - (total / 145) * 0.96, denseMode ? 0.02 : 0.14, 1.0)

  const sizes = solveSizes(total, innerEdge, outerEdge)
  const avgOuter = sizes.slice(0, Math.min(4, total)).reduce((sum, s) => sum + s, 0) / Math.max(1, Math.min(4, total))
  const outerTrack = Math.max(innerEdge + avgOuter / 2, outerEdge - avgOuter / 2)
  const outerRingCap = Math.max(3, Math.floor((2 * Math.PI * outerTrack) / (avgOuter + gap * 1.1)))
  // Bảo đảm kể cả khi ít bong bóng (3–20), luôn có một phần lớp trong nhỏ hơn lùi vào gần nhân vật.
  const outerCount =
    total <= 1
      ? total
      : Math.min(outerRingCap, Math.max(2, Math.round(total * 0.62)), total - Math.max(1, Math.floor(total * 0.25)))
  const placed: Placed[] = []
  const wobbleSpan = clamp(1.8 * (1 - total / 110), 0, 1.8)

  for (let i = 0; i < total; i++) {
    const r = sizes[i]! / 2
    const minR = innerEdge + r
    const maxR = Math.max(minR, outerEdge - r)
    const isOuterTier = i < outerCount
    const rank = total <= 1 ? 0 : i / (total - 1)
    const innerRank = total <= outerCount ? 0 : (i - outerCount + 0.5) / (total - outerCount)
    const wobble = (0.5 + 0.5 * quasirandom(i, 3)) * wobbleSpan
    // Lớp ngoài giữ sát vùng nước sâu với dao động nhẹ; lớp giữa & trong phân bố theo tỉ lệ diện tích vành khăn (căn bậc hai) để phủ đều, không dồn chật ở lõi.
    const outerTarget = clamp(maxR - wobble, minR, maxR)
    const innerStart = Math.max(minR, maxR - avgOuter * 0.68)
    const targetR = isOuterTier
      ? outerTarget
      : clamp(
          Math.sqrt(innerStart * innerStart - innerRank * Math.max(0, innerStart * innerStart - minR * minR)),
          minR,
          maxR,
        )
    const jitterAngle = isOuterTier ? 0.12 : 0.2
    const prefAngle = i * GOLDEN_ANGLE + quasirandom(i, 2) * jitterAngle - Math.PI / 2

    const candidates: { x: number; y: number }[] = []

    // 1) Tia góc vàng & tia lân cận quanh mục tiêu bán kính
    for (const angOffset of [0, 0.2, -0.2, 0.45, -0.45, 0.9, -0.9]) {
      const a = prefAngle + angOffset
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      for (const radialStep of [0, -0.35, 0.35, -0.7, 0.7]) {
        const rr = clamp(targetR + radialStep * (r * 1.1 + 1.2), minR, maxR)
        candidates.push({ x: CX + cos * rr, y: CY + sin * rr })
      }
    }

    // 2) Khe tiếp xúc với vòng ngoài (cho lớp ngoài) hoặc vòng mục tiêu / rìa nhân vật (cho lớp trong)
    for (let j = 0; j < placed.length; j++) {
      const a = placed[j]!
      if (isOuterTier) {
        for (const pt of tangentCircleRing(a, outerTarget, r, gap)) {
          candidates.push(pt)
        }
      } else {
        for (const pt of tangentCircleRing(a, targetR, r, gap)) {
          candidates.push(pt)
        }
        if (innerRank > 0.4) {
          for (const pt of tangentCircleRing(a, minR, r, gap)) {
            candidates.push(pt)
          }
        }
      }
    }

    // 3) Khe tiếp xúc đôi giữa 2 bong bóng đã đặt gần nhau (Apollonian pockets)
    for (let j = 0; j < placed.length; j++) {
      const a = placed[j]!
      for (let k = j + 1; k < placed.length; k++) {
        const b = placed[k]!
        if (Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r + 2 * r + 2 * gap + 0.6) continue
        for (const pt of tangentTwoCircles(a.x, a.y, a.r, b.x, b.y, b.r, r, gap)) {
          candidates.push(pt)
        }
      }
    }

    // 4) Quét lưới đều quanh bản đồ cho lớp trong/giữa để không bỏ sót khe hở ở bất kỳ góc nào
    if (total >= 20 && !isOuterTier) {
      const ringSteps = 6
      const angSteps = 24
      for (let rs = 0; rs <= ringSteps; rs++) {
        const rr = minR + ((maxR - minR) * rs) / ringSteps
        for (let as = 0; as < angSteps; as++) {
          const ang = prefAngle + (as * 2 * Math.PI) / angSteps
          candidates.push({ x: CX + Math.cos(ang) * rr, y: CY + Math.sin(ang) * rr })
        }
      }
    }

    let best = candidates[0]!
    let bestScore = Infinity

    for (const pt of candidates) {
      const dx = pt.x - CX
      const dy = pt.y - CY
      const radDist = Math.hypot(dx, dy)
      if (radDist < minR - 1e-4 || radDist > maxR + 1e-4) continue

      let overlapPenalty = 0
      let touchNeighbors = 0
      for (let j = 0; j < placed.length; j++) {
        const other = placed[j]!
        const d = Math.hypot(pt.x - other.x, pt.y - other.y)
        const need = r + other.r + gap
        if (d < need) overlapPenalty += need - d
        else if (d <= need + 1.4) touchNeighbors += 1
      }

      const ang = Math.atan2(dy, dx)
      const radialCost = Math.abs(radDist - targetR) * (isOuterTier ? 1.5 : total < 24 ? 1.15 : 0.65)
      // Chỉ ngăn bong bóng nhỏ lọt ra sát vành ngoài cùng vốn dành cho lớp lớn; bên trong vành giữa cho phép lấp kín mọi khe trống.
      const rimFloor = outerEdge - avgOuter * 0.68
      const outerLeakPenalty = !isOuterTier && rank > 0.55 && radDist > rimFloor ? (radDist - rimFloor) * 6 : 0
      const outwardBias = isOuterTier ? (maxR - radDist) * 0.25 : (maxR - radDist) * 0.08
      const sectorWeight = isOuterTier ? 2.4 : total < 24 ? 2.8 : total >= 50 ? 0.72 : 0.35
      const sectorCost = angleDiff(ang, prefAngle) * sectorWeight
      const pocketWeight = total < 24 ? 0.65 : isOuterTier ? 1.8 : total >= 50 ? 1.15 : 2.5
      const pocketBonus = Math.min(2, touchNeighbors) * (i < 3 ? 0.2 : pocketWeight)
      const score = overlapPenalty * 1000 + radialCost + outerLeakPenalty + outwardBias + sectorCost - pocketBonus

      if (score < bestScore) {
        bestScore = score
        best = pt
      }
    }

    const next: Placed = { x: best.x, y: best.y, r }
    clampToAnnulus(next, innerEdge, outerEdge)
    placed.push(next)
  }

  // Nén nhẹ & tách hết mọi chồng lấn còn sót lại.
  relaxBubbles(placed, innerEdge, outerEdge, gap, total > 100 ? 110 : 50, gap)
  relaxBubbles(placed, 12.15, 49.85, 0, total > 100 ? 220 : 60, 0)

  const result = placed.map((item) => ({ x: item.x, y: item.y, size: item.r * 2 }))
  if (layoutCache.size > 64) layoutCache.clear()
  layoutCache.set(total, result)
  return result
}

/**
 * Vị trí theo phần trăm của bản đồ:
 * - Xếp hữu cơ theo góc vàng kết hợp tìm khe tiếp xúc ("hỗn loạn có quy luật"), ngoài to hơn trong.
 * - Khi thêm nhiều bong bóng, lớp vừa/nhỏ tự thu gọn vừa phải và chèn khít vào các khe trống không đè nhau.
 */
export function bubbleLayout(index: number, total = 12): { x: number; y: number; size: number } {
  const safeTotal = Math.max(1, total, index + 1)
  const layout = packBubbles(safeTotal)
  return layout[clamp(index, 0, layout.length - 1)]!
}

function fitBubbleLines(
  context: CanvasRenderingContext2D,
  label: string,
  maxBox: number,
  initialSize: number,
): { fontSize: number; lines: string[] } {
  const measure = (size: number) => {
    context.font = `700 ${size}px ${CANVAS_FONT}`
    return wrapLines((text) => context.measureText(text).width, label, maxBox)
  }
  let fontSize = initialSize
  let lines = measure(fontSize)
  while (fontSize > 7 && lines.length * fontSize * 1.15 > maxBox) {
    fontSize -= 1
    lines = measure(fontSize)
  }
  return { fontSize, lines }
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
      const { x, y, size } = bubbleLayout(index, bubbles.length)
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
      const initialFont = Math.max(8, Math.round(radius * 0.32))
      const { fontSize, lines } = fitBubbleLines(context, bubble.label, radius * 1.68, initialFont)
      context.font = `700 ${fontSize}px ${CANVAS_FONT}`
      lines.forEach((line, row) => {
        context.fillText(line, bubbleX, bubbleY + (row - (lines.length - 1) / 2) * fontSize * 1.15)
      })
    })

    context.fillStyle = '#023b55'
    context.font = `700 30px ${CANVAS_FONT}`
    context.fillText(name, WIDTH / 2, 945)
  })
}
