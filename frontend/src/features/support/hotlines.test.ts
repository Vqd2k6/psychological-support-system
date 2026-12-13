import { describe, expect, it } from 'vitest'

import { safeExternalUrl, telHref } from './hotlines'

describe('Đường dây nóng', () => {
  it('chuẩn hóa số gọi', () => {
    expect(telHref('096 306 1414')).toBe('tel:0963061414')
    expect(telHref('+84 96.306.1414')).toBe('tel:+84963061414')
  })

  it('chỉ mở link http(s)', () => {
    expect(safeExternalUrl('https://duongdaynongngaymai.vn')).toBe('https://duongdaynongngaymai.vn/')
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull()
    expect(safeExternalUrl('khong phai url')).toBeNull()
    expect(safeExternalUrl(null)).toBeNull()
  })
})
