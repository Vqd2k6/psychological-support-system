import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { admin, department, group, GROUP, NOW, page } from '@/test/fixtures/admin'
import { apiError, json, mockApi, renderRoute } from '@/test/utils'

describe('Ca SOS quá hạn', () => {
  it('chỉ có thời gian chờ và tên hai Tâm lý viên, không có gì về nhân viên', async () => {
    mockApi({
      'GET /me': admin,
      'GET /admin/sos-escalations': () =>
        page([
          {
            state: 'ADMIN_NOTIFIED',
            waitingWorkingMinutes: 75,
            notifiedAt: NOW,
            primaryPsychologist: { fullName: 'Trần Chính' },
            backupPsychologist: { fullName: 'Ngô Dự Phòng' },
          },
        ]),
    })
    renderRoute('/admin/sos-monitor')

    expect(await screen.findByText('Đã chờ 1 giờ 15 phút trong giờ làm việc')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Trần Chính' })
    expect(link).toHaveAttribute('href', '/admin/users?role=PSYCHOLOGIST&q=Tr%E1%BA%A7n+Ch%C3%ADnh')
    expect(screen.getByText('1 ca đang chờ')).toBeInTheDocument()
  })

  it('tổng quan đếm ca quá hạn, yêu cầu xóa chưa xong và tài khoản chờ kích hoạt', async () => {
    mockApi({
      'GET /me': admin,
      'GET /admin/sos-escalations': () => page([], 2),
      'GET /admin/erasure-requests': (request) =>
        page([], new URL(request.url).searchParams.get('status') === 'RECEIVED' ? 1 : 3),
      'GET /admin/users': () => page([], 5),
    })
    renderRoute('/admin')

    const cards = await screen.findByRole('list', { name: 'Việc cần để mắt' })
    await waitFor(() => expect(within(cards).getByRole('link', { name: /Ca SOS quá hạn/ })).toHaveTextContent('2'))
    expect(within(cards).getByRole('link', { name: /Yêu cầu xóa sớm/ })).toHaveTextContent('4')
    expect(within(cards).getByRole('link', { name: /chờ kích hoạt/ })).toHaveAttribute(
      'href',
      '/admin/users?status=PENDING',
    )
  })
})

describe('Phòng ban & Khối', () => {
  it('tạo phòng ban: chặn mã sai, mã trùng hiện dưới ô mã', async () => {
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/departments': () => page([department()]),
      'GET /admin/department-groups': () => page([group()]),
      'POST /admin/departments': () => apiError(409, 'ERR-ADM-007', 'Mã này đã được sử dụng.'),
    })
    const { user } = renderRoute('/admin/departments')
    await screen.findByRole('button', { name: 'Sửa Phòng Thử' })

    await user.click(screen.getByRole('button', { name: 'Thêm phòng ban' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Mã'), 'ke toan')
    await user.type(within(dialog).getByLabelText('Tên'), 'Kế toán')
    await user.click(within(dialog).getByRole('button', { name: 'Tạo' }))
    expect(within(dialog).getByLabelText('Mã')).toHaveAccessibleDescription(/Mã chỉ gồm chữ in hoa/)
    expect(calls.some((call) => call.method === 'POST')).toBe(false)

    await user.clear(within(dialog).getByLabelText('Mã'))
    await user.type(within(dialog).getByLabelText('Mã'), 'thu')
    await user.selectOptions(within(dialog).getByLabelText('Thuộc khối'), GROUP)
    await user.click(within(dialog).getByRole('button', { name: 'Tạo' }))

    await waitFor(() =>
      expect(within(dialog).getByLabelText('Mã')).toHaveAccessibleDescription(/Mã này đã được sử dụng/),
    )
    const post = calls.find((call) => call.method === 'POST')
    expect(post?.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await post?.json()).toEqual({ code: 'THU', name: 'Kế toán', groupId: GROUP })
  })

  it('sửa khối chỉ gửi trường đã đổi; còn phòng ban thì báo câu của backend', async () => {
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/department-groups': () => page([group()]),
      [`PATCH /admin/department-groups/${GROUP}`]: () =>
        apiError(409, 'ERR-ADM-008', 'Vui lòng chuyển nhân sự hoặc phòng ban sang nơi khác trước.'),
    })
    const { user } = renderRoute('/admin/departments?tab=groups')

    await user.click(await screen.findByRole('button', { name: 'Sửa Khối Vận hành' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Đang hoạt động' }))
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Vui lòng chuyển nhân sự')
    expect(await calls.find((call) => call.method === 'PATCH')?.json()).toEqual({ isActive: false })
  })

  it('tìm kiếm gửi q và ghi vào địa chỉ', async () => {
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/departments': () => json(200, { data: [department()], meta: { page: 1, limit: 20, total: 1 } }),
    })
    const { user, router } = renderRoute('/admin/departments')
    await user.type(await screen.findByRole('textbox', { name: 'Tìm phòng ban' }), 'thu{Enter}')
    await waitFor(() => expect(router.state.location.search).toBe('?q=thu'))
    await waitFor(() => expect(calls.some((call) => new URL(call.url).searchParams.get('q') === 'thu')).toBe(true))
  })
})
