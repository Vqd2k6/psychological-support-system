import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { apiError, json, mockApi, renderRoute } from '@/test/utils'

import {
  CASE,
  caseSummary,
  dashboard,
  page,
  psychologist,
  SOS,
  sosDetail,
  sosSummary,
  SUB,
  submissionItem,
} from '@/test/fixtures/psychologist'

function routes(extra: Parameters<typeof mockApi>[0] = {}): Parameters<typeof mockApi>[0] {
  return {
    'GET /me': psychologist,
    'GET /psychologist/dashboard': () => json(200, { data: dashboard() }),
    'GET /psychologist/cases': () => page([caseSummary()]),
    'GET /psychologist/sos-escalations': () => page([]),
    ...extra,
  }
}

describe('Bảng điều khiển Tâm lý viên', () => {
  it('banner đỏ hiện cả ca chính lẫn ca dự phòng, Tiếp nhận gọi đúng API', async () => {
    const accepted = sosSummary({ acceptedAt: '2026-12-14T02:05:00Z', acceptedByMe: true })
    let current = sosSummary()
    const { calls } = mockApi(
      routes({
        'GET /psychologist/dashboard': () =>
          json(200, {
            data: dashboard({
              sosBanner: [current],
              routedSos: [
                sosSummary({
                  id: '00000000-0000-4000-8000-00000000e002',
                  myRole: 'BACKUP',
                  employeeName: 'Phạm Hoa',
                  escalatedAt: '2026-12-14T02:30:00Z',
                }),
              ],
            }),
          }),
        [`POST /psychologist/sos-escalations/${SOS}/accept`]: () => {
          current = accepted
          return json(200, { data: sosDetail(accepted) })
        },
      }),
    )
    const { user } = renderRoute('/psychologist')

    const banner = await screen.findByRole('region', { name: '2 ca SOS chưa có kết luận' })
    expect(within(banner).getByText('Lê Minh')).toBeInTheDocument()
    expect(within(banner).getByText('Phạm Hoa')).toBeInTheDocument()
    expect(within(banner).getByText('Dự phòng')).toBeInTheDocument()

    await user.click(within(banner).getAllByRole('button', { name: 'Tiếp nhận' })[0] as HTMLElement)
    await waitFor(() => expect(calls.some((call) => call.url.endsWith(`/${SOS}/accept`))).toBe(true))
    expect(await within(banner).findByText(/Bạn đã tiếp nhận lúc/)).toBeInTheDocument()
  })

  it('4 thẻ tổng quan và nhãn kế hoạch theo ngày rà soát', async () => {
    mockApi(
      routes({
        'GET /psychologist/cases': () =>
          page([
            caseSummary({
              status: 'PLAN_ACTIVE',
              pendingSubmissions: 0,
              hasOpenSos: true,
              plan: { reviewDate: '2026-12-13', reviewState: 'OVERDUE', checkinCount: 1, lastCheckinAt: null },
            }),
          ]),
      }),
    )
    renderRoute('/psychologist')

    const kpis = await screen.findByRole('list', { name: 'Tổng quan' })
    expect(within(kpis).getByText('1 gắn với ca SOS')).toBeInTheDocument()
    const link = await screen.findByRole('link', { name: /Lê Minh/ })
    expect(link).toHaveAttribute('href', `/psychologist/cases/${CASE}`)
    expect(within(link).getByText('Quá hạn')).toBeInTheDocument()
    expect(within(link).getByText('SOS')).toBeInTheDocument()
  })

  it('hồ sơ đã lưu trữ không còn nhãn chờ đọc hay nhãn kế hoạch', async () => {
    mockApi(
      routes({
        'GET /psychologist/cases': () =>
          page([
            caseSummary({
              status: 'ARCHIVED',
              pendingSubmissions: 2,
              plan: { reviewDate: '2026-12-20', reviewState: 'ON_TRACK', checkinCount: 0, lastCheckinAt: null },
            }),
          ]),
      }),
    )
    renderRoute('/psychologist')

    const link = await screen.findByRole('link', { name: /Lê Minh/ })
    expect(within(link).queryByText(/bài chờ đọc/)).not.toBeInTheDocument()
    expect(within(link).queryByText('Đang thực hiện')).not.toBeInTheDocument()
    expect(within(link).queryByText(/Rà soát ngày/)).not.toBeInTheDocument()
  })

  it('tab Báo cáo & Phiên chat: nhãn SOS, chưa đọc, lọc theo trạng thái và mở đúng bài', async () => {
    const { calls } = mockApi(
      routes({
        'GET /psychologist/submissions': () =>
          page([
            submissionItem({ sos: { escalationId: SOS, state: 'SENT_PRIMARY', outcome: null } }),
            submissionItem({
              id: '00000000-0000-4000-8000-00000000d002',
              kind: 'ASSESSMENT',
              title: null,
              reviewedAt: '2026-12-14T03:00:00Z',
              employee: null,
            }),
          ]),
      }),
    )
    const { user } = renderRoute('/psychologist')
    await screen.findByRole('link', { name: /Lê Minh/ })

    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent)
    expect(tabs.slice(0, 3)).toEqual(['Hồ sơ đang mở', 'Báo cáo & Phiên chat', 'Kế hoạch hỗ trợ'])
    await user.click(screen.getByRole('tab', { name: 'Báo cáo & Phiên chat' }))

    const sos = await screen.findByRole('link', { name: /Phiên chat: Áp lực deadline/ })
    expect(sos).toHaveAttribute('href', `/psychologist/cases/${CASE}/submissions/${SUB}`)
    expect(within(sos).getByText('SOS')).toBeInTheDocument()
    expect(within(sos).getByText('Chưa đọc')).toBeInTheDocument()
    const read = screen.getByRole('link', { name: /Bài tự đánh giá/ })
    expect(within(read).getByText('Định danh đã được xóa')).toBeInTheDocument()
    expect(within(read).getByText('Đã đọc')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Chờ đọc' }))
    await waitFor(() =>
      expect(calls.some((call) => new URL(call.url).searchParams.get('status') === 'PENDING')).toBe(true),
    )
    expect(screen.getByRole('button', { name: 'Chờ đọc' })).toHaveAttribute('aria-pressed', 'true')
    const first = calls.find((call) => call.url.includes('/psychologist/submissions'))
    expect(new URL(first?.url ?? '').searchParams.has('status')).toBe(false)
  })

  it('mỗi tab hồ sơ gọi đúng tham số, tìm kiếm gửi q', async () => {
    const { calls } = mockApi(routes())
    const { user } = renderRoute('/psychologist')
    await screen.findByRole('link', { name: /Lê Minh/ })

    await user.click(screen.getByRole('tab', { name: 'Kế hoạch hỗ trợ' }))
    await waitFor(() => expect(calls.some((call) => new URL(call.url).searchParams.get('tab') === 'PLANS')).toBe(true))
    await user.type(screen.getByRole('textbox', { name: 'Tìm theo tên nhân viên' }), 'Minh{Enter}')
    await waitFor(() => expect(calls.some((call) => new URL(call.url).searchParams.get('q') === 'Minh')).toBe(true))
  })
})

