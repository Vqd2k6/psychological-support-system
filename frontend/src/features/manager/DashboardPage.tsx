import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'

import { FormField, SelectField } from '@/components/FormField'
import { PageTitle } from '@/components/PageTitle'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { ISSUE_LABEL, PROGRESS_LABEL, SEVERITY_LABEL } from '@/features/psychologist/labels'
import { errorMessage } from '@/lib/api/errors'
import { addDays, formatDate, monthRange, quarterRange, vnToday, weekRange } from '@/lib/format'

import { BarList } from './charts'
import { ExportDialog } from './ExportDialog'
import { formatChange, formatCount, formatPercent } from './numbers'
import {
  PERIOD_LABEL,
  RESTRICTED_NOTICE,
  parseScope,
  periodsFor,
  rangeFor,
  readFilters,
  scopeValue,
  writeFilters,
} from './filters'
import {
  overviewQuery,
  scopesQuery,
  type Filters,
  type Overview,
  type ScopeOptions,
  type SensitiveMaskedCount,
} from './queries'
import { TrendPanel } from './TrendCharts'

function label<T extends string>(labels: Record<T, string>) {
  return (code: string) => (code in labels ? labels[code as T] : code)
}

/** Các kỳ gần đây để chọn (12 tháng, 8 quý, 12 tuần), mới nhất trước. */
function recentRanges(type: 'MONTH' | 'QUARTER' | 'WEEK', today: string) {
  const ranges = []
  let range = type === 'MONTH' ? monthRange(today) : type === 'QUARTER' ? quarterRange(today) : weekRange(today)
  for (let index = 0; index < (type === 'QUARTER' ? 8 : 12); index += 1) {
    ranges.push(range)
    range = rangeFor(type, addDays(range.from, -1))
  }
  return ranges
}

function rangeLabel(type: 'MONTH' | 'QUARTER' | 'WEEK', from: string, to: string): string {
  const [year, month] = from.split('-')
  if (type === 'MONTH') return `Tháng ${Number(month)}/${year}`
  if (type === 'QUARTER') return `Quý ${Math.floor((Number(month) - 1) / 3) + 1}/${year}`
  return `${formatDate(from)} – ${formatDate(to)}`
}

