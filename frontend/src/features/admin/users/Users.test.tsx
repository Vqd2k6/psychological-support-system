import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  admin,
  department,
  DEPT,
  EMP,
  NOW,
  page,
  PSY_A,
  PSY_B,
  PSY_C,
  psychologists,
  user,
} from '@/test/fixtures/admin'
import { api } from '@/lib/api/client'
import { apiError, json, mockApi, renderRoute } from '@/test/utils'

const lists = {
  'GET /me': admin,
  'GET /admin/departments': () => page([department()]),
  'GET /admin/department-groups': () => page([]),
  'GET /admin/users': (request: Request) =>
    new URL(request.url).searchParams.get('role') === 'PSYCHOLOGIST' ? page(psychologists) : page([user()]),
}

describe('Tạo tài khoản', () => {
  it('nhân viên: chặn trùng Tâm lý viên, rồi gửi đúng body; email trùng hiện dưới ô email', async () => {
    const { calls } = mockApi({
      ...lists,
      'POST /admin/users': () => apiError(409, 'ERR-ADM-001', 'Email này đã có tài khoản trong hệ thống.'),
    })
    const { user: actor } = renderRoute('/admin/users/new')

    await actor.type(await screen.findByLabelText('Họ tên'), 'Lê Minh')
    await actor.type(screen.getByLabelText('Email công ty'), 'minh@congty.vn')
    await waitFor(() => expect(screen.getByRole('option', { name: 'Phòng Thử (THU)' })).toBeInTheDocument())
    await actor.selectOptions(screen.getByLabelText('Phòng ban'), DEPT)
    await actor.selectOptions(screen.getByLabelText('Tâm lý viên chính'), PSY_A)
    await actor.selectOptions(screen.getByLabelText('Tâm lý viên dự phòng'), PSY_A)
    await actor.click(screen.getByRole('button', { name: 'Tạo và gửi mã mời' }))
    expect(screen.getByLabelText('Tâm lý viên dự phòng')).toHaveAccessibleDescription(
      'Tâm lý viên dự phòng phải khác Tâm lý viên chính.',
    )
    expect(calls.some((call) => call.method === 'POST')).toBe(false)

    await actor.selectOptions(screen.getByLabelText('Tâm lý viên dự phòng'), PSY_B)
    await actor.click(screen.getByRole('button', { name: 'Tạo và gửi mã mời' }))
    await waitFor(() =>
      expect(screen.getByLabelText('Email công ty')).toHaveAccessibleDescription(
        /Email này đã có tài khoản trong hệ thống/,
      ),
    )
    const post = calls.find((call) => call.method === 'POST')
    expect(post?.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await post?.json()).toEqual({
      fullName: 'Lê Minh',
      email: 'minh@congty.vn',
      role: 'EMPLOYEE',
      phoneNumber: null,
      personalEmail: null,
      departmentId: DEPT,
      primaryPsychologistId: PSY_A,
      backupPsychologistId: PSY_B,
    })
  })

  it('Quản lý: phải chọn phạm vi; chọn toàn công ty thì khóa các ô khác', async () => {
    const { calls } = mockApi({
      ...lists,
      'POST /admin/users': () => json(201, { data: user({ role: 'MANAGER' }) }),
      [`GET /admin/users/${EMP}`]: () => json(200, { data: user({ role: 'MANAGER' }) }),
    })
    const { user: actor } = renderRoute('/admin/users/new')
    await actor.type(await screen.findByLabelText('Họ tên'), 'Phạm Quản Lý')
    await actor.type(screen.getByLabelText('Email công ty'), 'quanly@congty.vn')
    await actor.selectOptions(screen.getByLabelText('Vai trò'), 'MANAGER')
    await actor.click(screen.getByRole('button', { name: 'Tạo và gửi mã mời' }))
    expect(await screen.findByText('Hãy chọn ít nhất một phạm vi xem.')).toBeInTheDocument()

    await actor.click(screen.getByRole('checkbox', { name: 'Toàn công ty' }))
    expect(screen.getByRole('checkbox', { name: 'Phòng Thử' })).toBeDisabled()
    await actor.click(screen.getByRole('button', { name: 'Tạo và gửi mã mời' }))
    await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
    const body = await calls.find((call) => call.method === 'POST')?.json()
    expect(body).toMatchObject({ role: 'MANAGER', managerScopes: [{ scopeType: 'COMPANY' }] })
    expect(body).not.toHaveProperty('departmentId')
  })
})

