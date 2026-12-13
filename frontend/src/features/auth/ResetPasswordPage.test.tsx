import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { json, mockApi, renderRoute } from '@/test/utils'

describe('Trang đặt lại mật khẩu', () => {
  it('đọc token từ #token= rồi xóa khỏi thanh địa chỉ, gửi kèm mật khẩu mới', async () => {
    const { calls } = mockApi({ 'POST /auth/reset-password': () => json(200, { data: {} }) })
    const { user, router } = renderRoute('/reset-password#token=abc123')

    await waitFor(() => expect(router.state.location.hash).toBe(''))

    await user.type(await screen.findByLabelText('Mật khẩu mới'), 'mat-khau-moi-dai')
    await user.type(screen.getByLabelText('Xác nhận mật khẩu'), 'mat-khau-moi-dai')
    await user.click(screen.getByRole('button', { name: 'Đặt mật khẩu mới' }))

    expect(await screen.findByText(/Đã đổi mật khẩu/)).toBeInTheDocument()
    expect(await calls[0]?.json()).toEqual({ token: 'abc123', newPassword: 'mat-khau-moi-dai' })
  })

  it('thiếu token thì báo liên kết không hợp lệ', async () => {
    mockApi({})
    renderRoute('/reset-password')

    expect(await screen.findByText('Liên kết không hợp lệ hoặc đã hết hạn.')).toBeInTheDocument()
  })
})
