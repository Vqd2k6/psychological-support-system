/**
 * Hình học của rạn trong Khu vườn bí mật (D51). Rạn là một dải ngang gồm nhiều khu, mỗi khu rộng
 * bằng khung nhìn. Vị trí hoa lưu theo phần 0..1: `x` của cả dải, `y` của lớp đáy cát nơi hoa mọc.
 */

export const ZONES = ['Rạn san hô', 'Rừng rong biển', 'Bãi cát vàng', 'Hang đá ngầm'] as const

export type Spot = { x: number; y: number }

/** Lớp đáy cát, theo phần chiều cao của rạn: tâm bông ở `y = 0` nằm ở 50%, `y = 1` ở 82%. */
const BAND_TOP = 0.5
const BAND_BOTTOM = 0.82
/** Chiều cao bông, theo phần chiều cao của rạn, trước khi tính độ sâu. */
const FLOWER_HEIGHT = 0.24
/** Tới gần mép khung chừng này (px) khi kéo thì rạn cuộn sang khu bên cạnh. */
const EDGE = 48

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const round = (value: number) => Math.round(value * 1000) / 1000

/** Vị trí và cỡ của một bông trên dải rạn (phần trăm). Bông ở thấp gần người xem hơn nên to hơn. */
export function placement({ x, y }: Spot) {
  const depth = 0.85 + y * 0.3
  return {
    left: `${x * 100}%`,
    top: `${(BAND_TOP + y * (BAND_BOTTOM - BAND_TOP)) * 100}%`,
    height: `${FLOWER_HEIGHT * depth * 100}%`,
    zIndex: 10 + Math.round(y * 20),
  }
}

/** Cỡ bông (px) khi kéo từ khay, khớp với cỡ bông trên rạn. */
export function flowerSize(strip: HTMLElement | null): number {
  return Math.max(48, (strip?.getBoundingClientRect().height ?? 0) * FLOWER_HEIGHT)
}

/** Chỗ thả trên rạn, hoặc `null` khi thả ngoài phần rạn đang thấy. */
export function dropSpot(
  frame: HTMLElement | null,
  strip: HTMLElement | null,
  clientX: number,
  clientY: number,
): Spot | null {
  const view = frame?.getBoundingClientRect()
  const box = strip?.getBoundingClientRect()
  if (!view || !box || box.width === 0 || box.height === 0) return null
  if (clientX < view.left || clientX > view.right || clientY < view.top || clientY > view.bottom) return null
  const top = (clientY - box.top) / box.height
  return {
    x: round(clamp((clientX - box.left) / box.width)),
    y: round(clamp((top - BAND_TOP) / (BAND_BOTTOM - BAND_TOP))),
  }
}

export function zoneOf(x: number): number {
  return Math.min(ZONES.length - 1, Math.floor(x * ZONES.length))
}

/** Khu đang hiện trong khung. */
export function visibleZone(frame: HTMLElement | null): number {
  if (!frame || frame.clientWidth === 0) return 0
  return Math.min(ZONES.length - 1, Math.max(0, Math.round(frame.scrollLeft / frame.clientWidth)))
}

/** Kéo tới sát mép khung thì trả khu bên cạnh cần cuộn tới, không thì `null`. */
export function edgeZone(frame: HTMLElement | null, clientX: number): number | null {
  const view = frame?.getBoundingClientRect()
  if (!view) return null
  const zone = visibleZone(frame)
  if (clientX < view.left + EDGE && zone > 0) return zone - 1
  if (clientX > view.right - EDGE && zone < ZONES.length - 1) return zone + 1
  return null
}

/** Ưu tiên giữa khu, rồi ra hai bên. */
const SPOTS_X = [0.5, 0.33, 0.67, 0.18, 0.82]
const SPOTS_Y = [0.5, 0.15, 0.85]

/** Chỗ trống nhất trong một khu, cho người trồng bằng nút bấm hoặc bàn phím. */
export function freeSpot(flowers: readonly Spot[], zone: number): Spot {
  let best: Spot = { x: (zone + SPOTS_X[0]!) / ZONES.length, y: SPOTS_Y[0]! }
  let bestDistance = -1
  for (const y of SPOTS_Y) {
    for (const offset of SPOTS_X) {
      const spot = { x: (zone + offset) / ZONES.length, y }
      // Khoảng cách tính theo bề ngang một khu, chiều dọc của lớp cát thấp hơn nhiều.
      const distance = Math.min(
        Infinity,
        ...flowers.map((flower) => Math.hypot((flower.x - spot.x) * ZONES.length, (flower.y - spot.y) * 0.4)),
      )
      if (distance > bestDistance) {
        best = spot
        bestDistance = distance
      }
    }
  }
  return { x: round(best.x), y: best.y }
}
