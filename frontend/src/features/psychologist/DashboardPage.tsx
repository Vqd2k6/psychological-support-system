import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Pagination } from '@/components/Pagination'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { errorMessage } from '@/lib/api/errors'

import { CaseList } from './CaseList'
import { OUTCOME_LABEL, SOS_SOURCE_LABEL } from './labels'
import {
  dashboardQuery,
  isSubmissionFilter,
  sosListQuery,
  type CaseTab,
  type Dashboard,
  type SosListStatus,
} from './queries'
import { RoleBadge, SosBanner, SosTimes } from './SosBanner'
import { SubmissionList } from './SubmissionList'

type PortalTab = CaseTab | 'SUBMISSIONS'

const TABS: { value: PortalTab; label: string }[] = [
  { value: 'ACTIVE', label: 'Hồ sơ đang mở' },
  { value: 'SUBMISSIONS', label: 'Báo cáo & Phiên chat' },
  { value: 'PLANS', label: 'Kế hoạch hỗ trợ' },
  { value: 'ARCHIVED', label: 'Đã lưu trữ' },
  { value: 'FROZEN', label: 'Đóng băng' },
]

function isPortalTab(value: string | null): value is PortalTab {
  return TABS.some((tab) => tab.value === value)
}

function Kpis({ kpis }: { kpis: Dashboard['kpis'] }) {
  const cards = [
    {
      label: 'Bài chờ đọc',
      value: kpis.pendingSubmissions,
      note: kpis.pendingSos > 0 ? `${kpis.pendingSos} gắn với ca SOS` : null,
    },
    { label: 'Kế hoạch đang chạy', value: kpis.activePlans, note: null },
    { label: 'Kế hoạch tới hạn rà soát', value: kpis.plansDue, note: null },
    { label: 'Hồ sơ đã lưu trữ', value: kpis.archivedCases, note: null },
  ]
  return (
    <ul aria-label="Tổng quan" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((card) => (
        <li key={card.label} className="grid gap-1 rounded-xl border bg-card p-4">
          <span className="text-sm text-muted-foreground">{card.label}</span>
          <span className="text-3xl font-bold">{card.value}</span>
          {card.note ? <span className="text-sm font-semibold text-sos">{card.note}</span> : null}
        </li>
      ))}
    </ul>
  )
}

function SosList({ status }: { status: SosListStatus }) {
  const [page, setPage] = useState(1)
  const list = useQuery(sosListQuery(status, page))
  if (list.isPending) {
    return (
      <p role="status" className="text-muted-foreground">
        Đang tải…
      </p>
    )
  }
  if (list.isError) {
    return (
      <p role="alert" className="text-destructive">
        {errorMessage(list.error)}
      </p>
    )
  }
  const { data, meta } = list.data
  if (data.length === 0) {
    return (
      <p className="text-muted-foreground">
        {status === 'OPEN' ? 'Không có ca SOS nào đang chờ.' : 'Chưa có ca SOS nào đã kết luận.'}
      </p>
    )
  }
  return (
    <div className="grid gap-2">
      <ul className="grid gap-2">
        {data.map((sos) => (
          <li key={sos.id}>
            <Link
              to={`/psychologist/sos-escalations/${sos.id}`}
              className="grid gap-1 rounded-xl border bg-card p-4 hover:border-primary focus-visible:border-primary"
            >
              <span className="flex flex-wrap items-center gap-2 font-semibold">
                {sos.employeeName}
                <span className="font-normal text-muted-foreground">· {SOS_SOURCE_LABEL[sos.source]}</span>
                <RoleBadge sos={sos} />
                {sos.reviewOutcome ? (
                  <span className="font-normal text-muted-foreground">· {OUTCOME_LABEL[sos.reviewOutcome]}</span>
                ) : null}
              </span>
              <SosTimes sos={sos} />
            </Link>
          </li>
        ))}
      </ul>
      <Pagination page={page} limit={meta.limit} total={meta.total} onPage={setPage} label="Trang danh sách ca SOS" />
    </div>
  )
}

/** SCR-PSY-01: banner ca SOS, 4 thẻ tổng quan, danh sách hồ sơ theo tab và mục "Ca SOS". */
export function DashboardPage() {
  const dashboard = useQuery(dashboardQuery)
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: PortalTab = isPortalTab(raw) ? raw : 'ACTIVE'
  const q = params.get('q') ?? ''
  const rawStatus = params.get('status')
  const status = isSubmissionFilter(rawStatus) ? rawStatus : 'ALL'
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)

  const update = (next: { tab?: PortalTab; q?: string; status?: typeof status; page?: number }) => {
    const merged = { tab, q, status, page, ...next }
    const search = new URLSearchParams()
    if (merged.tab !== 'ACTIVE') search.set('tab', merged.tab)
    if (merged.q) search.set('q', merged.q)
    if (merged.status !== 'ALL') search.set('status', merged.status)
    if (merged.page > 1) search.set('page', String(merged.page))
    setParams(search, { replace: true })
  }

  const banner = dashboard.data ? [...dashboard.data.sosBanner, ...dashboard.data.routedSos] : []

  return (
    <div className="grid gap-6">
      <PageTitle>Bảng điều khiển</PageTitle>
      {dashboard.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(dashboard.error)}
        </p>
      ) : null}
      {banner.length > 0 ? <SosBanner cases={banner} /> : null}
      {dashboard.data ? <Kpis kpis={dashboard.data.kpis} /> : null}

      <section aria-labelledby="cases-title" className="grid gap-3">
        <h2 id="cases-title" className="text-lg font-bold">
          Hồ sơ phụ trách
        </h2>
        <Tabs value={tab} onValueChange={(value) => update({ tab: value as PortalTab, q: '', status: 'ALL', page: 1 })}>
          <TabsList className="h-auto w-full flex-wrap justify-start">
            {TABS.map((item) => (
              <TabsTrigger key={item.value} value={item.value}>
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map((item) => (
            <TabsContent key={item.value} value={item.value} className="pt-2">
              {item.value !== tab ? null : tab === 'SUBMISSIONS' ? (
                <SubmissionList
                  status={status}
                  page={page}
                  onStatus={(next) => update({ status: next, page: 1 })}
                  onPage={(next) => update({ page: next })}
                />
              ) : (
                <CaseList
                  tab={tab}
                  q={q}
                  page={page}
                  onSearch={(next) => update({ q: next, page: 1 })}
                  onPage={(next) => update({ page: next })}
                />
              )}
            </TabsContent>
          ))}
        </Tabs>
      </section>

      <section aria-labelledby="sos-title" className="grid gap-3">
        <h2 id="sos-title" className="text-lg font-bold">
          Ca SOS
        </h2>
        <Tabs defaultValue="OPEN">
          <TabsList className="w-full">
            <TabsTrigger value="OPEN">Chưa kết luận</TabsTrigger>
            <TabsTrigger value="ACKNOWLEDGED">Đã kết luận</TabsTrigger>
          </TabsList>
          <TabsContent value="OPEN" className="pt-2">
            <SosList status="OPEN" />
          </TabsContent>
          <TabsContent value="ACKNOWLEDGED" className="pt-2">
            <SosList status="ACKNOWLEDGED" />
          </TabsContent>
        </Tabs>
      </section>
    </div>
  )
}
