import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { json, mockApi, profile, renderRoute } from '@/test/utils'

import type { Cell, MaskedCount, Overview, ScopeOptions } from './queries'

const DEPT = '00000000-0000-4000-8000-0000000000d1'
const GROUP = '00000000-0000-4000-8000-0000000000e1'
const manager = () => json(200, { data: profile({ role: 'MANAGER', fullName: 'Phạm Quản Lý' }) })

function scopes(overrides: Partial<ScopeOptions> = {}): ScopeOptions {
  return {
    company: true,
    groups: [{ id: GROUP, name: 'Khối Vận hành' }],
    departments: [{ id: DEPT, name: 'Phòng Thử', groupId: GROUP }],
    ...overrides,
  }
}

const cell = (code: string, count: Cell['count']): Cell => ({
  code,
  count,
  suppressed: typeof count !== 'number',
  reason: count === '<5' ? 'BELOW_K_THRESHOLD' : count === 'Ẩn bảo mật' ? 'COMPLEMENTARY_SUPPRESSION' : null,
})

function overview(): Overview {
  return {
    scope: { type: 'COMPANY', id: null, name: 'Toàn công ty', activeEmployees: 120 },
    period: { type: 'MONTH', from: '2026-12-01', to: '2026-12-31' },
    kThreshold: 5,
    sensitiveRestricted: false,
    summary: {
      uniqueAiEmployees: 40,
      aiAdoptionRatePercent: 33.3,
      totalAiSessions: 95,
      submittedChatSessions: 12,
      confirmedSosSessions: '<5',
      structuredAssessments: 18,
      uniqueSubmitters: 9,
      submissionRatePercent: 7.5,
      activePlans: 6,
    },
    issueCategoryDistribution: [cell('WORKLOAD', 10), cell('SAFETY_RISK', '<5'), cell('MOTIVATION', 'Ẩn bảo mật')],
    severityDistributionLatestPerCase: [cell('L1_STABLE', 7), cell('L2_MILD', 6)],
    progressDistributionLatestPerCase: [cell('NEW', 8)],
    wellness: { relaxCompleted: 0, gamesPlayed: 0 },
    comparison: {
      previousFrom: '2026-11-01',
      previousTo: '2026-11-30',
      uniqueAiEmployeesChangePercent: 12.5,
      totalAiSessionsChangePercent: -4,
    },
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T03:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

describe('Dashboard ẩn danh', () => {
  it('mặc định toàn công ty, tháng hiện tại; ô bị che hiện chữ, không vẽ thanh', async () => {
    const { calls } = mockApi({
      'GET /me': manager,
      'GET /manager/scopes': () => json(200, { data: scopes() }),
      'GET /manager/dashboard/overview': () => json(200, { data: overview() }),
    })
    renderRoute('/manager/dashboard')

    const issues = await screen.findByRole('region', { name: 'Nhóm vấn đề' })
    const query = new URL(calls.find((call) => call.url.includes('/overview'))?.url ?? '').searchParams
    expect(Object.fromEntries(query)).toEqual({
      periodType: 'MONTH',
      from: '2026-12-01',
      to: '2026-12-31',
      scopeType: 'COMPANY',
    })
    const rows = within(issues).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Quá tải'),
      expect.stringContaining('<5'),
      expect.stringContaining('Ẩn bảo mật'),
    ])
    // Chỉ ô có số mới có thanh.
    expect(rows[0]?.querySelector('.bg-primary')).not.toBeNull()
    expect(rows[1]?.querySelector('.bg-primary')).toBeNull()
    expect(screen.getByText('+12,5% so với kỳ trước')).toBeInTheDocument()
    expect(screen.getByText('−4% so với kỳ trước')).toBeInTheDocument()
  })

  it('phạm vi phòng ban chỉ cho chọn tháng hoặc quý và gửi đúng kỳ quý', async () => {
    const { calls } = mockApi({
      'GET /me': manager,
      'GET /manager/scopes': () => json(200, { data: scopes() }),
      'GET /manager/dashboard/overview': () => json(200, { data: overview() }),
    })
    const { user } = renderRoute('/manager/dashboard?period=WEEK')
    await screen.findByRole('region', { name: 'Nhóm vấn đề' })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Phạm vi' }), `DEPARTMENT:${DEPT}`)
    const period = screen.getByRole('combobox', { name: 'Loại kỳ' })
    await waitFor(() =>
      expect(
        within(period)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['Tháng', 'Quý']),
    )
    expect(period).toHaveValue('MONTH')

    await user.selectOptions(period, 'QUARTER')
    await waitFor(() =>
      expect(
        calls.some((call) => {
          const params = new URL(call.url).searchParams
          return (
            params.get('scopeType') === 'DEPARTMENT' &&
            params.get('scopeId') === DEPT &&
            params.get('periodType') === 'QUARTER' &&
            params.get('from') === '2026-10-01' &&
            params.get('to') === '2026-12-31'
          )
        }),
      ).toBe(true),
    )
  })

  it('xuất PDF: gửi đúng phạm vi, kỳ và lưu tệp theo tên backend đặt', async () => {
    const { calls } = mockApi({
      'GET /me': manager,
      'GET /manager/scopes': () => json(200, { data: scopes() }),
      'GET /manager/dashboard/overview': () => json(200, { data: overview() }),
      'POST /manager/dashboard-exports': () =>
        new Response('%PDF-1.7', {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'attachment; filename="workwell-dashboard-2026-12-01_2026-12-31.pdf"',
          },
        }),
    })
    // Vitest không đọc được Blob của jsdom trong `URL.createObjectURL`, nên thay bằng bản giả.
    const objectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:bao-cao')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const downloads: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download)
    })
    const { user } = renderRoute('/manager/dashboard')

    await user.click(await screen.findByRole('button', { name: 'Xuất báo cáo' }))
    await user.click(screen.getByRole('button', { name: 'Tải PDF' }))

    await waitFor(() => expect(downloads).toEqual(['workwell-dashboard-2026-12-01_2026-12-31.pdf']))
    expect(objectUrl).toHaveBeenCalledWith(expect.any(Blob))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const post = calls.find((call) => call.method === 'POST')
    expect(await post?.json()).toEqual({
      format: 'PDF',
      periodType: 'MONTH',
      from: '2026-12-01',
      to: '2026-12-31',
      scopeType: 'COMPANY',
    })
  })

  it('toàn công ty theo tuần chỉ hiện số sử dụng và mời xem theo tháng', async () => {
    const week = (): Overview => {
      const data = overview()
      return {
        ...data,
        period: { type: 'WEEK', from: '2026-12-07', to: '2026-12-13' },
        sensitiveRestricted: true,
        summary: {
          ...data.summary,
          submittedChatSessions: null,
          confirmedSosSessions: null,
          structuredAssessments: null,
          uniqueSubmitters: null,
          submissionRatePercent: null,
          activePlans: null,
        },
        issueCategoryDistribution: [],
        severityDistributionLatestPerCase: [],
        progressDistributionLatestPerCase: [],
      }
    }
    const { calls } = mockApi({
      'GET /me': manager,
      'GET /manager/scopes': () => json(200, { data: scopes() }),
      'GET /manager/dashboard/overview': (request) =>
        json(200, { data: new URL(request.url).searchParams.get('periodType') === 'WEEK' ? week() : overview() }),
    })
    const { user } = renderRoute('/manager/dashboard?period=WEEK&from=2026-12-07')

    const notice = await screen.findByRole('region', { name: 'Số liệu hỗ trợ tâm lý' })
    expect(notice).toHaveTextContent('chỉ xem theo Tháng hoặc Quý')
    const kpis = within(screen.getByRole('list', { name: 'Chỉ số chính' })).getAllByRole('listitem')
    expect(kpis.map((kpi) => kpi.textContent)).toEqual([
      expect.stringContaining('Nhân viên dùng trợ lý AI'),
      expect.stringContaining('Tổng phiên AI'),
    ])
    expect(screen.queryByRole('region', { name: 'Nhóm vấn đề' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Xuất báo cáo' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Tệp của kỳ này chỉ có số sử dụng.')
    await user.click(screen.getByRole('button', { name: 'Để sau' }))

    // Đường xu hướng vẫn gọi theo từng tháng: kỳ Tháng không bị giới hạn.
    const months = calls
      .map((call) => new URL(call.url).searchParams)
      .filter((query) => query.get('periodType') === 'MONTH')
      .map((query) => query.get('from'))
    expect(months).toEqual(['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'])

    await user.click(within(notice).getByRole('button', { name: 'Xem theo tháng' }))
    expect(await screen.findByRole('region', { name: 'Nhóm vấn đề' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Loại kỳ' })).toHaveValue('MONTH')
    expect(screen.getByRole('combobox', { name: 'Kỳ' })).toHaveValue('2026-12-01')
  })

  it('xu hướng 6 tháng: tháng bị che làm đứt đường, bảng ghi đúng nhãn', async () => {
    const employees: Record<string, MaskedCount> = {
      '2026-07-01': 10,
      '2026-08-01': 12,
      '2026-09-01': '<5',
      '2026-10-01': 15,
      '2026-11-01': 20,
      '2026-12-01': 40,
    }
    mockApi({
      'GET /me': manager,
      'GET /manager/scopes': () => json(200, { data: scopes() }),
      'GET /manager/dashboard/overview': (request) => {
        const from = new URL(request.url).searchParams.get('from') ?? ''
        const data = overview()
        return json(200, {
          data: {
            ...data,
            summary: { ...data.summary, uniqueAiEmployees: employees[from] ?? 0 },
            progressDistributionLatestPerCase:
              from === '2026-11-01'
                ? [cell('NEW', '<5'), cell('IMPROVING', 'Ẩn bảo mật'), cell('STABILIZED', 6)]
                : from === '2026-07-01'
                  ? [cell('NEW', 0), cell('IMPROVING', 0), cell('STABILIZED', 0)]
                  : [cell('NEW', 10), cell('IMPROVING', 5), cell('STABILIZED', 5)],
          },
        })
      },
    })
    const { user } = renderRoute('/manager/dashboard')

    const trend = await screen.findByRole('region', { name: 'Xu hướng 6 tháng' })
    const table = await within(trend).findByRole('table', { name: 'Số liệu từng tháng' })
    const row = (month: string) => within(table).getByRole('row', { name: new RegExp(`^${month} `) })
    expect(row('Tháng 7/2026')).toHaveTextContent('Chưa có phiếu')
    expect(row('Tháng 9/2026')).toHaveTextContent('<5')
    expect(row('Tháng 11/2026')).toHaveTextContent('Có ô bị ẩn')
    expect(row('Tháng 12/2026')).toHaveTextContent('40')
    expect(row('Tháng 12/2026')).toHaveTextContent('50%')

    const [people, rate] = within(trend).getAllByRole('slider')
    // Tháng 9 bị che: hai đoạn Tháng 7–8 và Tháng 10–12, không nối qua.
    expect(people?.querySelectorAll('[data-segment]')).toHaveLength(2)
    // Tháng 7 chưa có phiếu, Tháng 11 có ô bị che: một đoạn Tháng 8–10, Tháng 12 chỉ còn một điểm.
    expect(rate?.querySelectorAll('[data-segment]')).toHaveLength(1)
    const gaps = [...(rate?.querySelectorAll('svg text') ?? [])].map((text) => text.textContent)
    expect(gaps).toEqual(expect.arrayContaining(['—', 'ẩn']))
    expect(people).toHaveAttribute('aria-valuetext', 'Tháng 12/2026: 40')

    people?.focus()
    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}')
    expect(people).toHaveAttribute('aria-valuetext', 'Tháng 9/2026: <5')
  })

  it('chưa được gán phạm vi nào thì báo liên hệ Quản trị', async () => {
    mockApi({
      'GET /me': manager,
      'GET /manager/scopes': () => json(200, { data: scopes({ company: false, groups: [], departments: [] }) }),
    })
    renderRoute('/manager/dashboard')
    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn chưa được gán phạm vi xem')
  })
})
