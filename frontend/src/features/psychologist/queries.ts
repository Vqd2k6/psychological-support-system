import { keepPreviousData, queryOptions, useQueryClient } from '@tanstack/react-query'

import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'
import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']
export type Dashboard = Schemas['PsychologistDashboard']
export type CaseSummary = Schemas['CaseSummary']
export type CaseDetail = Schemas['CaseDetail']
export type CaseStatus = Schemas['CaseStatus']
export type SosSummary = Schemas['SosEscalationSummary']
export type SosDetail = Schemas['SosEscalationDetail']
export type SosOutcome = Schemas['SosOutcome']
export type SubmissionSummary = Schemas['SubmissionSummary']
export type SubmissionItem = Schemas['PsychologistSubmissionItem']
export type SubmissionDetail = Schemas['SubmissionDetail']
export type Evaluation = Schemas['Evaluation']
export type IssueCategoryCode = Schemas['IssueCategoryCode']
export type SeverityLevel = Schemas['SeverityLevel']
export type ProgressStatus = Schemas['ProgressStatus']
export type EvaluationSource = Schemas['EvaluationSource']
export type PlanReviewState = Schemas['PlanReviewState']
export type ErasureRequest = Schemas['PsychologistErasureRequest']
export type ErasureStatus = Schemas['ErasureStatus']

export type CaseTab = 'ACTIVE' | 'PLANS' | 'ARCHIVED' | 'FROZEN'
export type SosListStatus = 'OPEN' | 'ACKNOWLEDGED'
export type SubmissionFilter = 'ALL' | 'PENDING' | 'READ'

export function isSubmissionFilter(value: string | null): value is SubmissionFilter {
  return value === 'ALL' || value === 'PENDING' || value === 'READ'
}

export const CASES_PAGE_SIZE = 20
/** Lưới an toàn khi chuông thông báo bị lỡ một sự kiện: ca SOS mới vẫn hiện trong vòng 30 giây. */
export const DASHBOARD_POLL_MS = 30_000

/** Mọi khóa bắt đầu bằng `psychologist`, nên thông báo khẩn làm mới cả cổng bằng một lần gọi. */
export const psyKeys = {
  all: ['psychologist'] as const,
  dashboard: ['psychologist', 'dashboard'] as const,
  cases: (tab: CaseTab, q: string, page: number) => ['psychologist', 'cases', tab, q, page] as const,
  submissions: (status: SubmissionFilter, page: number) => ['psychologist', 'submissions', status, page] as const,
  sosList: (status: SosListStatus, page: number) => ['psychologist', 'sos', 'list', status, page] as const,
  sos: (id: string) => ['psychologist', 'sos', id] as const,
  case: (id: string) => ['psychologist', 'case', id] as const,
  submission: (caseId: string, id: string) => ['psychologist', 'case', caseId, 'submission', id] as const,
  erasures: (status: ErasureStatus | 'ALL') => ['psychologist', 'erasures', status] as const,
}

export const dashboardQuery = queryOptions({
  queryKey: psyKeys.dashboard,
  queryFn: async () => unwrap(await api.GET('/psychologist/dashboard')).data,
  refetchInterval: DASHBOARD_POLL_MS,
})

export function casesQuery(tab: CaseTab, q: string, page: number) {
  return queryOptions({
    queryKey: psyKeys.cases(tab, q, page),
    queryFn: async () =>
      unwrap(
        await api.GET('/psychologist/cases', {
          params: { query: { tab, page, limit: CASES_PAGE_SIZE, ...(q ? { q } : {}) } },
        }),
      ),
    placeholderData: keepPreviousData,
  })
}

/** Tab "Báo cáo & Phiên chat": bài gửi của mọi hồ sơ mình phụ trách chính, backend đã xếp thứ tự. */
export function submissionsQuery(status: SubmissionFilter, page: number) {
  return queryOptions({
    queryKey: psyKeys.submissions(status, page),
    queryFn: async () =>
      unwrap(
        await api.GET('/psychologist/submissions', {
          params: { query: { page, limit: CASES_PAGE_SIZE, ...(status === 'ALL' ? {} : { status }) } },
        }),
      ),
    placeholderData: keepPreviousData,
  })
}

export function sosListQuery(status: SosListStatus, page: number) {
  return queryOptions({
    queryKey: psyKeys.sosList(status, page),
    queryFn: async () =>
      unwrap(await api.GET('/psychologist/sos-escalations', { params: { query: { status, page, limit: 20 } } })),
    placeholderData: keepPreviousData,
  })
}

export function sosQuery(id: string) {
  return queryOptions({
    queryKey: psyKeys.sos(id),
    queryFn: async () => unwrap(await api.GET('/psychologist/sos-escalations/{id}', { params: { path: { id } } })).data,
  })
}

export function caseQuery(id: string) {
  return queryOptions({
    queryKey: psyKeys.case(id),
    queryFn: async () =>
      unwrap(await api.GET('/psychologist/cases/{caseId}', { params: { path: { caseId: id } } })).data,
  })
}

export function submissionQuery(caseId: string, id: string) {
  return queryOptions({
    queryKey: psyKeys.submission(caseId, id),
    queryFn: async () =>
      unwrap(
        await api.GET('/psychologist/cases/{caseId}/submissions/{subId}', {
          params: { path: { caseId, subId: id } },
        }),
      ).data,
  })
}

export function erasuresQuery(status: ErasureStatus | 'ALL') {
  return queryOptions({
    queryKey: psyKeys.erasures(status),
    queryFn: async () =>
      unwrap(
        await api.GET('/psychologist/erasure-requests', {
          params: { query: { limit: 100, ...(status === 'ALL' ? {} : { status }) } },
        }),
      ).data,
  })
}

/** Sau mỗi thao tác ghi: bảng điều khiển, danh sách và chi tiết đều có thể đổi theo. */
export function useRefreshPortal() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: psyKeys.all })
}
