import { describe, expect, it } from 'vitest'

import { createQueryClient } from '@/lib/query'
import { json, mockApi, profile, signedOut } from '@/test/utils'

import { requireRole } from './session'

function args(path: string) {
  return { request: new Request(`http://localhost${path}`), params: {}, context: {} } as Parameters<
    ReturnType<typeof requireRole>
  >[0]
}

async function redirectOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise
  } catch (thrown) {
    if (thrown instanceof Response) return thrown.headers.get('Location')
    throw thrown
  }
  return null
}

describe('requireRole', () => {
  it('chưa đăng nhập thì về trang đăng nhập, nhớ trang đang mở', async () => {
    mockApi({ 'GET /me': signedOut })
    const loader = requireRole(createQueryClient(), 'EMPLOYEE')

    expect(await redirectOf(loader(args('/employee/chat?tab=1')))).toBe('/login?next=%2Femployee%2Fchat%3Ftab%3D1')
  })

  it('sai vai trò thì về trang chủ của vai trò mình (D33)', async () => {
    mockApi({ 'GET /me': () => json(200, { data: profile({ role: 'MANAGER' }) }) })
    const loader = requireRole(createQueryClient(), 'EMPLOYEE')

    expect(await redirectOf(loader(args('/employee')))).toBe('/manager/dashboard')
  })

  it('đúng vai trò thì vào được và trả hồ sơ', async () => {
    mockApi({ 'GET /me': () => json(200, { data: profile({ role: 'ADMIN' }) }) })
    const loader = requireRole(createQueryClient(), 'ADMIN')

    await expect(loader(args('/admin'))).resolves.toMatchObject({ role: 'ADMIN' })
  })
})
