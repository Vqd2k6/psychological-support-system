import { monthRange, quarterRange, weekRange, type DateRange } from '@/lib/format'

import type { Filters, PeriodType, ScopeOptions, ScopeType } from './queries'

export const PERIOD_LABEL: Record<PeriodType, string> = {
  WEEK: 'Tuần',
  MONTH: 'Tháng',
  QUARTER: 'Quý',
  CUSTOM: 'Tùy chọn',
}

/** Phạm vi Toàn công ty, kỳ Tuần hoặc Tùy chọn: backend chỉ trả số sử dụng (D49). */
export const RESTRICTED_NOTICE = 'Số liệu về hỗ trợ tâm lý chỉ xem theo Tháng hoặc Quý để bảo vệ riêng tư.'

/** Phòng ban và Khối chỉ xem theo tháng hoặc quý dương lịch, để không trừ các kỳ chồng lấn ra một cá nhân. */
export function periodsFor(scopeType: ScopeType): PeriodType[] {
  return scopeType === 'COMPANY' ? ['WEEK', 'MONTH', 'QUARTER', 'CUSTOM'] : ['MONTH', 'QUARTER']
}

/** Kỳ `type` chứa ngày `day`. Tùy chọn mặc định là 30 ngày tới `day`. */
export function rangeFor(type: PeriodType, day: string): DateRange {
  if (type === 'WEEK') return weekRange(day)
  if (type === 'QUARTER') return quarterRange(day)
  return monthRange(day)
}

/** Giá trị của ô chọn phạm vi: "COMPANY", "GROUP:<id>" hoặc "DEPARTMENT:<id>". */
export function scopeValue(scopeType: ScopeType, scopeId: string | null): string {
  return scopeType === 'COMPANY' ? 'COMPANY' : `${scopeType}:${scopeId ?? ''}`
}

export function parseScope(value: string): { scopeType: ScopeType; scopeId: string | null } {
  const [type, id] = value.split(':')
  if (type === 'GROUP' || type === 'DEPARTMENT') return { scopeType: type, scopeId: id || null }
  return { scopeType: 'COMPANY', scopeId: null }
}

/** Phạm vi rộng nhất được gán: toàn công ty, rồi Khối đầu tiên, rồi Phòng ban đầu tiên. */
export function defaultScope(options: ScopeOptions): { scopeType: ScopeType; scopeId: string | null } | null {
  if (options.company) return { scopeType: 'COMPANY', scopeId: null }
  const group = options.groups[0]
  if (group) return { scopeType: 'GROUP', scopeId: group.id }
  const department = options.departments[0]
  if (department) return { scopeType: 'DEPARTMENT', scopeId: department.id }
  return null
}

export function isAllowed(options: ScopeOptions, scopeType: ScopeType, scopeId: string | null): boolean {
  if (scopeType === 'COMPANY') return options.company
  const list = scopeType === 'GROUP' ? options.groups : options.departments
  return list.some((item) => item.id === scopeId)
}

const PERIODS: readonly PeriodType[] = ['WEEK', 'MONTH', 'QUARTER', 'CUSTOM']

/**
 * Bộ lọc từ search params, sửa về giá trị hợp lệ khi thiếu hoặc sai: phạm vi không được gán thì về phạm vi
 * mặc định; kỳ không hợp với phạm vi thì về Tháng; ngày không khớp kỳ thì tính lại từ `from` (hoặc hôm nay).
 */
export function readFilters(params: URLSearchParams, options: ScopeOptions, today: string): Filters | null {
  const fallback = defaultScope(options)
  if (!fallback) return null
  const parsed = parseScope(params.get('scope') ?? '')
  const scope = isAllowed(options, parsed.scopeType, parsed.scopeId) ? parsed : fallback
  const raw = params.get('period') as PeriodType | null
  const periodType = raw && PERIODS.includes(raw) && periodsFor(scope.scopeType).includes(raw) ? raw : 'MONTH'
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const valid = /^\d{4}-\d{2}-\d{2}$/
  if (periodType === 'CUSTOM') {
    const range = valid.test(from) && valid.test(to) && from <= to ? { from, to } : monthRange(today)
    return { ...scope, periodType, ...range }
  }
  return { ...scope, periodType, ...rangeFor(periodType, valid.test(from) ? from : today) }
}

export function writeFilters(filters: Filters): Record<string, string> {
  return {
    scope: scopeValue(filters.scopeType, filters.scopeId),
    period: filters.periodType,
    from: filters.from,
    to: filters.to,
  }
}
