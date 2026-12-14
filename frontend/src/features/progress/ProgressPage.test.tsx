import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { CaseProgress, EmployeeProgress } from '@/features/progress/queries'
import { apiError, json, mockApi, profile, renderRoute } from '@/test/utils'

const NOW = '2026-12-14T02:00:00Z'
const CASE = '00000000-0000-4000-8000-0000000000c1'
const OLD = '00000000-0000-4000-8000-0000000000c0'
const PLAN = '00000000-0000-4000-8000-0000000000a1'

function caseProgress(overrides: Partial<CaseProgress> = {}): CaseProgress {
  return {
    caseId: CASE,
    caseCode: 'WW-CASE-2026-0002',
    status: 'PLAN_ACTIVE',
    readOnly: false,
    psychologistName: 'Trần Bình',
    submissions: [{ id: 's1', kind: 'ASSESSMENT', title: null, submittedAt: NOW, reviewed: true }],
    advice: [{ id: 'a1', content: 'Hãy nghỉ 5 phút sau mỗi giờ làm.', createdAt: NOW }],
    appointment: { id: 'ap1', scheduledAt: '2026-12-16T03:00:00Z', details: 'Phòng 3B', updatedAt: NOW },
    plan: {
      id: PLAN,
      goal: 'Ngủ đủ 7 tiếng',
      employeeActions: 'Tắt máy lúc 22h',
      specialistSupport: 'Trao đổi mỗi tuần',
      reviewDate: '2026-12-28',
      updatedAt: NOW,
    },
    checkins: [],
    canCheckin: true,
    ...overrides,
  }
}

function progress(overrides: Partial<EmployeeProgress> = {}): EmployeeProgress {
  return {
    current: caseProgress(),
    previous: [{ caseId: OLD, caseCode: 'WW-CASE-2026-0001', status: 'ARCHIVED', createdAt: NOW, archivedAt: NOW }],
    ...overrides,
  }
}

const me = () => json(200, { data: profile() })

describe('Lịch hẹn & Tiến trình', () => {
  it('hiện lời khuyên, lịch theo giờ Việt Nam, kế hoạch và bài đã gửi', async () => {
    mockApi({ 'GET /me': me, 'GET /employee/progress': () => json(200, { data: progress() }) })
    renderRoute('/employee/progress')

    expect(await screen.findByText('Hãy nghỉ 5 phút sau mỗi giờ làm.')).toBeInTheDocument()
    expect(screen.getByText(/10:00 16\/12\/2026 · Giờ Việt Nam/)).toBeInTheDocument()
    expect(screen.getByText('Ngủ đủ 7 tiếng')).toBeInTheDocument()
    expect(screen.getByText('28/12/2026')).toBeInTheDocument()
    expect(screen.getByText('Tâm lý viên đã đọc')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /trả lời/i })).not.toBeInTheDocument()
  })

  it('gửi check-in với Idempotency-Key, phải có phần tiến triển', async () => {
    const { calls } = mockApi({
      'GET /me': me,
      'GET /employee/progress': () => json(200, { data: progress() }),
      [`POST /employee/plans/${PLAN}/checkins`]: () =>
        json(201, { data: { id: 'c1', progressNote: 'Ngủ tốt hơn', barriersNote: null, createdAt: NOW } }),
    })
    const { user } = renderRoute('/employee/progress')
    const send = await screen.findByRole('button', { name: 'Gửi cập nhật' })

    await user.click(send)
    expect(await screen.findByText('Hãy viết vài dòng về thay đổi của bạn.')).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: /công việc của bạn đã thay đổi/ }), 'Ngủ tốt hơn')
    await user.click(send)
    await waitFor(() => expect(calls.some((call) => call.method === 'POST')).toBe(true))
    const post = calls.find((call) => call.method === 'POST')
    expect(post?.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await post?.json()).toEqual({ progressNote: 'Ngủ tốt hơn' })
  })

  it('hồ sơ đã đóng thì khóa check-in; mở đợt cũ thì gọi ?caseId=', async () => {
    const { calls } = mockApi({
      'GET /me': me,
      'GET /employee/progress': (request) =>
        json(200, {
          data: new URL(request.url).searchParams.get('caseId')
            ? progress({
                current: caseProgress({
                  caseId: OLD,
                  caseCode: 'WW-CASE-2026-0001',
                  readOnly: true,
                  canCheckin: false,
                }),
              })
            : progress(),
        }),
    })
    const { user } = renderRoute('/employee/progress')

    await user.click(await screen.findByText(/Các đợt khác/))
    await user.click(screen.getByRole('button', { name: /WW-CASE-2026-0001/ }))
    expect(await screen.findByText(/không gửi cập nhật được nữa/)).toBeInTheDocument()
    expect(calls.some((call) => new URL(call.url).searchParams.get('caseId') === OLD)).toBe(true)
    expect(screen.queryByRole('button', { name: 'Gửi cập nhật' })).not.toBeInTheDocument()
  })

  it('chưa gửi gì thì hiện lời mời bắt đầu', async () => {
    mockApi({ 'GET /me': me, 'GET /employee/progress': () => json(200, { data: { current: null, previous: [] } }) })
    renderRoute('/employee/progress')
    expect(await screen.findByRole('heading', { name: 'Bạn chưa gửi gì cho Tâm lý viên' })).toBeInTheDocument()
    const panel = screen.getByRole('region', { name: 'Bạn chưa gửi gì cho Tâm lý viên' })
    expect(within(panel).getByRole('link', { name: 'Tự đánh giá' })).toHaveAttribute('href', '/employee/assessment')
  })

  it('hồ sơ vừa bị lưu trữ khi đang gửi: báo lỗi và tải lại', async () => {
    let loads = 0
    mockApi({
      'GET /me': me,
      'GET /employee/progress': () => {
        loads += 1
        return json(200, { data: progress() })
      },
      [`POST /employee/plans/${PLAN}/checkins`]: () => apiError(409, 'ERR-CASE-002', 'Hồ sơ đã chuyển sang chỉ đọc.'),
    })
    const { user } = renderRoute('/employee/progress')
    await user.type(await screen.findByRole('textbox', { name: /công việc của bạn đã thay đổi/ }), 'Ổn')
    await user.click(screen.getByRole('button', { name: 'Gửi cập nhật' }))
    expect(await screen.findByText('Hồ sơ đã chuyển sang chỉ đọc.')).toBeInTheDocument()
    await waitFor(() => expect(loads).toBeGreaterThan(1))
  })
})
