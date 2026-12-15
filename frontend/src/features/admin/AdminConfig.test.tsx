import { screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'

import { admin, EMP, NOW, page, PSY_A, PSY_B, psychologists, user } from '@/test/fixtures/admin'
import { apiError, json, mockApi, renderRoute } from '@/test/utils'

import type { BannedKeyword, FortuneQuote, SystemConfig } from './queries'

const KEYWORD = '00000000-0000-4000-8000-0000000000f1'
const keyword = (overrides: Partial<BannedKeyword> = {}): BannedKeyword => ({
  id: KEYWORD,
  groupNumber: 1,
  term: 'muốn chết',
  matchUndiacritized: true,
  channels: ['AI_CHAT', 'ASSESSMENT', 'SECRET_GARDEN'],
  isActive: true,
  ...overrides,
})
const config = (key: string, value: unknown, editable = true): SystemConfig => ({
  key,
  value,
  editable,
  updatedAt: NOW,
})

describe('Từ khóa nguy hiểm', () => {
  it('tắt một từ Nhóm 1 phải qua bước xác nhận thứ hai rồi mới gửi confirmed: true', async () => {
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/banned-keywords': () => page([keyword()]),
      [`PATCH /admin/banned-keywords/${KEYWORD}`]: () => json(200, { data: keyword({ isActive: false }) }),
    })
    const { user: actor } = renderRoute('/admin/config')

    await actor.click(await screen.findByRole('button', { name: 'Sửa muốn chết' }))
    const dialog = await screen.findByRole('dialog')
    await actor.click(within(dialog).getByRole('checkbox', { name: 'Đang bật' }))
    await actor.click(within(dialog).getByRole('button', { name: 'Lưu' }))

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Nhóm 1')
    expect(calls.some((call) => call.method === 'PATCH')).toBe(false)

    await actor.click(within(dialog).getByRole('button', { name: 'Tôi chắc chắn, lưu thay đổi' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const patch = calls.find((call) => call.method === 'PATCH')
    expect(await patch?.json()).toEqual({ isActive: false, confirmed: true })
  })

  it('thêm từ Nhóm 3 chỉ gửi kênh Khu vườn bí mật và để backend chọn cách khớp', async () => {
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/banned-keywords': () => page([]),
      'POST /admin/banned-keywords': () => json(201, { data: keyword({ groupNumber: 3, term: 'đồ tồi' }) }),
    })
    const { user: actor } = renderRoute('/admin/config')

    await actor.click(await screen.findByRole('button', { name: 'Thêm từ khóa' }))
    const dialog = await screen.findByRole('dialog')
    await actor.selectOptions(within(dialog).getByLabelText('Nhóm'), '3')
    await actor.type(within(dialog).getByLabelText('Từ hoặc cụm từ'), ' đồ tồi ')
    expect(within(dialog).queryByRole('checkbox', { name: 'Chat AI' })).not.toBeInTheDocument()
    await actor.click(within(dialog).getByRole('button', { name: 'Thêm' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
    const post = calls.find((call) => call.method === 'POST')
    expect(await post?.json()).toEqual({ groupNumber: 3, term: 'đồ tồi', channels: ['SECRET_GARDEN'] })
    expect(post?.headers.get('Idempotency-Key')).toBeTruthy()
  })
})

describe('Đường dây nóng', () => {
  it('tắt đường dây cuối cùng thì hiện câu của backend', async () => {
    const hotline = {
      id: '00000000-0000-4000-8000-0000000000c1',
      label: 'Gọi cấp cứu y tế 115',
      phone: '115',
      hoursNote: '24/7',
      infoUrl: null,
      sortOrder: 0,
      isActive: true,
    }
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/sos-hotlines': () => page([hotline]),
      [`PATCH /admin/sos-hotlines/${hotline.id}`]: () =>
        apiError(409, 'ERR-ADM-010', 'Phải còn ít nhất một đường dây nóng đang bật.'),
    })
    const { user: actor } = renderRoute('/admin/config?tab=hotlines')

    await actor.click(await screen.findByRole('button', { name: 'Sửa Gọi cấp cứu y tế 115' }))
    const dialog = await screen.findByRole('dialog')
    await actor.click(within(dialog).getByRole('checkbox', { name: 'Đang bật' }))
    await actor.click(within(dialog).getByRole('button', { name: 'Lưu' }))

    expect(await within(dialog).findByText('Phải còn ít nhất một đường dây nóng đang bật.')).toBeInTheDocument()
    expect(await calls.find((call) => call.method === 'PATCH')?.json()).toEqual({ isActive: false })
  })
})

describe('Thông số vận hành', () => {
  const configs = () =>
    page([
      config('k_anonymity_threshold', 5),
      config('email_digest_times', ['13:30', '08:00']),
      config('sos_ai_confirm_timeout_action', 'SEND_TO_PSYCHOLOGIST', false),
      config('future_flag', { on: true }),
    ])

  it('số ngoài khoảng bị chặn ở giao diện; số hợp lệ thì gửi đúng giá trị', async () => {
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/system-configs': configs,
      'PUT /admin/system-configs/k_anonymity_threshold': () => json(200, { data: config('k_anonymity_threshold', 10) }),
    })
    const { user: actor } = renderRoute('/admin/config?tab=settings')

    const field = await screen.findByLabelText('Ngưỡng ẩn danh (k) (người)')
    await actor.clear(field)
    await actor.type(field, '3')
    await actor.click(screen.getByRole('button', { name: 'Lưu Ngưỡng ẩn danh (k)' }))
    expect(await screen.findByText('Nhập từ 5 đến 100 người.')).toBeInTheDocument()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)

    await actor.clear(field)
    await actor.type(field, '10')
    await actor.click(screen.getByRole('button', { name: 'Lưu Ngưỡng ẩn danh (k)' }))
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true))
    expect(await calls.find((call) => call.method === 'PUT')?.json()).toEqual({ value: 10 })
  })

  it('mốc email được xếp theo giờ khi lưu; khóa không sửa được và khóa lạ chỉ hiện giá trị', async () => {
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/system-configs': configs,
      'PUT /admin/system-configs/email_digest_times': () => apiError(422, 'ERR-COMMON-422', 'Dữ liệu chưa hợp lệ.'),
    })
    const { user: actor } = renderRoute('/admin/config?tab=settings')

    expect(await screen.findByText('Gửi thẳng cho Tâm lý viên')).toBeInTheDocument()
    expect(screen.getByText('Do đội kỹ thuật quản lý, không sửa ở đây.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'future_flag' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Lưu Khi AI/ })).not.toBeInTheDocument()

    await actor.click(screen.getByRole('button', { name: 'Thêm mốc' }))
    await actor.type(screen.getByLabelText('Mốc 3'), '17:00')
    await actor.click(screen.getByRole('button', { name: 'Lưu Giờ gửi email đầu ca' }))
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true))
    expect(await calls.find((call) => call.method === 'PUT')?.json()).toEqual({ value: ['08:00', '13:30', '17:00'] })
    expect(await screen.findByText('Dữ liệu chưa hợp lệ.')).toBeInTheDocument()
  })
})

