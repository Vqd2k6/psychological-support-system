import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { json, mockApi, profile, renderRoute } from '@/test/utils'

import { CONSENT_LABEL, CONSENT_VERSION } from './consent'

describe('Trang kích hoạt', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('máy demo gói miễn phí: báo ngay cạnh điều khoản', async () => {
    vi.stubEnv('VITE_FREE_AI_NOTICE', '1')
    mockApi({})
    renderRoute('/activate')
    await screen.findByRole('button', { name: 'Tiếp tục' })
    expect(screen.getByRole('note')).toHaveTextContent('gói miễn phí')
  })

  it('khóa nút Tiếp tục tới khi tích đồng thuận, rồi gửi đúng phiên bản điều khoản', async () => {
    const { calls } = mockApi({ 'POST /auth/activate': () => json(200, { data: profile() }) })
    const { user, router } = renderRoute('/activate')

    const submit = await screen.findByRole('button', { name: 'Tiếp tục' })
    expect(submit).toBeDisabled()

    await user.type(screen.getByLabelText('Email công ty'), 'an@congty.vn')
    await user.type(screen.getByLabelText('Mã mời'), ' WW-7K3M9QX2TB ')
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'mot-mat-khau-dai')
    await user.type(screen.getByLabelText('Xác nhận mật khẩu'), 'mot-mat-khau-dai')
    await user.click(screen.getByRole('checkbox', { name: CONSENT_LABEL }))
    expect(submit).toBeEnabled()
    await user.click(submit)

    expect(await screen.findByRole('heading', { name: /Chào Nguyễn An/ })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/employee')
    expect(await calls[0]?.json()).toEqual({
      email: 'an@congty.vn',
      inviteCode: 'WW-7K3M9QX2TB',
      password: 'mot-mat-khau-dai',
      consentAccepted: true,
      consentVersion: CONSENT_VERSION,
    })
  })

  it('kiểm mật khẩu trước khi gửi', async () => {
    const { calls } = mockApi({})
    const { user } = renderRoute('/activate')

    await user.type(await screen.findByLabelText('Mật khẩu mới'), 'ngan')
    await user.type(screen.getByLabelText('Xác nhận mật khẩu'), 'khac')
    await user.click(screen.getByRole('checkbox', { name: CONSENT_LABEL }))
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    expect(screen.getByText('Mật khẩu cần ít nhất 12 ký tự.')).toBeInTheDocument()
    expect(screen.getByText('Mật khẩu xác nhận chưa khớp.')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })
})