describe('Trang ca SOS', () => {
  it('hiện liên hệ khẩn, tin dính từ khóa và câu miễn trừ; kết luận phải chọn một', async () => {
    const { calls } = mockApi({
      'GET /me': psychologist,
      [`GET /psychologist/sos-escalations/${SOS}`]: () => json(200, { data: sosDetail() }),
      [`PUT /psychologist/sos-escalations/${SOS}/outcome`]: () =>
        json(200, { data: sosDetail({ reviewOutcome: 'FALSE_POSITIVE', acknowledgedAt: '2026-12-14T03:00:00Z' }) }),
    })
    const { user } = renderRoute(`/psychologist/sos-escalations/${SOS}`)

    await waitFor(() => expect(screen.getByText('Ca SOS · Lê Minh')).toHaveFocus())
    expect(screen.getByRole('link', { name: '0901234567' })).toHaveAttribute('href', 'tel:0901234567')
    expect(screen.getByText(/Khớp từ khóa nguy hiểm/)).toBeInTheDocument()
    expect(screen.getByText('Chỉ mang tính tham khảo, không phải kết luận chuyên môn.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mở hồ sơ của nhân viên' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Kết luận ca' }))
    await user.click(screen.getByRole('button', { name: 'Ghi kết luận' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Hãy chọn một kết luận.')
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)

    await user.click(screen.getByRole('radio', { name: /Dương tính giả/ }))
    await user.click(screen.getByRole('button', { name: 'Ghi kết luận' }))
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true))
    const put = calls.find((call) => call.method === 'PUT')
    expect(await put?.json()).toEqual({ outcome: 'FALSE_POSITIVE' })
  })

  it('người khác đã tiếp nhận: báo câu của backend rồi tải lại ca', async () => {
    let gets = 0
    mockApi({
      'GET /me': psychologist,
      [`GET /psychologist/sos-escalations/${SOS}`]: () => {
        gets += 1
        return json(200, { data: sosDetail() })
      },
      [`POST /psychologist/sos-escalations/${SOS}/accept`]: () =>
        apiError(409, 'ERR-SOS-001', 'Ca đã được Tâm lý viên khác tiếp nhận.'),
    })
    const { user } = renderRoute(`/psychologist/sos-escalations/${SOS}`)
    await user.click(await screen.findByRole('button', { name: 'Tiếp nhận' }))
    await waitFor(() => expect(gets).toBeGreaterThan(1))
  })

  it('vai dự phòng không có đường vào hồ sơ', async () => {
    mockApi({
      'GET /me': psychologist,
      [`GET /psychologist/sos-escalations/${SOS}`]: () => json(200, { data: sosDetail({ myRole: 'BACKUP' }) }),
    })
    renderRoute(`/psychologist/sos-escalations/${SOS}`)
    expect(await screen.findByText('Dự phòng')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Mở hồ sơ của nhân viên' })).not.toBeInTheDocument()
  })

  it('ca không được định tuyến cho mình: báo chung một câu', async () => {
    mockApi({
      'GET /me': psychologist,
      [`GET /psychologist/sos-escalations/${SOS}`]: () => apiError(403, 'ERR-COMMON-403', 'Không có quyền.'),
    })
    renderRoute(`/psychologist/sos-escalations/${SOS}`)
    expect(await screen.findByRole('alert')).toHaveTextContent('không còn được định tuyến cho bạn')
  })
})