describe('Yêu cầu xóa sớm', () => {
  it('chỉ tìm nhân viên đã khóa; chọn người thì gợi ý sẵn Tâm lý viên chính', async () => {
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/erasure-requests': () => page([]),
      'GET /admin/users': (request) => {
        const query = new URL(request.url).searchParams
        if (query.get('role') === 'PSYCHOLOGIST') return page(psychologists)
        return page([user({ status: 'DEACTIVATED', deactivatedAt: NOW })])
      },
      'POST /admin/erasure-requests': () =>
        json(201, {
          data: {
            id: '00000000-0000-4000-8000-0000000000e9',
            user: { id: EMP, fullName: 'Lê Minh' },
            assignedPsychologist: { id: PSY_A, fullName: 'Trần Chính' },
            status: 'RECEIVED',
            requestedAt: NOW,
            dueAt: NOW,
            completedAt: null,
            overdue: false,
          },
        }),
    })
    const { user: actor } = renderRoute('/admin/erasure-requests')

    await actor.click(await screen.findByRole('button', { name: 'Tạo yêu cầu' }))
    const dialog = await screen.findByRole('dialog')
    await actor.type(within(dialog).getByRole('textbox', { name: 'Tìm nhân viên đã khóa' }), 'minh{Enter}')
    await waitFor(() => expect(calls.some((call) => new URL(call.url).searchParams.get('q') === 'minh')).toBe(true))
    const search = calls.find((call) => new URL(call.url).searchParams.get('q') === 'minh')
    const query = new URL(search?.url ?? '').searchParams
    expect(query.get('role')).toBe('EMPLOYEE')
    expect(query.get('status')).toBe('DEACTIVATED')

    await actor.click(await within(dialog).findByRole('radio', { name: /Lê Minh/ }))
    expect(within(dialog).getByLabelText('Tâm lý viên thực hiện')).toHaveValue(PSY_A)
    await actor.selectOptions(within(dialog).getByLabelText('Tâm lý viên thực hiện'), PSY_B)
    await actor.click(within(dialog).getByRole('button', { name: 'Tạo yêu cầu' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
    expect(await calls.find((call) => call.method === 'POST')?.json()).toEqual({
      userId: EMP,
      assignedPsychologistId: PSY_B,
    })
  })

  it('đổi người thực hiện khi yêu cầu vừa xong thì báo và tải lại danh sách', async () => {
    const failed = vi.spyOn(toast, 'error')
    let finished = false
    const item = (status: 'IN_PROGRESS' | 'COMPLETED') => ({
      id: '00000000-0000-4000-8000-0000000000e9',
      user: { id: EMP, fullName: 'Lê Minh' },
      assignedPsychologist: { id: PSY_A, fullName: 'Trần Chính' },
      status,
      requestedAt: NOW,
      dueAt: NOW,
      completedAt: status === 'COMPLETED' ? NOW : null,
      overdue: status === 'IN_PROGRESS',
    })
    mockApi({
      'GET /me': admin,
      'GET /admin/erasure-requests': () => page([item(finished ? 'COMPLETED' : 'IN_PROGRESS')]),
      'GET /admin/users': () => page(psychologists),
      'PATCH /admin/erasure-requests/00000000-0000-4000-8000-0000000000e9': () => {
        finished = true
        return apiError(409, 'ERR-ERA-001', 'Yêu cầu này đã được xử lý xong.')
      },
    })
    const { user: actor } = renderRoute('/admin/erasure-requests')

    expect(await screen.findByText('Quá hạn')).toBeInTheDocument()
    await actor.click(screen.getByRole('button', { name: 'Đổi người thực hiện cho Lê Minh' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByRole('option', { name: 'Trần Chính' })).not.toBeInTheDocument()
    await actor.selectOptions(await within(dialog).findByLabelText('Tâm lý viên mới'), PSY_B)
    await actor.click(within(dialog).getByRole('button', { name: 'Lưu' }))

    expect(await screen.findByText(/Xong lúc/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(failed).toHaveBeenCalledWith('Yêu cầu này đã được xử lý xong.')
  })
})

describe('Nhật ký hệ thống', () => {
  it('lọc theo ngày giờ Việt Nam và hiện nhãn hành động', async () => {
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/audit-logs': () =>
        page([
          {
            id: '00000000-0000-4000-8000-0000000000aa',
            category: 'ADMINISTRATION',
            actionCode: 'SYSTEM_CONFIG_CHANGED',
            actor: { id: '00000000-0000-4000-8000-0000000000ab', fullName: 'Lê Quản Trị' },
            metadata: { key: 'k_anonymity_threshold' },
            createdAt: NOW,
          },
          {
            id: '00000000-0000-4000-8000-0000000000ac',
            category: 'SECURITY',
            actionCode: 'NEW_THING',
            actor: null,
            metadata: {},
            createdAt: NOW,
          },
        ]),
    })
    const { user: actor } = renderRoute('/admin/audit-logs')

    expect(await screen.findByText('NEW_THING')).toBeInTheDocument()
    const rows = within(screen.getAllByRole('list').at(-1) as HTMLElement)
    expect(rows.getByText('Đổi thông số vận hành')).toBeInTheDocument()
    expect(rows.getByText(/Bảo mật · Hệ thống/)).toBeInTheDocument()

    await actor.type(screen.getByLabelText('Từ ngày'), '2026-12-01')
    await actor.type(screen.getByLabelText('Đến ngày'), '2026-12-14')
    await actor.selectOptions(screen.getByLabelText('Nhóm'), 'ADMINISTRATION')
    await actor.click(screen.getByRole('button', { name: 'Lọc' }))

    await waitFor(() => expect(calls.some((call) => new URL(call.url).searchParams.has('from'))).toBe(true))
    const query = new URL(calls.find((call) => new URL(call.url).searchParams.has('from'))?.url ?? '').searchParams
    expect(query.get('from')).toBe('2026-12-01T00:00:00+07:00')
    expect(query.get('to')).toBe('2026-12-14T23:59:59.999+07:00')
    expect(query.get('category')).toBe('ADMINISTRATION')
    expect(query.get('sort')).toBe('-createdAt')
  })
})

describe('Câu luận quẻ', () => {
  const quote: FortuneQuote = {
    id: '00000000-0000-4000-8000-0000000000e1',
    groupNumber: 1,
    content: 'Hôm nay gặp may.',
    isActive: true,
    createdAt: NOW,
    updatedAt: NOW,
  }

  it('xem theo nhóm và thêm câu mới', async () => {
    const { calls } = mockApi({
      'GET /me': admin,
      'GET /admin/fortune-quotes': () => page([quote]),
      'POST /admin/fortune-quotes': () => json(201, { data: quote }),
    })
    const { user: actor } = renderRoute('/admin/config?tab=quotes')

    await screen.findByText('Hôm nay gặp may.')
    await actor.selectOptions(screen.getByLabelText('Xem nhóm'), '3')
    await actor.click(screen.getByRole('button', { name: 'Thêm câu luận quẻ' }))
    const dialog = await screen.findByRole('dialog')
    await actor.type(within(dialog).getByLabelText('Câu luận quẻ'), ' Crush sắp trả lời. ')
    await actor.click(within(dialog).getByRole('button', { name: 'Thêm' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const post = calls.find((call) => call.method === 'POST')
    expect(await post?.json()).toEqual({ groupNumber: 3, content: 'Crush sắp trả lời.' })
    expect(post?.headers.get('Idempotency-Key')).toBeTruthy()
    expect(calls.some((call) => call.url.includes('groupNumber=3'))).toBe(true)
  })

  it('tắt câu cuối cùng của nhóm thì hiện câu của backend', async () => {
    mockApi({
      'GET /me': admin,
      'GET /admin/fortune-quotes': () => page([quote]),
      [`PATCH /admin/fortune-quotes/${quote.id}`]: () =>
        apiError(409, 'ERR-GAME-010', 'Mỗi nhóm quẻ cần còn ít nhất một câu đang bật.'),
    })
    const { user: actor } = renderRoute('/admin/config?tab=quotes')

    await actor.click(await screen.findByRole('button', { name: 'Sửa Hôm nay gặp may.' }))
    const dialog = await screen.findByRole('dialog')
    await actor.click(within(dialog).getByRole('checkbox', { name: 'Đang bật' }))
    await actor.click(within(dialog).getByRole('button', { name: 'Lưu' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('ít nhất một câu đang bật')
  })
})
