import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { apiError, json, mockApi, renderRoute } from '@/test/utils'

import { CASE, caseDetail, NOW, page, psychologist, SUB, submission } from '@/test/fixtures/psychologist'

const CASE_URL = `/psychologist/cases/${CASE}`

describe('Hồ sơ của nhân viên', () => {
  it('hồ sơ chỉ đọc thì không có form nào', async () => {
    mockApi({
      'GET /me': psychologist,
      [`GET ${CASE_URL}`]: () =>
        json(200, {
          data: caseDetail({}, { status: 'ARCHIVED', readOnly: true, archivedAt: NOW }),
        }),
    })
    renderRoute(CASE_URL)

    expect(await screen.findByText(/Hồ sơ chỉ đọc\. Đã lưu trữ lúc/)).toHaveAttribute('role', 'status')
    expect(screen.queryByRole('button', { name: 'Lưu phiếu đánh giá' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gửi lời khuyên' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Lưu trữ hồ sơ/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mời làm bài/ })).not.toBeInTheDocument()
  })

  it('phiếu đánh giá chặn khi thiếu lựa chọn, rồi gửi đúng nội dung và Idempotency-Key', async () => {
    const { calls } = mockApi({
      'GET /me': psychologist,
      [`GET ${CASE_URL}`]: () => json(200, { data: caseDetail() }),
      [`POST ${CASE_URL}/evaluations`]: () =>
        json(201, {
          data: {
            id: 'ev1',
            issueCategoryCodes: ['WORKLOAD'],
            severityLevel: 'L2_MILD',
            progressStatus: 'NEW',
            sources: [],
            evaluatedAt: NOW,
          },
        }),
    })
    const { user } = renderRoute(CASE_URL)
    await user.click(await screen.findByRole('button', { name: 'Lưu phiếu đánh giá' }))

    expect(screen.getByText('Chọn ít nhất một nhóm vấn đề.')).toBeInTheDocument()
    expect(screen.getByText('Chọn mức độ cần hỗ trợ.')).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'POST')).toBe(false)

    await user.click(screen.getByRole('checkbox', { name: 'Quá tải & Áp lực thời gian' }))
    await user.click(screen.getByRole('radio', { name: /L2 · Nhẹ/ }))
    await user.click(screen.getByRole('radio', { name: 'Mới tiếp nhận & đánh giá ban đầu' }))
    await user.click(screen.getByRole('checkbox', { name: 'Bài tự đánh giá' }))
    await user.click(screen.getByRole('button', { name: 'Lưu phiếu đánh giá' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
    const post = calls.find((call) => call.method === 'POST')
    expect(post?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)
    expect(await post?.json()).toEqual({
      issueCategoryCodes: ['WORKLOAD'],
      severityLevel: 'L2_MILD',
      progressStatus: 'NEW',
      sources: ['ASSESSMENT'],
    })
  })

  it('lịch hẹn gửi giờ Việt Nam, lỗi của từng ô hiện dưới ô đó', async () => {
    const { calls } = mockApi({
      'GET /me': psychologist,
      [`GET ${CASE_URL}`]: () => json(200, { data: caseDetail() }),
      [`PUT ${CASE_URL}/appointment`]: () =>
        json(422, {
          error: {
            code: 'ERR-COMMON-422',
            message: 'Dữ liệu chưa hợp lệ.',
            details: [{ field: 'scheduledAt', code: 'IN_THE_PAST', message: 'Thời điểm phải ở tương lai.' }],
          },
        }),
    })
    const { user } = renderRoute(CASE_URL)
    const when = await screen.findByLabelText('Ngày và giờ (giờ Việt Nam)')

    await user.type(when, '2000-01-01T09:00')
    await user.type(screen.getByLabelText('Hướng dẫn tham gia'), 'Phòng họp 3')
    await user.click(screen.getByRole('button', { name: 'Đặt lịch' }))
    expect(await screen.findByText('Chọn một thời điểm trong tương lai (giờ Việt Nam).')).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)

    await user.clear(when)
    await user.type(when, '2099-03-02T09:30')
    await user.click(screen.getByRole('button', { name: 'Đặt lịch' }))
    expect(await screen.findByText('Thời điểm phải ở tương lai.')).toBeInTheDocument()
    expect(when).toHaveAttribute('aria-invalid', 'true')
    const put = calls.find((call) => call.method === 'PUT')
    expect(await put?.json()).toEqual({ scheduledAt: '2099-03-02T09:30:00+07:00', details: 'Phòng họp 3' })
  })

  it('lưu trữ bị khóa khi chưa có phiếu đánh giá', async () => {
    mockApi({ 'GET /me': psychologist, [`GET ${CASE_URL}`]: () => json(200, { data: caseDetail() }) })
    renderRoute(CASE_URL)
    expect(await screen.findByRole('button', { name: /Lưu trữ hồ sơ/ })).toBeDisabled()
    expect(screen.getByText('Cần lưu ít nhất một phiếu đánh giá trước khi lưu trữ.')).toBeInTheDocument()
  })

  it('lưu trữ phải qua 2 bước', async () => {
    const evaluation = {
      id: 'ev1',
      issueCategoryCodes: ['WORKLOAD' as const],
      severityLevel: 'L2_MILD' as const,
      progressStatus: 'STABILIZED' as const,
      sources: [],
      evaluatedAt: NOW,
    }
    const { calls } = mockApi({
      'GET /me': psychologist,
      [`GET ${CASE_URL}`]: () => json(200, { data: caseDetail({ evaluations: [evaluation] }) }),
      [`POST ${CASE_URL}/archive`]: () => json(200, { data: { id: CASE, status: 'ARCHIVED', archivedAt: NOW } }),
    })
    const { user } = renderRoute(CASE_URL)
    await user.click(await screen.findByRole('button', { name: /Lưu trữ hồ sơ/ }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tiếp tục' }))
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Lưu trữ vĩnh viễn' }))
    await waitFor(() => expect(calls.some((call) => call.url.endsWith('/archive'))).toBe(true))
  })
})

describe('Đọc bài gửi', () => {
  it('bài tự đánh giá hiện đúng câu và phương án; mở trang không đánh dấu đã đọc', async () => {
    const { calls } = mockApi({
      'GET /me': psychologist,
      [`GET ${CASE_URL}/submissions/${SUB}`]: () => json(200, { data: submission() }),
      [`POST ${CASE_URL}/submissions/${SUB}/read`]: () =>
        json(200, { data: { id: SUB, reviewedAt: NOW, caseStatus: 'REVIEWED' } }),
    })
    const { user } = renderRoute(`${CASE_URL}/submissions/${SUB}`)

    expect(await screen.findByText('Mình làm thêm giờ nhiều hơn.')).toBeInTheDocument()
    // Bộ 2 có 3 câu mở, câu cuối là phần chia sẻ bổ sung.
    expect(screen.getAllByText('Nhân viên bỏ qua câu này.')).toHaveLength(2)
    expect(screen.getByText(/^Chia sẻ bổ sung\. Ngoài những điều vừa chia sẻ/)).toBeInTheDocument()
    const quiz = screen.getByRole('region', { name: '12 câu trắc nghiệm' })
    const items = within(quiz).getAllByRole('listitem')
    expect(items).toHaveLength(12)
    expect(items[0]).toHaveTextContent('Hoàn toàn không đồng ý')
    expect(items[6]).toHaveTextContent('Tôi chưa sẵn sàng trả lời')
    expect(within(quiz).getByText(/câu nhân viên chọn “Tôi chưa sẵn sàng trả lời”/)).toBeInTheDocument()
    expect(calls.some((call) => call.method === 'POST')).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Đánh dấu đã đọc' }))
    await waitFor(() => expect(calls.some((call) => call.url.endsWith('/read'))).toBe(true))
  })

  it('bài nộp theo bộ câu cũ vẫn hiện đúng câu hỏi và nhãn phương án cũ', async () => {
    mockApi({
      'GET /me': psychologist,
      [`GET ${CASE_URL}/submissions/${SUB}`]: () => json(200, { data: submission({ questionSet: 1 }) }),
    })
    renderRoute(`${CASE_URL}/submissions/${SUB}`)

    expect(await screen.findByText(/^Câu mở 1\. Nếu nhìn lại vài tuần gần đây/)).toBeInTheDocument()
    expect(screen.queryByText(/Chia sẻ bổ sung/)).not.toBeInTheDocument()
    const items = within(screen.getByRole('region', { name: '12 câu trắc nghiệm' })).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Tôi vẫn thấy hứng thú')
    expect(items[0]).toHaveTextContent('Rất không đồng ý')
  })
})

describe('Yêu cầu xóa sớm', () => {
  const request = {
    id: '00000000-0000-4000-8000-00000000f001',
    employee: { id: '00000000-0000-4000-8000-00000000a009', fullName: 'Ngô Lan' },
    status: 'RECEIVED',
    requestedAt: NOW,
    dueAt: NOW,
    completedAt: null,
    overdue: true,
    hasSosRecords: true,
  }

  it('phải qua 2 bước; còn ca SOS chưa kết luận thì báo kèm đường tới ca', async () => {
    const { calls } = mockApi({
      'GET /me': psychologist,
      'GET /psychologist/erasure-requests': () => page([request]),
      [`POST /psychologist/erasure-requests/${request.id}/execute`]: () =>
        apiError(409, 'ERR-ERA-003', 'Còn ca SOS chưa kết luận.'),
    })
    const { user } = renderRoute('/psychologist/erasure-requests')

    expect(await screen.findByText('Ngô Lan')).toBeInTheDocument()
    expect(screen.getByText('Quá hạn')).toBeInTheDocument()
    expect(screen.getByText('xóa dữ liệu, giữ metadata ca SOS 24 tháng')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Thực hiện xóa/ẩn danh' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tiếp tục' }))
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa vĩnh viễn' }))

    const alert = await within(screen.getByRole('dialog')).findByRole('alert')
    expect(alert).toHaveTextContent('Còn ca SOS chưa kết luận.')
    expect(within(alert).getByRole('link', { name: 'Xem ca SOS chưa kết luận' })).toHaveAttribute(
      'href',
      '/psychologist',
    )
  })
})