function FilterBar({
  options,
  filters,
  onChange,
}: {
  options: ScopeOptions
  filters: Filters
  onChange: (next: Filters) => void
}) {
  const today = vnToday()
  const allowed = periodsFor(filters.scopeType)
  const fixed = filters.periodType === 'CUSTOM' ? null : filters.periodType
  return (
    <div className="flex flex-wrap items-start gap-3" role="group" aria-label="Bộ lọc">
      <SelectField
        label="Phạm vi"
        value={scopeValue(filters.scopeType, filters.scopeId)}
        onChange={(event) => {
          const scope = parseScope(event.target.value)
          const periodType = periodsFor(scope.scopeType).includes(filters.periodType) ? filters.periodType : 'MONTH'
          const range =
            periodType === 'CUSTOM' ? { from: filters.from, to: filters.to } : rangeFor(periodType, filters.from)
          onChange({ ...scope, periodType, ...range })
        }}
      >
        {options.company ? <option value="COMPANY">Toàn công ty</option> : null}
        {options.groups.map((group) => (
          <option key={group.id} value={`GROUP:${group.id}`}>
            Khối: {group.name}
          </option>
        ))}
        {options.departments.map((department) => (
          <option key={department.id} value={`DEPARTMENT:${department.id}`}>
            Phòng ban: {department.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Loại kỳ"
        value={filters.periodType}
        hint={filters.scopeType === 'COMPANY' ? undefined : 'Phòng ban và Khối chỉ xem theo tháng hoặc quý.'}
        onChange={(event) => {
          const periodType = event.target.value as Filters['periodType']
          const range = periodType === 'CUSTOM' ? { from: filters.from, to: filters.to } : rangeFor(periodType, today)
          onChange({ ...filters, periodType, ...range })
        }}
      >
        {allowed.map((type) => (
          <option key={type} value={type}>
            {PERIOD_LABEL[type]}
          </option>
        ))}
      </SelectField>
      {fixed ? (
        <SelectField
          label="Kỳ"
          value={filters.from}
          onChange={(event) => onChange({ ...filters, ...rangeFor(fixed, event.target.value) })}
        >
          {recentRanges(fixed, today).map((range) => (
            <option key={range.from} value={range.from}>
              {rangeLabel(fixed, range.from, range.to)}
            </option>
          ))}
        </SelectField>
      ) : (
        <>
          <FormField
            label="Từ ngày"
            type="date"
            value={filters.from}
            max={filters.to}
            onChange={(event) => event.target.value && onChange({ ...filters, from: event.target.value })}
          />
          <FormField
            label="Đến ngày"
            type="date"
            value={filters.to}
            min={filters.from}
            onChange={(event) => event.target.value && onChange({ ...filters, to: event.target.value })}
          />
        </>
      )}
    </div>
  )
}

function Kpi({ title, value, notes }: { title: string; value: SensitiveMaskedCount; notes: (string | null)[] }) {
  return (
    <li className="grid content-start gap-1 rounded-xl border bg-card p-4">
      <span className="text-sm text-muted-foreground">{title}</span>
      <span className="text-3xl font-bold tabular-nums">{formatCount(value)}</span>
      {notes.filter(Boolean).map((note) => (
        <span key={note} className="text-sm text-muted-foreground">
          {note}
        </span>
      ))}
    </li>
  )
}

function Kpis({ overview }: { overview: Overview }) {
  const { summary, comparison, scope } = overview
  const coverage = formatPercent(summary.aiAdoptionRatePercent)
  const submitRate = formatPercent(summary.submissionRatePercent)
  return (
    <ul aria-label="Chỉ số chính" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <Kpi
        title="Nhân viên dùng trợ lý AI"
        value={summary.uniqueAiEmployees}
        notes={[
          coverage ? `Độ phủ ${coverage} trên ${formatCount(scope.activeEmployees)} người` : null,
          formatChange(comparison?.uniqueAiEmployeesChangePercent),
        ]}
      />
      <Kpi
        title="Tổng phiên AI"
        value={summary.totalAiSessions}
        notes={[formatChange(comparison?.totalAiSessionsChangePercent)]}
      />
      {overview.sensitiveRestricted ? null : (
        <>
          <Kpi
            title="Lượt chủ động gửi Tâm lý viên"
            value={summary.submittedChatSessions}
            notes={[
              `${formatCount(summary.uniqueSubmitters)} người gửi`,
              submitRate ? `Tỉ lệ gửi ${submitRate}` : null,
            ]}
          />
          <Kpi title="Ca SOS được xác nhận" value={summary.confirmedSosSessions} notes={[]} />
          <Kpi title="Bài tự đánh giá" value={summary.structuredAssessments} notes={[]} />
          <Kpi title="Kế hoạch hỗ trợ đang chạy" value={summary.activePlans} notes={[]} />
        </>
      )}
    </ul>
  )
}

function Overview({ overview, filters, onMonth }: { overview: Overview; filters: Filters; onMonth: () => void }) {
  return (
    <>
      <Kpis overview={overview} />
      {overview.sensitiveRestricted ? (
        <Panel title="Số liệu hỗ trợ tâm lý">
          <p>{RESTRICTED_NOTICE}</p>
          <p className="text-sm text-muted-foreground">
            Kỳ tuần và khoảng ngày tùy chọn chồng lên nhau, nên lấy hai kỳ trừ nhau có thể chỉ ra một người.
          </p>
          <Button variant="outline" className="justify-self-start" onClick={onMonth}>
            Xem theo tháng
          </Button>
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Nhóm vấn đề">
            <BarList cells={overview.issueCategoryDistribution} label={label(ISSUE_LABEL)} sorted />
          </Panel>
          <div className="grid content-start gap-4">
            <Panel title="Mức độ hỗ trợ (phiếu mới nhất mỗi hồ sơ)">
              <BarList cells={overview.severityDistributionLatestPerCase} label={label(SEVERITY_LABEL)} />
            </Panel>
            <Panel title="Tiến triển (phiếu mới nhất mỗi hồ sơ)">
              <BarList cells={overview.progressDistributionLatestPerCase} label={label(PROGRESS_LABEL)} />
            </Panel>
          </div>
        </div>
      )}
      <TrendPanel filters={filters} />
      <Panel title="Thư giãn & Trò chơi">
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-sm text-muted-foreground">Lượt thư giãn hoàn thành</dt>
            <dd className="text-2xl font-bold tabular-nums">{formatCount(overview.wellness.relaxCompleted)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Lượt chơi</dt>
            <dd className="text-2xl font-bold tabular-nums">{formatCount(overview.wellness.gamesPlayed)}</dd>
          </div>
        </dl>
      </Panel>
      <aside aria-label="Cách đọc số liệu" className="grid gap-1 text-sm text-muted-foreground">
        <p>
          <strong>&lt;5</strong>: ô có ít hơn {overview.kThreshold} người nên không hiện số, để không ai bị nhận ra.
        </p>
        <p>
          <strong>Ẩn bảo mật</strong>: ô bị ẩn thêm để không suy ngược được ô &lt;5 từ tổng.
        </p>
        <p>Số liệu chỉ đếm theo mã chuẩn hóa; không có danh sách nhân viên hay nội dung trò chuyện.</p>
      </aside>
    </>
  )
}

/** SCR-MGR-01: dashboard ẩn danh theo phạm vi được gán và theo kỳ; SCR-MGR-02: xuất PDF/CSV. */
export function ManagerDashboardPage() {
  const scopes = useQuery(scopesQuery)
  const [params, setParams] = useSearchParams()
  const filters = scopes.data ? readFilters(params, scopes.data, vnToday()) : null
  const overview = useQuery(overviewQuery(filters))

  if (scopes.isPending) {
    return (
      <div className="grid gap-4">
        <PageTitle>Dashboard ẩn danh</PageTitle>
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      </div>
    )
  }
  if (scopes.isError || !filters) {
    return (
      <div className="grid gap-4">
        <PageTitle>Dashboard ẩn danh</PageTitle>
        <p role="alert" className="text-destructive">
          {scopes.isError ? errorMessage(scopes.error) : 'Bạn chưa được gán phạm vi xem. Hãy liên hệ Quản trị.'}
        </p>
      </div>
    )
  }

  const summary = overview.data
    ? `${overview.data.scope.name} · ${formatDate(overview.data.period.from)} – ${formatDate(overview.data.period.to)}`
    : ''
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Dashboard ẩn danh</PageTitle>
        {overview.data ? (
          <ExportDialog
            filters={filters}
            summary={summary}
            restricted={overview.data.sensitiveRestricted ? RESTRICTED_NOTICE : null}
          />
        ) : null}
      </div>
      <FilterBar
        options={scopes.data}
        filters={filters}
        onChange={(next) => setParams(writeFilters(next), { replace: true })}
      />
      {overview.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(overview.error)}
        </p>
      ) : overview.data ? (
        <>
          <p className="text-muted-foreground" aria-live="polite">
            {summary}
          </p>
          <Overview
            overview={overview.data}
            filters={filters}
            onMonth={() =>
              setParams(writeFilters({ ...filters, periodType: 'MONTH', ...rangeFor('MONTH', filters.from) }), {
                replace: true,
              })
            }
          />
        </>
      ) : (
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      )}
    </div>
  )
}
