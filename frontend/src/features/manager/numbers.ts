import type { MaskedCount } from './queries'

const number = new Intl.NumberFormat('vi-VN')
const percent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

/** Số đã che (`"<5"`, `"Ẩn bảo mật"`) giữ nguyên chữ; số thật định dạng kiểu Việt Nam; không có số thì "—". */
export function formatCount(value: MaskedCount | null): string {
  if (value === null) return '—'
  return typeof value === 'number' ? number.format(value) : value
}

export function formatPercent(value: number | null | undefined): string | null {
  return value === null || value === undefined ? null : `${percent.format(value)}%`
}

/** "+12% so với kỳ trước", "−5% so với kỳ trước"; không có số thì không hiện. */
export function formatChange(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null
  const sign = value > 0 ? '+' : value < 0 ? '−' : '±'
  return `${sign}${percent.format(Math.abs(value))}% so với kỳ trước`
}