describe('Chi tiết tài khoản', () => {
  it('khóa Tâm lý viên còn phụ trách: phải qua 2 bước, lỗi kèm link chuyển giao', async () => {
    const psy = psychologists[0]
    const { calls } = mockApi({
      ...lists,
      [`GET /admin/users/${PSY_A}`]: () => json(200, { data: psy }),
      [`POST /admin/users/${PSY_A}/deactivate`]: () =>
        apiError(
          409,
          'ERR-AUTH-006',
          'Vui lòng chuyển giao toàn bộ phần việc của Tâm lý viên này trước khi khóa tài khoản.',
        ),
    })
    const { user: actor } = renderRoute(`/admin/users/${PSY_A}`)

    await actor.click(await screen.findByRole('button', { name: 'Khóa tài khoản' }))
    await actor.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tiếp tục' }))
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
    await actor.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Khóa tài khoản' }))

    const alert = await within(screen.getByRole('dialog')).findByRole('alert')
    expect(alert).toHaveTextContent('Vui lòng chuyển giao')
    expect(within(alert).getByRole('link', { name: /chuyển giao/ })).toHaveAttribute(
      'href',
      `/admin/users?psychologistId=${PSY_A}`,
    )
  })

  it('không có gì cho biết người này có hồ sơ tâm lý', async () => {
    mockApi({ ...lists, [`GET /admin/users/${EMP}`]: () => json(200, { data: user() }) })
    renderRoute(`/admin/users/${EMP}`)
    await screen.findByRole('heading', { name: 'Lê Minh' })
    expect(screen.getByRole('main').textContent).not.toMatch(/hồ sơ tâm lý|ca SOS|bài gửi/i)
  })
})

