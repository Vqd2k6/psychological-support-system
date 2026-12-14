/** Năm nhân vật vẽ bằng hình bầu dục và đa giác, dùng chung cho SVG trên trang và Canvas khi lưu ảnh. */

export type Shape =
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: string }
  | { kind: 'polygon'; points: [number, number][]; fill: string }

export type Avatar = { name: string; shapes: Shape[] }

const DARK = '#3b302b'

function ellipse(cx: number, cy: number, rx: number, ry: number, fill: string): Shape {
  return { kind: 'ellipse', cx, cy, rx, ry, fill }
}

function polygon(fill: string, ...points: [number, number][]): Shape {
  return { kind: 'polygon', points, fill }
}

/** Mắt, má và mũi giống nhau ở mọi nhân vật, trong khung 100×100. */
const FACE: Shape[] = [
  ellipse(37, 54, 4, 5, DARK),
  ellipse(63, 54, 4, 5, DARK),
  ellipse(28, 66, 6, 4, '#f5a9b8'),
  ellipse(72, 66, 6, 4, '#f5a9b8'),
  ellipse(50, 64, 4, 3, DARK),
]

export const AVATARS: Avatar[] = [
  {
    name: 'Mèo',
    shapes: [
      polygon('#f2b36b', [16, 44], [20, 6], [46, 24]),
      polygon('#f2b36b', [84, 44], [80, 6], [54, 24]),
      ellipse(50, 58, 38, 34, '#f8c98c'),
      ...FACE,
    ],
  },
  {
    name: 'Gấu',
    shapes: [
      ellipse(22, 28, 14, 14, '#a97c5b'),
      ellipse(78, 28, 14, 14, '#a97c5b'),
      ellipse(50, 58, 38, 35, '#c59a76'),
      ellipse(50, 68, 17, 13, '#f1ddc6'),
      ...FACE,
    ],
  },
  {
    name: 'Thỏ',
    shapes: [
      ellipse(34, 22, 10, 22, '#f4ede8'),
      ellipse(66, 22, 10, 22, '#f4ede8'),
      ellipse(34, 22, 4, 15, '#f5c6d2'),
      ellipse(66, 22, 4, 15, '#f5c6d2'),
      ellipse(50, 61, 36, 32, '#f4ede8'),
      ...FACE,
    ],
  },
  {
    name: 'Cáo',
    shapes: [
      polygon('#e07a3f', [14, 48], [14, 8], [44, 26]),
      polygon('#e07a3f', [86, 48], [86, 8], [56, 26]),
      ellipse(50, 58, 38, 33, '#ee8f4f'),
      polygon('#fdf3ea', [16, 62], [50, 56], [84, 62], [50, 91]),
      ...FACE,
    ],
  },
  {
    name: 'Gấu trúc',
    shapes: [
      ellipse(21, 27, 14, 14, DARK),
      ellipse(79, 27, 14, 14, DARK),
      ellipse(50, 58, 38, 35, '#f7f5f0'),
      ellipse(36, 54, 11, 13, '#5a4f49'),
      ellipse(64, 54, 11, 13, '#5a4f49'),
      ellipse(36, 54, 4, 5, '#ffffff'),
      ellipse(64, 54, 4, 5, '#ffffff'),
      ellipse(28, 70, 6, 4, '#f5a9b8'),
      ellipse(72, 70, 6, 4, '#f5a9b8'),
      ellipse(50, 67, 5, 4, DARK),
    ],
  },
]

export function drawAvatar(context: CanvasRenderingContext2D, avatar: Avatar, x: number, y: number, size: number) {
  const scale = size / 100
  for (const shape of avatar.shapes) {
    context.fillStyle = shape.fill
    context.beginPath()
    if (shape.kind === 'ellipse') {
      context.ellipse(x + shape.cx * scale, y + shape.cy * scale, shape.rx * scale, shape.ry * scale, 0, 0, 2 * Math.PI)
    } else {
      shape.points.forEach(([px, py], index) => {
        if (index === 0) context.moveTo(x + px * scale, y + py * scale)
        else context.lineTo(x + px * scale, y + py * scale)
      })
      context.closePath()
    }
    context.fill()
  }
}
