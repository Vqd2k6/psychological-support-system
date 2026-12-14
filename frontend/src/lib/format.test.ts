import { describe, expect, it } from 'vitest'

import {
  addDays,
  formatDate,
  fromVnLocalInput,
  monthRange,
  quarterRange,
  toVnLocalInput,
  vnToday,
  weekRange,
} from './format'

describe('Giờ Việt Nam', () => {
  it('đổi mốc UTC sang ô datetime-local theo giờ Việt Nam và ngược lại', () => {
    expect(toVnLocalInput('2026-12-14T17:30:00Z')).toBe('2026-12-15T00:30')
    expect(fromVnLocalInput('2026-12-15T00:30')).toBe('2026-12-15T00:30:00+07:00')
    expect(new Date(fromVnLocalInput('2026-12-15T00:30') ?? '').toISOString()).toBe('2026-12-14T17:30:00.000Z')
  })

  it('từ chối giá trị sai dạng', () => {
    expect(fromVnLocalInput('')).toBeNull()
    expect(fromVnLocalInput('15/12/2026 00:30')).toBeNull()
  })

  it('hôm nay tính theo giờ Việt Nam, không theo UTC', () => {
    expect(vnToday(new Date('2026-12-14T18:00:00Z'))).toBe('2026-12-15')
    expect(formatDate('2026-12-15')).toBe('15/12/2026')
  })
})

describe('kỳ thống kê', () => {
  it('tháng, quý, tuần khớp quy tắc của backend', () => {
    expect(monthRange('2026-02-14')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(monthRange('2028-02-03')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(quarterRange('2026-12-14')).toEqual({ from: '2026-10-01', to: '2026-12-31' })
    expect(quarterRange('2026-01-01')).toEqual({ from: '2026-01-01', to: '2026-03-31' })
    // 14/12/2026 là thứ Hai; 20/12/2026 là Chủ Nhật.
    expect(weekRange('2026-12-14')).toEqual({ from: '2026-12-14', to: '2026-12-20' })
    expect(weekRange('2026-12-20')).toEqual({ from: '2026-12-14', to: '2026-12-20' })
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})
