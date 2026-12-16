import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { apiError, json, mockApi, profile, renderRoute } from '@/test/utils'

import { phoneProblem } from '@/lib/contact'

const me = () => json(200, { data: profile() })

describe('Thông tin cá nhân', () => {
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

  it('mở được Thông tin cá nhân từ nút tài khoản ở đầu trang', async () => {
    mockApi({ 'GET /me': me })
    const { user, router } = renderRoute('/employee')

    await user.click(await screen.findByRole('button', { name: /Tài khoản/ }))
    expect(await screen.findByRole('button', { name: 'Đăng xuất' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Thông tin cá nhân' }))
    expect(router.state.location.pathname).toBe('/employee/settings')
  })

  it('hiện hồ sơ, Tâm lý viên phụ trách kèm ghi chú quyền dự phòng, và điều khoản đã đồng ý', async () => {
    mockApi({ 'GET /me': me })
    renderRoute('/employee/settings')
    expect(await screen.findByRole('heading', { level: 1, name: 'Thông tin cá nhân' })).toBeInTheDocument()

    const profileBox = screen.getByRole('region', { name: 'Hồ sơ' })
    expect(within(profileBox).getByText('Nguyễn An')).toBeInTheDocument()
    expect(within(profileBox).getByText('an@congty.vn')).toBeInTheDocument()
    expect(within(profileBox).getByText('Chưa phân công')).toBeInTheDocument()

    const psychologists = screen.getByRole('region', { name: 'Tâm lý viên phụ trách' })
    expect(within(psychologists).getByText('Trần Bình')).toBeInTheDocument()
    expect(within(psychologists).getByText(/chỉ thấy phiên khẩn cấp được chuyển tới mình/)).toBeInTheDocument()
    expect(screen.getByText(/Phiên bản v2/)).toBeInTheDocument()
  })

  it('hiện tên phòng ban khi đã được phân công', async () => {
    mockApi({
      'GET /me': () =>
        json(200, {
          data: profile({ department: { id: '00000000-0000-4000-8000-0000000000d1', code: 'KT', name: 'Kế toán' } }),
        }),
    })
    renderRoute('/employee/settings')
    const profileBox = await screen.findByRole('region', { name: 'Hồ sơ' })
    expect(within(profileBox).getByText('Kế toán')).toBeInTheDocument()
  })
})
