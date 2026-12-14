import { describe, expect, it } from 'vitest'

import { formatDate, fromVnLocalInput, toVnLocalInput, vnToday } from './format'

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
