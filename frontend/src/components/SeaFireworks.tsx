import { useEffect, useRef } from 'react'

import anchor from '@/assets/seahorses/icons/anchor.webp'
import bubble from '@/assets/seahorses/icons/bubble.webp'
import coral from '@/assets/seahorses/icons/coral.webp'
import fish from '@/assets/seahorses/icons/fish.webp'
import kelp from '@/assets/seahorses/icons/kelp.webp'
import seahorse from '@/assets/seahorses/icons/seahorse.webp'
import shell from '@/assets/seahorses/icons/shell.webp'
import star from '@/assets/seahorses/icons/star.webp'
import { motionReduced } from '@/lib/motion'

/** Icon giấy cắt bay ra khi pháo nổ; cá ngựa xuất hiện nhiều hơn. */
const ICONS = [seahorse, coral, shell, seahorse, star, fish, seahorse, bubble, anchor, kelp, star, coral]

/** Màu kim tuyến giấy, cùng tông với ảnh cảnh biển. Giống nhau ở hai chế độ vì nằm trên mọi nền. */
const SPARKLE_COLORS = ['#f2c94c', '#e8806a', '#7fc8c2', '#fdf3dc', '#f4a6b7']

/** Ngôi sao 4 cánh và chấm tròn bằng SVG, chen giữa các icon cho pháo hoa dày hơn. */
const SPARKLES = [
  (color: string) =>
    `<svg viewBox="0 0 24 24" width="100%" height="100%"><path fill="${color}" stroke="#ffffff" stroke-opacity=".6" stroke-width="1" d="M12 1.5c.9 5.4 2.7 8.2 10.5 10.5-7.8 2.3-9.6 5.1-10.5 10.5-.9-5.4-2.7-8.2-10.5-10.5C9.3 9.7 11.1 6.9 12 1.5Z"/></svg>`,
  (color: string) =>
    `<svg viewBox="0 0 24 24" width="100%" height="100%"><circle cx="12" cy="12" r="9" fill="${color}" stroke="#ffffff" stroke-opacity=".7" stroke-width="2"/><circle cx="8.5" cy="8.5" r="2.5" fill="#ffffff" fill-opacity=".6"/></svg>`,
]

const BURSTS = [
  { delay: 0, x: 0.3, y: 0.32 },
  { delay: 420, x: 0.7, y: 0.26 },
  { delay: 860, x: 0.5, y: 0.38 },
  { delay: 1280, x: 0.18, y: 0.22 },
  { delay: 1280, x: 0.84, y: 0.34 },
]
const RISE_MS = 650
const FALL_MS = 1700
const GRAVITY = 420 // px/s²
/** Thời gian của cả màn pháo hoa, để gọi `onDone`. */
const FIREWORKS_MS = Math.max(...BURSTS.map((burst) => burst.delay)) + RISE_MS + FALL_MS

const random = (min: number, max: number) => min + Math.random() * (max - min)
const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)] as T

function place(layer: HTMLElement, element: HTMLElement, size: number, x: number, y: number) {
  Object.assign(element.style, {
    position: 'absolute',
    left: `${x - size / 2}px`,
    top: `${y - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    opacity: '0',
    willChange: 'transform, opacity',
  })
  layer.append(element)
  return element
}

function iconElement(src: string): HTMLElement {
  const image = document.createElement('img')
  image.src = src
  image.alt = ''
  image.draggable = false
  image.style.objectFit = 'contain'
  image.style.filter = 'drop-shadow(0 2px 2px rgb(0 0 0 / 0.18))'
  return image
}

function sparkleElement(): HTMLElement {
  const span = document.createElement('span')
  span.innerHTML = pick(SPARKLES)(pick(SPARKLE_COLORS))
  return span
}

/** Một quả pháo: bong bóng bay lên rồi nổ thành vòng icon rơi theo trọng lực. */
function launch(layer: HTMLElement, burst: (typeof BURSTS)[number]): Animation[] {
  const width = layer.clientWidth
  const height = layer.clientHeight
  const x = burst.x * width
  const y = burst.y * height
  const animations: Animation[] = []

  const rocket = place(layer, iconElement(bubble), 30, x, height + 20)
  animations.push(
    rocket.animate(
      [
        { transform: 'translate(0, 0) scale(.8)', opacity: 1 },
        { transform: `translate(${random(-14, 14)}px, ${y - height - 20}px) scale(1)`, opacity: 1, offset: 0.92 },
        { transform: `translate(0, ${y - height - 20}px) scale(1.6)`, opacity: 0 },
      ],
      { duration: RISE_MS, delay: burst.delay, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' },
    ),
  )

  const count = Math.round(random(14, 18))
  for (let index = 0; index < count; index++) {
    const isIcon = index % 3 !== 2
    const size = isIcon ? random(48, 72) : random(14, 22)
    const element = place(layer, isIcon ? iconElement(pick(ICONS)) : sparkleElement(), size, x, y)
    const angle = (index / count) * Math.PI * 2 + random(-0.2, 0.2)
    const speed = random(170, 330)
    const vx = Math.cos(angle) * speed
    const vy = Math.sin(angle) * speed - 120
    const spin = random(-260, 260)
    const steps = 14
    const frames: Keyframe[] = []
    for (let step = 0; step <= steps; step++) {
      const progress = step / steps
      const t = (progress * FALL_MS) / 1000
      const scale = progress < 0.12 ? 0.3 + (progress / 0.12) * 0.7 : 1
      frames.push({
        offset: progress,
        transform: `translate(${vx * t}px, ${vy * t + (GRAVITY * t * t) / 2}px) rotate(${spin * t}deg) scale(${scale})`,
        opacity: progress < 0.6 ? 1 : 1 - (progress - 0.6) / 0.4,
      })
    }
    animations.push(
      element.animate(frames, { duration: FALL_MS, delay: burst.delay + RISE_MS, easing: 'linear', fill: 'both' }),
    )
  }
  return animations
}

/**
 * Pháo hoa chúc mừng bằng icon Seahorses (cá ngựa, san hô, vỏ sò, sao biển…) và kim tuyến SVG.
 * Chỉ để trang trí: lớp phủ không nhận chuột, trình đọc màn hình bỏ qua; lời chúc mừng nằm ở chỗ khác.
 * Không chạy khi người dùng giảm chuyển động hoặc trình duyệt không có Web Animations.
 */
export function SeaFireworks({ onDone }: { onDone?: () => void }) {
  const layer = useRef<HTMLDivElement>(null)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  }, [onDone])

  useEffect(() => {
    const element = layer.current
    if (!element || motionReduced() || typeof element.animate !== 'function') {
      done.current?.()
      return
    }
    const animations = BURSTS.flatMap((burst) => launch(element, burst))
    const timer = window.setTimeout(() => done.current?.(), FIREWORKS_MS)
    return () => {
      window.clearTimeout(timer)
      for (const animation of animations) animation.cancel()
      element.replaceChildren()
    }
  }, [])

  return <div ref={layer} aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" />
}