describe('Import nhân sự', () => {
  it('tệp có lỗi thì hiện lỗi theo dòng; tệp đúng thì xác nhận để tạo', async () => {
    const result = (status: 'INVALID' | 'READY' | 'COMMITTED', id: string) => ({
      id,
      status,
      fileName: 'nhan-su.csv',
      totalRows: 3,
      validRows: status === 'INVALID' ? 2 : 3,
      errors:
        status === 'INVALID'
          ? [{ row: 3, field: 'departmentCode', message: 'Phòng ban không tồn tại hoặc đã ngừng hoạt động.' }]
          : [],
      expiresAt: NOW,
      committedAt: status === 'COMMITTED' ? NOW : null,
    })
    mockApi({
      ...lists,
      'POST /admin/user-imports/imp2/commit': () => json(200, { data: result('COMMITTED', 'imp2') }),
    })
    // `fetch` của Node không nhận FormData của jsdom, nên chặn riêng lời gọi tải tệp ở tầng client.
    const original = api.POST.bind(api)
    const uploads: { form: FormData; key: string | undefined }[] = []
    vi.spyOn(api, 'POST').mockImplementation((async (path: string, init: Record<string, never>) => {
      if (path !== '/admin/user-imports') return original(path as never, init as never)
      const serialize = init.bodySerializer as unknown as () => FormData
      const header = (init.params as unknown as { header: Record<string, string> }).header
      uploads.push({ form: serialize(), key: header['Idempotency-Key'] })
      const data = uploads.length === 1 ? result('INVALID', 'imp1') : result('READY', 'imp2')
      return { data: { data }, response: new Response(null, { status: 201 }) }
    }) as never)
    const { user: actor } = renderRoute('/admin/users/import')
    const file = new File(['full_name,email\n'], 'nhan-su.csv', { type: 'text/csv' })

    await actor.upload(await screen.findByLabelText('Tệp nhân sự'), file)
    await actor.click(screen.getByRole('button', { name: 'Kiểm tra tệp' }))
    const table = await screen.findByRole('table', { name: /1 lỗi trong 3 dòng/ })
    expect(within(table).getByText('Phòng ban không tồn tại hoặc đã ngừng hoạt động.')).toBeInTheDocument()
    expect(within(table).getByRole('cell', { name: 'department_code' })).toBeInTheDocument()
    expect(uploads[0]?.form.get('file')).toBe(file)
    expect(uploads[0]?.key).toBeTruthy()

    await actor.click(screen.getByRole('button', { name: 'Kiểm tra tệp' }))
    await actor.click(await screen.findByRole('button', { name: 'Tạo 3 tài khoản' }))
    expect(await screen.findByText(/Đã tạo 3 tài khoản lúc/)).toBeInTheDocument()
  })

  it('chặn tệp không phải CSV/XLSX trước khi gửi', async () => {
    mockApi(lists)
    const { user: actor } = renderRoute('/admin/users/import')
    const input = await screen.findByLabelText('Tệp nhân sự')
    // `accept` của ô chọn tệp chỉ là gợi ý: người dùng vẫn chọn được "Tất cả tệp".
    fireEvent.change(input, { target: { files: [new File(['x'], 'nhan-su.pdf', { type: 'application/pdf' })] } })
    await actor.click(screen.getByRole('button', { name: 'Kiểm tra tệp' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chỉ nhận tệp CSV hoặc XLSX.')
  })
})

describe('Chuyển giao', () => {
  it('người nhận đang giữ vai còn lại: hiện ô người thay, gửi lại có fallback', async () => {
    let attempt = 0
    const { calls } = mockApi({
      ...lists,
      'POST /admin/handovers': () => {
        attempt += 1
        return attempt === 1
          ? json(409, {
              error: {
                code: 'ERR-ADM-006',
                message: 'Cần chọn thêm người thay vào vai còn lại cho các nhân viên được liệt kê.',
                details: [
                  {
                    field: 'fallbackPsychologistId',
                    id: EMP,
                    code: 'FALLBACK_REQUIRED',
                    message: 'Người nhận đang giữ vai còn lại của nhân viên này.',
                  },
                ],
              },
            })
          : json(201, { data: { employeeCount: 1, primaryCount: 1, backupCount: 0 } })
      },
    })
    const { user: actor } = renderRoute(`/admin/users?psychologistId=${PSY_A}`)

    await actor.click(await screen.findByRole('checkbox', { name: 'Chọn Lê Minh' }))
    await actor.click(screen.getByRole('button', { name: 'Chuyển giao (1)' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Đang phụ trách')).toHaveValue(PSY_A)
    await actor.selectOptions(within(dialog).getByLabelText('Chuyển sang'), PSY_B)
    await actor.click(within(dialog).getByRole('button', { name: 'Chuyển giao' }))

    expect(await within(dialog).findByText(/Cần chọn thêm người thay/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Người thay vào vai còn lại')).toHaveAccessibleDescription(
      /1 nhân viên đang có người nhận ở vai còn lại/,
    )
    await actor.selectOptions(within(dialog).getByLabelText('Người thay vào vai còn lại'), PSY_C)
    await actor.click(within(dialog).getByRole('button', { name: 'Chuyển giao' }))
    await waitFor(() => expect(attempt).toBe(2))
    const bodies = await Promise.all(calls.filter((call) => call.method === 'POST').map((call) => call.json()))
    expect(bodies[1]).toEqual({
      fromPsychologistId: PSY_A,
      toPsychologistId: PSY_B,
      assignment: 'BOTH',
      employeeIds: [EMP],
      fallbackPsychologistId: PSY_C,
    })
  })
})
