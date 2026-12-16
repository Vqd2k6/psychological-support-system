/** Hình học dùng chung cho tranh rạn san hô và hũ của Khu vườn nhỏ. */

/** Sao biển năm cánh, bo tròn đầu cánh bằng nét viền cùng màu. */
export function starPath(cx: number, cy: number, outer: number, inner: number): string {
  const points = Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 === 0 ? outer : inner
    const angle = -Math.PI / 2 + (index * Math.PI) / 5
    return `${(cx + radius * Math.cos(angle)).toFixed(1)} ${(cy + radius * Math.sin(angle)).toFixed(1)}`
  })
  return `M${points.join('L')}Z`
}

/**
 * Dải sóng nằm ngang của nền rạn, khung 840×330. Hai mép trái phải cùng độ cao `y` để các khu
 * ghép liền nhau; `lift` đổi dáng sóng giữa các khu.
 */
export function wavePath(y: number, lift: number): string {
  return `M0 ${y}C140 ${y - lift} 280 ${y + lift} 420 ${y}S700 ${y - lift} 840 ${y}V330H0Z`
}
