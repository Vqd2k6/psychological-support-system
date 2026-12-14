import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { apiError, json, mockApi, profile, renderRoute, signedOut } from '@/test/utils'

async function fillAndSubmit(user: ReturnType<typeof renderRoute>['user'], role = 'Quản trị') {
  await user.click(await screen.findByRole('radio', { name: role }))
  await user.type(screen.getByLabelText('Email công ty'), 'an@congty.vn')
  await user.type(screen.getByLabelText('Mật khẩu'), 'mat-khau-dung')
  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))
}

describe('Trang đăng nhập', () => {
  it('báo thiếu trường mà không gọi API', async () => {
    const { calls } = mockApi({ 'GET /me': signedOut })
    const { user } = renderRoute('/login')

    await user.click(await screen.findByRole('button', { name: 'Đăng nhập' }))

    expect(screen.getByText('Hãy nhập email công ty.')).toBeInTheDocument()
    expect(screen.getByText('Hãy nhập mật khẩu.')).toBeInTheDocument()
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(0)
  })

  it('sai thông tin thì hiện câu trung tính của backend', async () => {
    mockApi({
      'GET /me': signedOut,
      'POST /auth/login': () => apiError(401, 'ERR-AUTH-001', 'Email, mật khẩu hoặc khu vực chưa đúng.'),
    })
    const { user } = renderRoute('/login')

    await fillAndSubmit(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Email, mật khẩu hoặc khu vực chưa đúng.')
  })

  it('bị khóa thì hiện đếm ngược theo Retry-After và khóa nút', async () => {
    mockApi({
      'GET /me': signedOut,
      'POST /auth/login': () => apiError(423, 'ERR-AUTH-002', 'Tạm khóa', { 'Retry-After': '900' }),
    })
    const { user } = renderRoute('/login')

    await fillAndSubmit(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(/15:00|14:59/)
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeDisabled()
  })

  it('gửi đúng khu vực đã chọn rồi quay lại trang đang mở trước đó', async () => {
    const { calls } = mockApi({
      'GET /me': signedOut,
      'POST /auth/login': () => json(200, { data: profile({ role: 'ADMIN' }) }),
    })
    const { user, router } = renderRoute('/login?next=%2Fadmin%2Fusers')

    await fillAndSubmit(user)

    expect(await screen.findByRole('heading', { name: 'Nhân sự', level: 1 })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin/users')
    const login = calls.find((call) => call.method === 'POST')
    expect(await login?.json()).toEqual({ email: 'an@congty.vn', password: 'mat-khau-dung', portalRole: 'ADMIN' })
  })

  it('bỏ qua next thuộc cổng khác, về trang chủ của vai trò', async () => {
    mockApi({
      'GET /me': signedOut,
      'POST /auth/login': () => json(200, { data: profile({ role: 'EMPLOYEE' }) }),
    })
    const { user, router } = renderRoute('/login?next=%2Fadmin%2Fusers')

    await fillAndSubmit(user, 'Nhân viên')

    expect(await screen.findByRole('heading', { name: /Chào Nguyễn An/ })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/employee')
  })

  it('đã đăng nhập thì mở /login sẽ về thẳng cổng của mình', async () => {
    mockApi({ 'GET /me': () => json(200, { data: profile({ role: 'PSYCHOLOGIST' }) }) })
    const { router } = renderRoute('/login')

    expect(await screen.findByRole('heading', { name: 'Bảng điều khiển' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/psychologist')
  })
})

describe('Chặn cổng', () => {
  it('mở cổng của vai trò khác thì bị đưa về cổng của mình', async () => {
    mockApi({ 'GET /me': () => json(200, { data: profile({ role: 'ADMIN' }) }) })
    const { router } = renderRoute('/employee/chat')

    expect(await screen.findByRole('heading', { name: 'Tổng quan quản trị' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin')
  })
})
