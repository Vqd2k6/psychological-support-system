import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'
import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']
export type EmployeeProgress = Schemas['EmployeeProgress']
export type CaseProgress = Schemas['CaseProgress']
export type Checkin = Schemas['Checkin']

export const progressKeys = {
  all: ['progress'] as const,
  case: (caseId: string | null) => ['progress', caseId ?? 'current'] as const,
}

/** Không có `caseId`: đợt đang mở, hoặc đợt gần nhất (chỉ đọc). Có `caseId`: đúng đợt đó. */
export function progressQuery(caseId: string | null) {
  return queryOptions({
    queryKey: progressKeys.case(caseId),
    queryFn: async () =>
      unwrap(await api.GET('/employee/progress', { params: { query: caseId ? { caseId } : {} } })).data,
    placeholderData: keepPreviousData,
  })
}
