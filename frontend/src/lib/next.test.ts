import { describe, expect, it } from 'vitest'

import { loginPath, safeNext } from './next'

describe('safeNext', () => {
  it('nhận đường dẫn trong cổng của chính vai trò, giữ query và hash', () => {
    expect(safeNext('/employee/chat', 'EMPLOYEE')).toBe('/employee/chat')
    expect(safeNext('/admin/users?q=an#top', 'ADMIN')).toBe('/admin/users?q=an#top')
    expect(safeNext('/manager', 'MANAGER')).toBe('/manager')
  })

  it.each([
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    'https://evil.example/employee',
    'javascript:alert(1)',
    'employee/chat',
    '',
  ])('từ chối đường dẫn ra ngoài hoặc không hợp lệ: %j', (raw) => {
    expect(safeNext(raw, 'EMPLOYEE')).toBeNull()
  })

  it('từ chối cổng của vai trò khác và tiền tố gần giống', () => {
    expect(safeNext('/admin/users', 'EMPLOYEE')).toBeNull()
    expect(safeNext('/employeex', 'EMPLOYEE')).toBeNull()
    expect(safeNext(null, 'EMPLOYEE')).toBeNull()
  })

  it('mã hóa đường dẫn quay lại', () => {
    expect(loginPath('/employee/chat?x=1')).toBe('/login?next=%2Femployee%2Fchat%3Fx%3D1')
    expect(loginPath()).toBe('/login')
  })
})
