import { addDays, monthRange, type DateRange } from '@/lib/format'

import type { Overview } from './queries'

const number = new Intl.NumberFormat('vi-VN')
const percent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

/**
 * Một tháng trên đường xu hướng; `text` là chữ cho bảng và tooltip. Tháng không vẽ được có `value` là `null`
 * và `gap` là chữ ngắn đặt trên trục: "ẩn" khi số bị che, "—" khi chưa có số liệu.
 */
export type Reading = { value: number; text: string } | { value: null; text: string; gap: 'ẩn' | '—' }

export const NO_DATA: Reading = { value: null, text: '—', gap: '—' }

export const TREND_MONTHS = 6

/** `count` tháng dương lịch liền nhau, cũ trước, tháng cuối chứa ngày `day`. */
export function lastMonths(day: string, count = TREND_MONTHS): DateRange[] {
  const months: DateRange[] = []
  let range = monthRange(day)
  for (let index = 0; index < count; index += 1) {
    months.unshift(range)
    range = monthRange(addDays(range.from, -1))
  }
  return months
}

/** "T7" trên trục, "Tháng 7/2026" trong bảng và tooltip. */
export function monthLabel(from: string, long = false): string {
  const [year, month] = from.split('-')
  return long ? `Tháng ${Number(month)}/${year}` : `T${Number(month)}`
}

/** Số nhân viên dùng trợ lý AI. Số bị che (`<5`, `Ẩn bảo mật`) không vẽ, bảng ghi nguyên nhãn. */
export function aiEmployees(overview: Overview): Reading {
  const value = overview.summary.uniqueAiEmployees
  return typeof value === 'number' ? { value, text: number.format(value) } : { value: null, text: value, gap: 'ẩn' }
}

/**
 * Tỷ lệ hồ sơ "Đang cải thiện" và "Đã ổn định" trên cả dãy tiến triển (phiếu mới nhất mỗi hồ sơ).
 * Dãy có ô bị che thì không biết tổng, nên không tính.
 */
export function improvingRate(overview: Overview): Reading {
  const cells = overview.progressDistributionLatestPerCase
  const counts = new Map<string, number>()
  for (const cell of cells) {
    if (typeof cell.count !== 'number') return { value: null, text: 'Có ô bị ẩn', gap: 'ẩn' }
    counts.set(cell.code, cell.count)
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0)
  if (total === 0) return { value: null, text: 'Chưa có phiếu', gap: '—' }
  const good = (counts.get('IMPROVING') ?? 0) + (counts.get('STABILIZED') ?? 0)
  const value = Math.round((good * 1000) / total) / 10
  return { value, text: `${percent.format(value)}%` }
}

/** Mốc trên cùng của trục: 1, 2, 2,5 hoặc 5 nhân lũy thừa của 10, không nhỏ hơn `floor`. */
export function niceMax(max: number, floor: number): number {
  const target = Math.max(max, floor)
  const power = 10 ** Math.floor(Math.log10(target))
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * power >= target) return step * power
  }
  return 10 * power
}
