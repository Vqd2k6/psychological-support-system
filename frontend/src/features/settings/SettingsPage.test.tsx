import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { apiError, json, mockApi, profile, renderRoute } from '@/test/utils'

import { phoneProblem } from '@/lib/contact'

const me = () => json(200, { data: profile() })

describe('Cài đặt cá nhân', () => {
  it('kiểm số điện thoại Việt Nam và quốc tế', () => {
    expect(phoneProblem('')).toBeNull()
    expect(phoneProblem('0912 345 678')).toBeNull()
    expect(phoneProblem('+84 (912) 345-678')).toBeNull()
    expect(phoneProblem('0912abc')).toMatch(/Chỉ dùng chữ số/)
    expect(phoneProblem('12345')).toMatch(/8 đến 15/)
  })

  it('lưu liên hệ, chặn SĐT sai trước khi gọi API', async () => {
    const { calls } = mockApi({
      'GET /me': me,
      'PATCH /me/contact': () => json(200, { data: profile({ phoneNumber: '0912345678' }) }),
    })
    const { user } = renderRoute('/employee/settings')
    const phone = await screen.findByRole('textbox', { name: 'Số điện thoại liên hệ' })

    await user.type(phone, 'abc')
    await user.click(screen.getByRole('button', { name: 'Lưu liên hệ' }))
    expect(await screen.findByText(/Chỉ dùng chữ số/)).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'PATCH')).toBe(false)

    await user.clear(phone)
    await user.type(phone, '0912345678')
    await user.click(screen.getByRole('button', { name: 'Lưu liên hệ' }))
    await waitFor(() => expect(calls.some((call) => call.method === 'PATCH')).toBe(true))
    expect(await calls.find((call) => call.method === 'PATCH')?.json()).toEqual({
      phoneNumber: '0912345678',
      personalEmail: null,
    })
  })

  it('mật khẩu hiện tại sai thì báo ngay dưới ô đó', async () => {
    mockApi({
      'GET /me': me,
      'PUT /me/password': () => apiError(422, 'ERR-AUTH-008', 'Mật khẩu hiện tại chưa đúng.'),
    })
    const { user } = renderRoute('/employee/settings')

    await user.type(await screen.findByLabelText('Mật khẩu hiện tại'), 'sai-mat-khau')
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'mat-khau-moi-dai')
    await user.type(screen.getByLabelText('Nhập lại mật khẩu mới'), 'mat-khau-moi-dai')
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }))

    const field = screen.getByLabelText('Mật khẩu hiện tại')
    await waitFor(() => expect(field).toHaveAccessibleDescription('Mật khẩu hiện tại chưa đúng.'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('công tắc giảm chuyển động áp ngay cho cả trang', async () => {
    delete document.documentElement.dataset.motion
    mockApi({ 'GET /me': me })
    const { user } = renderRoute('/employee/settings')
    const toggle = await screen.findByRole('checkbox', { name: 'Giảm chuyển động' })

    await user.click(toggle)
    expect(document.documentElement.dataset.motion).toBe('reduce')
    await user.click(toggle)
    expect(document.documentElement.dataset.motion).toBeUndefined()
  })

  it('mở được Cài đặt từ nút tài khoản ở đầu trang', async () => {
    mockApi({ 'GET /me': me })
    const { user, router } = renderRoute('/employee')

    await user.click(await screen.findByRole('button', { name: /Tài khoản/ }))
    expect(await screen.findByRole('button', { name: 'Đăng xuất' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Cài đặt' }))
    expect(router.state.location.pathname).toBe('/employee/settings')
  })

  it('hiện Tâm lý viên phụ trách và điều khoản đã đồng ý', async () => {
    mockApi({ 'GET /me': me })
    renderRoute('/employee/settings')
    expect(await screen.findByText('Trần Bình')).toBeInTheDocument()
    expect(screen.getByText(/Phiên bản v1/)).toBeInTheDocument()
  })
})
